"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/features/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { PRODUCT_IMAGES_BUCKET } from "../images";
import { CATALOG_TAGS } from "../queries";
import {
  fieldErrors,
  productInputSchema,
  toSavePayload,
} from "./product-schema";

export type SaveProductResult =
  | { ok: true; id: string }
  | { ok: false; message: string; fieldErrors: Record<string, string> };

type PgError = {
  code?: string;
  message: string;
  details?: string | null;
  hint?: string | null;
};

/** Maps database errors to messages an admin can act on. */
function describeDbError(
  error: PgError,
): Pick<Extract<SaveProductResult, { ok: false }>, "message" | "fieldErrors"> {
  const text = `${error.message} ${error.details ?? ""}`;
  if (error.code === "23505") {
    if (text.includes("products_slug_key")) {
      return {
        message: "Revisá los campos marcados.",
        fieldErrors: { slug: "Ya existe otro producto con esta dirección web" },
      };
    }
    if (text.includes("product_variants_sku_key")) {
      return {
        message:
          "Uno de los SKU ya lo usa otro producto. Cada SKU debe ser único.",
        fieldErrors: {},
      };
    }
    if (text.includes("product_variants_unique_options")) {
      return {
        message:
          "Ya existe una variante con esas mismas opciones (puede estar desactivada).",
        fieldErrors: {},
      };
    }
  }
  if (error.code === "42501") {
    return {
      message: "Tu usuario no tiene permiso para editar productos.",
      fieldErrors: {},
    };
  }
  return {
    message: "No se pudo guardar. Revisá los datos e intentá de nuevo.",
    fieldErrors: {},
  };
}

export async function saveProduct(input: unknown): Promise<SaveProductResult> {
  await requireAdmin();

  const parsed = productInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Revisá los campos marcados.",
      fieldErrors: fieldErrors(parsed.error),
    };
  }

  const payload = toSavePayload(parsed.data);
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("admin_save_product", {
    p_product: payload.product,
    p_variants: payload.variants,
  });
  if (error) {
    console.error("admin_save_product failed", {
      code: error.code,
      message: error.message,
    });
    return { ok: false, ...describeDbError(error) };
  }

  updateTag(CATALOG_TAGS.all);
  return { ok: true, id: data };
}

export type DeleteProductResult = { ok: true } | { ok: false; message: string };

export async function deleteProduct(
  productId: string,
): Promise<DeleteProductResult> {
  await requireAdmin();
  const id = z.uuid().safeParse(productId);
  if (!id.success) return { ok: false, message: "Producto inválido." };

  const supabase = await createSupabaseServerClient();
  const { data: paths, error } = await supabase.rpc("admin_delete_product", {
    p_product_id: id.data,
  });
  if (error) {
    if (error.hint === "has_history") {
      return {
        ok: false,
        message:
          "Este producto ya tuvo stock o ventas, así que no se puede borrar sin perder el historial. Ocultalo desmarcando «Publicado».",
      };
    }
    console.error("admin_delete_product failed", {
      code: error.code,
      message: error.message,
    });
    return { ok: false, message: "No se pudo borrar el producto." };
  }

  // The row is gone; now remove its files. A failure here leaves orphan
  // files (wasted storage, never shown), so it is logged, not surfaced.
  if (paths.length > 0) {
    const { error: storageError } = await supabase.storage
      .from(PRODUCT_IMAGES_BUCKET)
      .remove(paths);
    if (storageError) {
      console.error("product images cleanup failed", {
        productId: id.data,
        count: paths.length,
        message: storageError.message,
      });
    }
  }

  updateTag(CATALOG_TAGS.all);
  return { ok: true };
}
