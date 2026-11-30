import {
  ACCEPTED_SOURCE_TYPES,
  MAX_SOURCE_BYTES,
  MAX_UPLOAD_BYTES,
  type UploadContentType,
  fitWithin,
  isUploadContentType,
} from "./photo-rules";

export class PhotoError extends Error {}

export type PreparedPhoto = { blob: Blob; contentType: UploadContentType };

/**
 * Browser-only. Decodes, downsizes and re-encodes a photo before upload:
 * phone photos (3-8 MB) end up around 150-400 KB, and EXIF metadata such as
 * GPS location is dropped because only pixels are re-encoded.
 */
export async function preparePhoto(file: File): Promise<PreparedPhoto> {
  if (!(ACCEPTED_SOURCE_TYPES as readonly string[]).includes(file.type)) {
    throw new PhotoError("Formato no soportado. Usá JPG, PNG o WebP.");
  }
  if (file.size > MAX_SOURCE_BYTES) {
    throw new PhotoError("La foto pesa más de 25 MB.");
  }

  let bitmap: ImageBitmap;
  try {
    // Applies the EXIF orientation so portrait photos are not rotated.
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new PhotoError(
      "No pudimos leer esta foto. Si es HEIC (iPhone), convertila a JPG e intentá de nuevo.",
    );
  }

  const { width, height } = fitWithin(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context)
    throw new PhotoError("Tu navegador no permite procesar imágenes.");
  context.imageSmoothingQuality = "high";
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  // WebP first; browsers that cannot encode it return PNG, so fall back to JPEG.
  let blob = await toBlob(canvas, "image/webp", 0.85);
  if (!blob || blob.type !== "image/webp") {
    blob = await toBlob(canvas, "image/jpeg", 0.88);
  }
  if (!blob || !isUploadContentType(blob.type)) {
    throw new PhotoError("No pudimos convertir la foto.");
  }
  if (blob.size > MAX_UPLOAD_BYTES) {
    throw new PhotoError(
      "La foto sigue siendo demasiado pesada después de comprimirla.",
    );
  }
  return { blob, contentType: blob.type };
}

function toBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}
