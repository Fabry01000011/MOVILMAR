"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/features/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { CATALOG_TAGS } from "../queries";
import { categoryInputSchema } from "./category-schema";
import { fieldErrors } from "./product-schema";

export type CategoryResult =
  | { ok: true }
  | { ok: false; message: string; fieldErrors?: Record<string, string> };

type PgError = {
  code?: string;
  message: string;
  hint?: string | null;
  details?: string | null;
};

function refreshCatalog() {
  updateTag(CATALOG_TAGS.all);
  updateTag(CATALOG_TAGS.categories);
}

function describe(error: PgError): CategoryResult {
  if (error.code === "23505") {
    return {
      ok: false,
      message: "Revisá los campos marcados.",
      fieldErrors: { slug: "Ya existe otra categoría con esta dirección web" },
    };
  }
  if (error.hint === "max_depth") {
    return {
      ok: false,
      message:
        "Solo hay dos niveles: elegí como padre una categoría principal.",
      fieldErrors: { parentId: "Esta ya es una subcategoría" },
    };
  }
  if (error.hint === "has_children") {
    return {
      ok: false,
      message:
        "Esta categoría tiene subcategorías, así que no puede pasar a ser subcategoría.",
      fieldErrors: { parentId: "Tiene subcategorías" },
    };
  }
  console.error("category write failed", {
    code: error.code,
    message: error.message,
  });
  return { ok: false, message: "No se pudo guardar la categoría." };
}

export async function saveCategory(input: unknown): Promise<CategoryResult> {
  await requireAdmin();
  const parsed = categoryInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Revisá los campos marcados.",
      fieldErrors: fieldErrors(parsed.error),
    };
  }
  const c = parsed.data;
  const supabase = await createSupabaseServerClient();
  const row = {
    name: c.name,
    slug: c.slug,
    parent_id: c.parentId || null,
    description: c.description || null,
    is_active: c.isActive,
  };

  if (c.id) {
    const { error } = await supabase
      .from("categories")
      .update(row)
      .eq("id", c.id);
    if (error) return describe(error);
  } else {
    // New categories go last among their siblings.
    let last = supabase
      .from("categories")
      .select("position")
      .order("position", { ascending: false })
      .limit(1);
    last = row.parent_id
      ? last.eq("parent_id", row.parent_id)
      : last.is("parent_id", null);
    const { data: lastRow } = await last.maybeSingle();
    const { error } = await supabase
      .from("categories")
      .insert({ ...row, position: (lastRow?.position ?? -1) + 1 });
    if (error) return describe(error);
  }

  refreshCatalog();
  return { ok: true };
}

export async function deleteCategory(
  categoryId: string,
): Promise<CategoryResult> {
  await requireAdmin();
  const id = z.uuid().safeParse(categoryId);
  if (!id.success) return { ok: false, message: "Categoría inválida." };

  const supabase = await createSupabaseServerClient();
  // Products keep existing and move to "Sin categoría" (FK on delete set null).
  // Subcategories block the delete (FK on delete restrict).
  const { error } = await supabase
    .from("categories")
    .delete()
    .eq("id", id.data);
  if (error) {
    if (error.code === "23503") {
      return { ok: false, message: "Primero borrá o mové sus subcategorías." };
    }
    return describe(error);
  }
  refreshCatalog();
  return { ok: true };
}

/** Swaps a category with its neighbor among siblings, renumbering 0..n-1. */
export async function moveCategory(
  categoryId: string,
  direction: "up" | "down",
): Promise<CategoryResult> {
  await requireAdmin();
  const id = z.uuid().safeParse(categoryId);
  if (!id.success || (direction !== "up" && direction !== "down")) {
    return { ok: false, message: "Movimiento inválido." };
  }

  const supabase = await createSupabaseServerClient();
  const { data: current, error: currentError } = await supabase
    .from("categories")
    .select("parent_id")
    .eq("id", id.data)
    .single();
  if (currentError)
    return { ok: false, message: "No se encontró la categoría." };

  let siblingsQuery = supabase
    .from("categories")
    .select("id")
    .order("position")
    .order("name");
  siblingsQuery = current.parent_id
    ? siblingsQuery.eq("parent_id", current.parent_id)
    : siblingsQuery.is("parent_id", null);
  const { data: siblings, error } = await siblingsQuery;
  if (error) return describe(error);

  const order = siblings.map((s) => s.id);
  const from = order.indexOf(id.data);
  const to = direction === "up" ? from - 1 : from + 1;
  if (from < 0 || to < 0 || to >= order.length) return { ok: true };
  [order[from], order[to]] = [order[to]!, order[from]!];

  for (const [position, siblingId] of order.entries()) {
    const { error: updateError } = await supabase
      .from("categories")
      .update({ position })
      .eq("id", siblingId);
    if (updateError) return describe(updateError);
  }
  refreshCatalog();
  return { ok: true };
}
