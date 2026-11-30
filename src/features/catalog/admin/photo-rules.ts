/**
 * Rules shared by the browser (before uploading) and the server (before
 * registering). The database enforces the same path format with a CHECK
 * constraint, so a bypassed client still cannot store an invalid row.
 */

export const MAX_PHOTOS_PER_PRODUCT = 10;
/** Longest side after resizing; enough for zoom on retina screens. */
export const MAX_DIMENSION_PX = 1600;
/** Originals above this are rejected before any work (phone photos are ~3-8 MB). */
export const MAX_SOURCE_BYTES = 25 * 1024 * 1024;
/** Mirrors the bucket's file_size_limit. */
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export const ACCEPTED_SOURCE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
  "image/heic",
  "image/heif",
] as const;

const EXTENSION_BY_TYPE = {
  "image/webp": "webp",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/avif": "avif",
} as const;

export type UploadContentType = keyof typeof EXTENSION_BY_TYPE;

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

export function isUploadContentType(type: string): type is UploadContentType {
  return type in EXTENSION_BY_TYPE;
}

export function buildPhotoPath(
  productId: string,
  contentType: UploadContentType,
): string {
  return `products/${productId}/${crypto.randomUUID()}.${EXTENSION_BY_TYPE[contentType]}`;
}

export function isValidPhotoPath(productId: string, path: string): boolean {
  if (!new RegExp(`^${UUID}$`).test(productId)) return false;
  return new RegExp(
    `^products/${productId}/${UUID}\\.(webp|jpg|png|avif)$`,
  ).test(path);
}

/** Scales the longest side down to `max`; never upscales. */
export function fitWithin(
  width: number,
  height: number,
  max = MAX_DIMENSION_PX,
): { width: number; height: number } {
  if (width <= 0 || height <= 0) throw new RangeError("Invalid image size");
  const scale = Math.min(1, max / Math.max(width, height));
  return {
    width: Math.round(width * scale),
    height: Math.round(height * scale),
  };
}
