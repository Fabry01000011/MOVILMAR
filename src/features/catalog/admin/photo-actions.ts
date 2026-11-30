"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/features/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { PRODUCT_IMAGES_BUCKET } from "../images";
import { CATALOG_TAGS } from "../queries";
import { MAX_PHOTOS_PER_PRODUCT, isValidPhotoPath } from "./photo-rules";

/**
 * Photo mutations run with the admin's own session: RLS (product_images admin
 * write) and Storage policies (admin only) apply on top of requireAdmin().
 */

export type PhotoActionResult = { ok: true } | { ok: false; error: string };

const uuid = z.uuid();
const altText = z
  .string()
  .trim()
  .max(200, "El texto alternativo admite hasta 200 caracteres.")
  .transform((v) => (v === "" ? null : v));

async function refreshProductCaches(slug: string | null) {
  updateTag(CATALOG_TAGS.all);
  if (slug) updateTag(CATALOG_TAGS.product(slug));
}

export async function registerProductPhoto(input: {
  productId: string;
  path: string;
  alt?: string;
}): Promise<PhotoActionResult> {
  await requireAdmin();
  const productId = uuid.safeParse(input.productId);
  const alt = altText.safeParse(input.alt ?? "");
  if (
    !productId.success ||
    !alt.success ||
    !isValidPhotoPath(input.productId, input.path)
  ) {
    return { ok: false, error: "Datos de la foto inválidos." };
  }

  const supabase = await createSupabaseServerClient();

  const { data: product, error: productError } = await supabase
    .from("products")
    .select("slug, images:product_images(position)")
    .eq("id", productId.data)
    .maybeSingle();
  if (productError || !product)
    return { ok: false, error: "El producto no existe." };
  if (product.images.length >= MAX_PHOTOS_PER_PRODUCT) {
    await supabase.storage.from(PRODUCT_IMAGES_BUCKET).remove([input.path]);
    return {
      ok: false,
      error: `Cada producto admite hasta ${MAX_PHOTOS_PER_PRODUCT} fotos.`,
    };
  }

  // The browser uploaded the file; confirm it is really there before
  // pointing the catalog at it.
  const { data: exists } = await supabase.storage
    .from(PRODUCT_IMAGES_BUCKET)
    .exists(input.path);
  if (!exists)
    return {
      ok: false,
      error: "La foto no terminó de subirse. Intentá de nuevo.",
    };

  const nextPosition =
    Math.max(-1, ...product.images.map((i) => i.position)) + 1;
  const { error } = await supabase.from("product_images").insert({
    product_id: productId.data,
    storage_path: input.path,
    alt_text: alt.data,
    position: nextPosition,
  });
  if (error) {
    console.error("[photos] register failed", error);
    return { ok: false, error: "No pudimos guardar la foto." };
  }

  await refreshProductCaches(product.slug);
  return { ok: true };
}

export async function deleteProductPhoto(
  imageId: string,
): Promise<PhotoActionResult> {
  await requireAdmin();
  const id = uuid.safeParse(imageId);
  if (!id.success) return { ok: false, error: "Foto inválida." };

  const supabase = await createSupabaseServerClient();
  const { data: deleted, error } = await supabase
    .from("product_images")
    .delete()
    .eq("id", id.data)
    .select("storage_path, product:products(slug)")
    .maybeSingle();
  if (error || !deleted)
    return { ok: false, error: "No pudimos borrar la foto." };

  // Row first, file second: if removing the file fails we only leave an
  // unreferenced object, never a catalog entry pointing at a missing file.
  const { error: storageError } = await supabase.storage
    .from(PRODUCT_IMAGES_BUCKET)
    .remove([deleted.storage_path]);
  if (storageError)
    console.error("[photos] orphaned file", deleted.storage_path, storageError);

  await refreshProductCaches(deleted.product?.slug ?? null);
  return { ok: true };
}

/** Swaps the photo with its neighbor. Position 0 is the cover. */
export async function moveProductPhoto(
  imageId: string,
  direction: "up" | "down",
): Promise<PhotoActionResult> {
  await requireAdmin();
  const id = uuid.safeParse(imageId);
  if (!id.success || (direction !== "up" && direction !== "down")) {
    return { ok: false, error: "Movimiento inválido." };
  }

  const supabase = await createSupabaseServerClient();
  const { data: image } = await supabase
    .from("product_images")
    .select("product_id, product:products(slug)")
    .eq("id", id.data)
    .maybeSingle();
  if (!image) return { ok: false, error: "La foto no existe." };

  const { data: siblings, error } = await supabase
    .from("product_images")
    .select("id, position, created_at")
    .eq("product_id", image.product_id)
    .order("position")
    .order("created_at");
  if (error || !siblings)
    return { ok: false, error: "No pudimos ordenar las fotos." };

  const ordered = siblings.map((s) => s.id);
  const from = ordered.indexOf(id.data);
  const to = direction === "up" ? from - 1 : from + 1;
  if (from < 0 || to < 0 || to >= ordered.length) return { ok: true };
  [ordered[from], ordered[to]] = [ordered[to]!, ordered[from]!];

  // Rewrite positions 0..n-1 so gaps or ties from earlier edits disappear.
  const results = await Promise.all(
    ordered.map((photoId, position) =>
      supabase.from("product_images").update({ position }).eq("id", photoId),
    ),
  );
  if (results.some((r) => r.error))
    return { ok: false, error: "No pudimos ordenar las fotos." };

  await refreshProductCaches(image.product?.slug ?? null);
  return { ok: true };
}

export async function updateProductPhotoAlt(
  imageId: string,
  alt: string,
): Promise<PhotoActionResult> {
  await requireAdmin();
  const id = uuid.safeParse(imageId);
  const parsed = altText.safeParse(alt);
  if (!id.success) return { ok: false, error: "Foto inválida." };
  if (!parsed.success)
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Texto inválido.",
    };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("product_images")
    .update({ alt_text: parsed.data })
    .eq("id", id.data)
    .select("product:products(slug)")
    .maybeSingle();
  if (error || !data)
    return { ok: false, error: "No pudimos guardar el texto." };

  await refreshProductCaches(data.product?.slug ?? null);
  return { ok: true };
}
