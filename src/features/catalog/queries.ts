import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { type CatalogFilters, PAGE_SIZE, toDbSort } from "./filters";
import type { VariantView } from "./variants";

/**
 * Cache tags. Admin mutations (Sprint 2) call updateTag/revalidateTag with
 * these so edits show up immediately instead of waiting for expiry.
 */
export const CATALOG_TAGS = {
  all: "catalog",
  categories: "catalog:categories",
  product: (slug: string) => `catalog:product:${slug}`,
} as const;

export type ProductCard = {
  id: string;
  slug: string;
  name: string;
  brand: string | null;
  categoryName: string | null;
  priceFromCents: number;
  listPriceCents: number;
  hasSale: boolean;
  hasPriceRange: boolean;
  availableUnits: number;
  coverImagePath: string | null;
};

export type CatalogPage = {
  products: ProductCard[];
  total: number;
  page: number;
  pageCount: number;
};

export type Category = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  parentId: string | null;
};

export type ProductDetail = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  brand: string | null;
  optionNames: string[];
  category: { slug: string; name: string } | null;
  variants: VariantView[];
  images: { path: string; alt: string | null; variantId: string | null }[];
};

export async function searchCatalog(
  filters: CatalogFilters,
): Promise<CatalogPage> {
  "use cache";
  cacheTag(CATALOG_TAGS.all);
  // Stock shown on cards may lag by about a minute; checkout re-validates it.
  cacheLife("minutes");

  const supabase = createSupabasePublicClient();
  const { data, error } = await supabase.rpc("catalog_search", {
    p_query: filters.query ?? undefined,
    p_category_slug: filters.category ?? undefined,
    p_min_price_cents:
      filters.minPesos !== null ? filters.minPesos * 100 : undefined,
    p_max_price_cents:
      filters.maxPesos !== null ? filters.maxPesos * 100 : undefined,
    p_only_available: filters.onlyAvailable,
    p_sort: toDbSort(filters.sort),
    p_limit: PAGE_SIZE,
    p_offset: (filters.page - 1) * PAGE_SIZE,
  });
  if (error) throw new Error(`catalog_search failed: ${error.message}`);

  const total = Number(data[0]?.total_count ?? 0);
  return {
    products: data.map(toProductCard),
    total,
    page: filters.page,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

export async function getFeaturedProducts(limit = 8): Promise<ProductCard[]> {
  "use cache";
  cacheTag(CATALOG_TAGS.all);
  cacheLife("minutes");

  const supabase = createSupabasePublicClient();
  const { data, error } = await supabase.rpc("catalog_search", {
    p_featured_only: true,
    p_only_available: true,
    p_limit: limit,
  });
  if (error) throw new Error(`featured products failed: ${error.message}`);
  return data.map(toProductCard);
}

export async function getCategories(): Promise<Category[]> {
  "use cache";
  cacheTag(CATALOG_TAGS.all, CATALOG_TAGS.categories);
  cacheLife("hours");

  const supabase = createSupabasePublicClient();
  const { data, error } = await supabase
    .from("categories")
    .select("id, slug, name, description, parent_id")
    .eq("is_active", true)
    .order("position")
    .order("name");
  if (error) throw new Error(`categories failed: ${error.message}`);
  return data.map((c) => ({
    id: c.id,
    slug: c.slug,
    name: c.name,
    description: c.description,
    parentId: c.parent_id,
  }));
}

export async function getProductBySlug(
  slug: string,
): Promise<ProductDetail | null> {
  "use cache";
  cacheTag(CATALOG_TAGS.all, CATALOG_TAGS.product(slug));
  cacheLife("minutes");

  const supabase = createSupabasePublicClient();
  const { data, error } = await supabase
    .from("products")
    .select(
      `id, slug, name, description, brand, option1_name, option2_name, option3_name,
       category:categories ( slug, name, is_active ),
       variants:product_variants ( id, sku, option1_value, option2_value, option3_value,
         price_ars_cents, sale_price_ars_cents, stock_on_hand, stock_reserved, is_active, position ),
       images:product_images ( storage_path, alt_text, position, variant_id, created_at )`,
    )
    .eq("slug", slug)
    .eq("is_active", true)
    .maybeSingle();
  if (error) throw new Error(`product ${slug} failed: ${error.message}`);
  if (!data) return null;

  const variants = data.variants
    .filter((v) => v.is_active)
    .sort((a, b) => a.position - b.position)
    .map((v): VariantView => ({
      id: v.id,
      sku: v.sku,
      options: [v.option1_value, v.option2_value, v.option3_value],
      priceCents: v.price_ars_cents,
      salePriceCents: v.sale_price_ars_cents,
      available: Math.max(0, v.stock_on_hand - v.stock_reserved),
    }));
  // A published product without purchasable variants is not shown.
  if (variants.length === 0) return null;

  const optionNames = [
    data.option1_name,
    data.option2_name,
    data.option3_name,
  ].filter((n): n is string => n !== null);

  return {
    id: data.id,
    slug: data.slug,
    name: data.name,
    description: data.description,
    brand: data.brand,
    optionNames,
    category:
      data.category && data.category.is_active
        ? { slug: data.category.slug, name: data.category.name }
        : null,
    variants: variants.map((v) => ({
      ...v,
      options: v.options.slice(0, optionNames.length),
    })),
    images: [...data.images]
      .sort(
        (a, b) =>
          a.position - b.position || a.created_at.localeCompare(b.created_at),
      )
      .map((i) => ({
        path: i.storage_path,
        alt: i.alt_text,
        variantId: i.variant_id,
      })),
  };
}

type CatalogRow = {
  id: string;
  slug: string;
  name: string;
  brand: string | null;
  category_name: string | null;
  price_from_cents: number;
  list_price_cents: number;
  has_sale: boolean;
  has_price_range: boolean;
  available_units: number;
  cover_image_path: string | null;
};

function toProductCard(row: CatalogRow): ProductCard {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    brand: row.brand,
    categoryName: row.category_name,
    priceFromCents: row.price_from_cents,
    listPriceCents: row.list_price_cents,
    hasSale: row.has_sale,
    hasPriceRange: row.has_price_range,
    availableUnits: row.available_units,
    coverImagePath: row.cover_image_path,
  };
}
