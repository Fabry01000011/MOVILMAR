import { getPublicEnv } from "@/lib/env";

export const PRODUCT_IMAGES_BUCKET = "product-images";

/** Public CDN URL for an object in the product images bucket. */
export function productImageUrl(storagePath: string): string {
  const base = getPublicEnv().NEXT_PUBLIC_SUPABASE_URL.replace(/\/$/, "");
  const encodedPath = storagePath.split("/").map(encodeURIComponent).join("/");
  return `${base}/storage/v1/object/public/${PRODUCT_IMAGES_BUCKET}/${encodedPath}`;
}
