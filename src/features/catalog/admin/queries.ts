import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { fetchAllRows } from "@/lib/supabase/fetch-all";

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
  skus: string[];
  photoCount: number;
  coverPath: string | null;
};

export async function listAdminProducts(): Promise<AdminProductRow[]> {
  const supabase = await createSupabaseServerClient();
  // Paged: the catalog exceeds Supabase's 1000-row response cap.
  const data = await fetchAllRows((from, to) =>
    supabase
      .from("products")
      .select(
        `id, slug, name, is_active,
         category:categories ( name ),
         variants:product_variants ( id, sku ),
         images:product_images ( storage_path, position )`,
      )
      .order("name")
      .order("id")
      .range(from, to),
  ).catch((e: Error) => {
    throw new Error(`admin products failed: ${e.message}`);
  });

  return data.map((p) => {
    const cover = [...p.images].sort((a, b) => a.position - b.position)[0];
    return {
      id: p.id,
      slug: p.slug,
      name: p.name,
      isActive: p.is_active,
      categoryName: p.category?.name ?? null,
      variantCount: p.variants.length,
      skus: p.variants.map((v) => v.sku),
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

export type AdminCategoryOption = {
  id: string;
  name: string;
  parentId: string | null;
  isActive: boolean;
};

/** All categories, hidden ones included, parents before children. */
export async function listAdminCategoryOptions(): Promise<
  AdminCategoryOption[]
> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("categories")
    .select("id, name, parent_id, is_active, position")
    .order("position")
    .order("name");
  if (error) throw new Error(`admin categories failed: ${error.message}`);

  const parents = data.filter((c) => c.parent_id === null);
  return parents
    .flatMap((parent) => [
      parent,
      ...data.filter((c) => c.parent_id === parent.id),
    ])
    .map((c) => ({
      id: c.id,
      name: c.name,
      parentId: c.parent_id,
      isActive: c.is_active,
    }));
}

export type AdminVariant = {
  id: string;
  sku: string;
  options: [string, string, string];
  priceCents: number;
  salePriceCents: number | null;
  stockOnHand: number;
  stockReserved: number;
  lowStockThreshold: number;
  isActive: boolean;
};

export type AdminProductDetail = {
  id: string;
  name: string;
  slug: string;
  categoryId: string | null;
  brand: string | null;
  description: string | null;
  optionNames: [string, string, string];
  isActive: boolean;
  isFeatured: boolean;
  /** Bumped on every save; used to reset the editor with fresh data. */
  updatedAt: string;
  photoCount: number;
  variants: AdminVariant[];
};

export async function getAdminProduct(
  productId: string,
): Promise<AdminProductDetail | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("products")
    .select(
      `id, name, slug, category_id, brand, description,
       option1_name, option2_name, option3_name, is_active, is_featured, updated_at,
       images:product_images ( id ),
       variants:product_variants (
         id, sku, option1_value, option2_value, option3_value,
         price_ars_cents, sale_price_ars_cents, stock_on_hand, stock_reserved,
         low_stock_threshold, is_active, position
       )`,
    )
    .eq("id", productId)
    .maybeSingle();
  if (error) throw new Error(`admin product failed: ${error.message}`);
  if (!data) return null;

  return {
    id: data.id,
    name: data.name,
    slug: data.slug,
    categoryId: data.category_id,
    brand: data.brand,
    description: data.description,
    optionNames: [
      data.option1_name ?? "",
      data.option2_name ?? "",
      data.option3_name ?? "",
    ],
    isActive: data.is_active,
    isFeatured: data.is_featured,
    updatedAt: data.updated_at,
    photoCount: data.images.length,
    variants: [...data.variants]
      .sort((a, b) => a.position - b.position || a.sku.localeCompare(b.sku))
      .map((v) => ({
        id: v.id,
        sku: v.sku,
        options: [
          v.option1_value ?? "",
          v.option2_value ?? "",
          v.option3_value ?? "",
        ],
        priceCents: Number(v.price_ars_cents),
        salePriceCents:
          v.sale_price_ars_cents === null
            ? null
            : Number(v.sale_price_ars_cents),
        stockOnHand: v.stock_on_hand,
        stockReserved: v.stock_reserved,
        lowStockThreshold: v.low_stock_threshold,
        isActive: v.is_active,
      })),
  };
}

export type AdminCategory = {
  id: string;
  name: string;
  slug: string;
  parentId: string | null;
  description: string | null;
  position: number;
  isActive: boolean;
  productCount: number;
};

/** Categories for the category manager: parents first, children under them. */
export async function listAdminCategories(): Promise<AdminCategory[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("categories")
    .select(
      "id, name, slug, parent_id, description, position, is_active, products ( count )",
    )
    .order("position")
    .order("name");
  if (error) throw new Error(`admin categories failed: ${error.message}`);

  const rows: AdminCategory[] = data.map((c) => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    parentId: c.parent_id,
    description: c.description,
    position: c.position,
    isActive: c.is_active,
    productCount: c.products[0]?.count ?? 0,
  }));
  return rows
    .filter((c) => c.parentId === null)
    .flatMap((parent) => [
      parent,
      ...rows.filter((c) => c.parentId === parent.id),
    ]);
}
