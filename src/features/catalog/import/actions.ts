"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/features/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { CATALOG_TAGS } from "../queries";
import { buildImportPlan, MAX_IMPORT_ROWS } from "./catalog-import";
import { fetchAllRows } from "@/lib/supabase/fetch-all";

export type ImportStats = {
  products_created: number;
  products_updated: number;
  variants_created: number;
  variants_updated: number;
  categories_created: number;
  stock_changes: number;
};

export type ImportResult =
  { ok: true; stats: ImportStats } | { ok: false; message: string };

// The raw spreadsheet: bounded so a bad request cannot exhaust the function.
const tableSchema = z
  .array(z.array(z.string().max(10_000)).max(40))
  .min(2)
  .max(MAX_IMPORT_ROWS + 1);

const statsSchema = z.object({
  products_created: z.number().int(),
  products_updated: z.number().int(),
  variants_created: z.number().int(),
  variants_updated: z.number().int(),
  categories_created: z.number().int(),
  stock_changes: z.number().int(),
});

/**
 * Re-parses the spreadsheet on the server (the browser preview is only a
 * convenience) and applies it in one database transaction.
 */
export async function importCatalog(table: unknown): Promise<ImportResult> {
  await requireAdmin();
  const parsed = tableSchema.safeParse(table);
  if (!parsed.success)
    return { ok: false, message: "El archivo no tiene un formato válido." };

  const plan = buildImportPlan(parsed.data);
  if (plan.errors.length > 0) {
    return {
      ok: false,
      message: `El archivo tiene ${plan.errors.length} errores. Corregilos y volvé a subirlo.`,
    };
  }
  if (plan.products.length === 0)
    return { ok: false, message: "El archivo no tiene productos." };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("admin_import_catalog", {
    p_products: plan.products,
  });
  if (error) {
    const m = error.message;
    const sku = /SKU (\S+) already belongs/.exec(m)?.[1];
    if (sku)
      return {
        ok: false,
        message: `El SKU ${sku} ya existe en otro producto. Cambialo o corregí la url del producto.`,
      };
    if (m.includes("products_slug_key"))
      return {
        ok: false,
        message:
          "Dos productos terminaron con la misma url. Revisá la columna url.",
      };
    if (m.includes("product_variants_unique_options")) {
      return {
        ok: false,
        message:
          "Un producto ya tiene una variante con esas mismas opciones (con otro SKU).",
      };
    }
    if (error.hint === "options_changed") {
      return {
        ok: false,
        message:
          "Cambiaste las opciones de un producto que ya tiene otras variantes que no vienen en el archivo. Incluilas o editá el producto a mano.",
      };
    }
    if (m.includes("sale_price") || error.code === "23514") {
      return {
        ok: false,
        message:
          "Algún precio de oferta quedó mayor o igual al precio. Revisá las ofertas.",
      };
    }
    if (m.includes("insufficient stock")) {
      return {
        ok: false,
        message:
          "Algún stock quedó por debajo de lo reservado en pedidos abiertos.",
      };
    }
    console.error("admin_import_catalog failed", {
      code: error.code,
      message: m,
    });
    return {
      ok: false,
      message: "No se pudo importar. No se guardó ningún cambio.",
    };
  }

  updateTag(CATALOG_TAGS.all);
  updateTag(CATALOG_TAGS.categories);
  return { ok: true, stats: statsSchema.parse(data) };
}

/** Current catalog in the import format, for backup or bulk price edits. */
export async function exportCatalog(): Promise<string[][]> {
  await requireAdmin();
  const supabase = await createSupabaseServerClient();
  // Paged: a backup must never be silently cut at Supabase's 1000-row cap.
  const data = await fetchAllRows((from, to) =>
    supabase
      .from("products")
      .select(
        `name, slug, brand, description, option1_name, option2_name, option3_name, is_active, is_featured,
         category_id,
         variants:product_variants ( sku, option1_value, option2_value, option3_value,
           price_ars_cents, sale_price_ars_cents, stock_on_hand, position )`,
      )
      .order("name")
      .order("id")
      .range(from, to),
  ).catch((e: Error) => {
    throw new Error(`export failed: ${e.message}`);
  });

  // Categories separately (a handful of rows): a subcategory exports as
  // "Parent" + "Child" so the file re-imports in place.
  const { data: cats, error: catError } = await supabase
    .from("categories")
    .select("id, name, parent_id");
  if (catError) throw new Error(`export failed: ${catError.message}`);
  const byId = new Map(cats.map((c) => [c.id, c]));
  const categoryColumns = (id: string | null): [string, string] => {
    const c = id ? byId.get(id) : undefined;
    if (!c) return ["", ""];
    const parent = c.parent_id ? byId.get(c.parent_id) : undefined;
    return parent ? [parent.name, c.name] : [c.name, ""];
  };

  const pesos = (cents: number | null) =>
    cents === null
      ? ""
      : cents % 100 === 0
        ? String(cents / 100)
        : (cents / 100).toFixed(2).replace(".", ",");
  const header = [
    "producto",
    "url",
    "categoria",
    "subcategoria",
    "marca",
    "descripcion",
    "opcion1_nombre",
    "opcion1_valor",
    "opcion2_nombre",
    "opcion2_valor",
    "opcion3_nombre",
    "opcion3_valor",
    "sku",
    "precio",
    "precio_oferta",
    "stock",
    "publicado",
    "destacado",
  ];
  const rows = data.flatMap((p) =>
    [...p.variants]
      .sort((a, b) => a.position - b.position)
      .map((v) => [
        p.name,
        p.slug,
        ...categoryColumns(p.category_id),
        p.brand ?? "",
        p.description ?? "",
        p.option1_name ?? "",
        v.option1_value ?? "",
        p.option2_name ?? "",
        v.option2_value ?? "",
        p.option3_name ?? "",
        v.option3_value ?? "",
        v.sku,
        pesos(Number(v.price_ars_cents)),
        pesos(
          v.sale_price_ars_cents === null
            ? null
            : Number(v.sale_price_ars_cents),
        ),
        String(v.stock_on_hand),
        p.is_active ? "si" : "no",
        p.is_featured ? "si" : "no",
      ]),
  );
  return [header, ...rows];
}
