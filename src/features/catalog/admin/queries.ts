import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Admin reads run with the admin's session (RLS shows drafts too) and are
 * never cached: the backoffice must always show the current state.
 */

export type AdminProductRow = {
  id: string;
  slug: string;
  name: string;
  isActive: boolean;
  categoryName: string | null;
  variantCount: number;
  photoCount: number;
  coverPath: string | null;
};

export async function listAdminProducts(): Promise<AdminProductRow[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("products")
    .select(
      `id, slug, name, is_active,
       category:categories ( name ),
       variants:product_variants ( id ),
       images:product_images ( storage_path, position )`,
    )
    .order("name");
  if (error) throw new Error(`admin products failed: ${error.message}`);

  return data.map((p) => {
    const cover = [...p.images].sort((a, b) => a.position - b.position)[0];
    return {
      id: p.id,
      slug: p.slug,
      name: p.name,
      isActive: p.is_active,
      categoryName: p.category?.name ?? null,
      variantCount: p.variants.length,
      photoCount: p.images.length,
      coverPath: cover?.storage_path ?? null,
    };
  });
}

export type AdminPhoto = { id: string; path: string; alt: string | null };

export type AdminProductPhotos = {
  id: string;
  slug: string;
  name: string;
  isActive: boolean;
  photos: AdminPhoto[];
};

export async function getAdminProductPhotos(
  productId: string,
): Promise<AdminProductPhotos | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("products")
    .select(
      "id, slug, name, is_active, images:product_images ( id, storage_path, alt_text, position, created_at )",
    )
    .eq("id", productId)
    .maybeSingle();
  if (error) throw new Error(`admin product photos failed: ${error.message}`);
  if (!data) return null;

  return {
    id: data.id,
    slug: data.slug,
    name: data.name,
    isActive: data.is_active,
    photos: [...data.images]
      .sort(
        (a, b) =>
          a.position - b.position || a.created_at.localeCompare(b.created_at),
      )
      .map((i) => ({ id: i.id, path: i.storage_path, alt: i.alt_text })),
  };
}
