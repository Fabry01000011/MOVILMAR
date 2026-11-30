"use client";

import {
  ArrowDown,
  ArrowUp,
  ImagePlus,
  Loader2,
  Star,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { ProductImage } from "../components/product-image";
import { PRODUCT_IMAGES_BUCKET } from "../images";
import {
  deleteProductPhoto,
  moveProductPhoto,
  registerProductPhoto,
  updateProductPhotoAlt,
} from "./photo-actions";
import { MAX_PHOTOS_PER_PRODUCT, buildPhotoPath } from "./photo-rules";
import type { AdminPhoto } from "./queries";
import { PhotoError, preparePhoto } from "./resize-photo";

type UploadStatus = {
  name: string;
  state: "working" | "done" | "error";
  message?: string;
};

export function PhotoManager({
  productId,
  productName,
  photos,
}: {
  productId: string;
  productName: string;
  photos: AdminPhoto[];
}) {
  const router = useRouter();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploads, setUploads] = useState<UploadStatus[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const remainingSlots = MAX_PHOTOS_PER_PRODUCT - photos.length;
  const uploading = uploads.some((u) => u.state === "working");

  async function uploadOne(file: File, index: number) {
    const update = (patch: Partial<UploadStatus>) =>
      setUploads((current) =>
        current.map((u, i) => (i === index ? { ...u, ...patch } : u)),
      );

    try {
      const { blob, contentType } = await preparePhoto(file);
      const path = buildPhotoPath(productId, contentType);
      const supabase = createSupabaseBrowserClient();

      const { error: uploadError } = await supabase.storage
        .from(PRODUCT_IMAGES_BUCKET)
        .upload(path, blob, {
          contentType,
          cacheControl: "31536000",
          upsert: false,
        });
      if (uploadError)
        throw new PhotoError("No pudimos subir la foto. Revisá tu conexión.");

      const result = await registerProductPhoto({
        productId,
        path,
        alt: productName,
      });
      if (!result.ok) {
        // Do not leave an unreferenced file behind.
        await supabase.storage.from(PRODUCT_IMAGES_BUCKET).remove([path]);
        throw new PhotoError(result.error);
      }
      update({ state: "done" });
    } catch (error) {
      update({
        state: "error",
        message:
          error instanceof PhotoError
            ? error.message
            : "Error inesperado al subir la foto.",
      });
      if (!(error instanceof PhotoError)) console.error(error);
    }
  }

  async function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0 || uploading) return;
    const files = Array.from(fileList).slice(0, Math.max(0, remainingSlots));
    if (files.length === 0) {
      setActionError(`Este producto ya tiene ${MAX_PHOTOS_PER_PRODUCT} fotos.`);
      return;
    }
    setActionError(null);
    const start = uploads.length;
    setUploads((current) => [
      ...current,
      ...files.map((f) => ({ name: f.name, state: "working" as const })),
    ]);
    // Sequential: keeps positions in selection order and bandwidth predictable.
    for (const [offset, file] of files.entries()) {
      await uploadOne(file, start + offset);
    }
    if (inputRef.current) inputRef.current.value = "";
    router.refresh();
  }

  function runAction(action: () => Promise<{ ok: boolean; error?: string }>) {
    setActionError(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok)
        setActionError(result.error ?? "No pudimos completar la acción.");
      router.refresh();
    });
  }

  return (
    <div className="grid gap-6">
      <label
        htmlFor={inputId}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          void handleFiles(e.dataTransfer.files);
        }}
        className={cn(
          "flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed p-8 text-center transition-colors",
          isDragging
            ? "border-primary bg-primary/5"
            : "hover:border-primary/60",
          (uploading || remainingSlots <= 0) &&
            "pointer-events-none opacity-60",
        )}
      >
        {uploading ? (
          <Loader2
            className="text-primary size-8 animate-spin"
            aria-hidden="true"
          />
        ) : (
          <ImagePlus className="text-primary size-8" aria-hidden="true" />
        )}
        <span className="font-semibold">
          {uploading
            ? "Subiendo fotos…"
            : "Tocá para elegir fotos o arrastralas acá"}
        </span>
        <span className="text-muted-foreground text-sm">
          JPG, PNG o WebP. Se optimizan automáticamente. Quedan{" "}
          {Math.max(0, remainingSlots)} de {MAX_PHOTOS_PER_PRODUCT}.
        </span>
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif"
          multiple
          className="sr-only"
          disabled={uploading || remainingSlots <= 0}
          onChange={(e) => void handleFiles(e.target.files)}
        />
      </label>

      {uploads.length > 0 ? (
        <ul className="grid gap-1 text-sm" aria-live="polite">
          {uploads.map((u, i) => (
            <li
              key={`${u.name}-${i}`}
              className={cn(
                u.state === "error" && "text-destructive",
                u.state === "done" && "text-success",
                u.state === "working" && "text-muted-foreground",
              )}
            >
              {u.state === "working"
                ? "Subiendo"
                : u.state === "done"
                  ? "Lista"
                  : "Error"}
              : {u.name}
              {u.message ? ` — ${u.message}` : null}
            </li>
          ))}
        </ul>
      ) : null}

      {actionError ? (
        <p
          role="alert"
          className="border-destructive/30 bg-destructive/10 text-destructive rounded-md border px-3 py-2 text-sm"
        >
          {actionError}
        </p>
      ) : null}

      {photos.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          Este producto todavía no tiene fotos.
        </p>
      ) : (
        <ol
          className={cn(
            "grid gap-4 sm:grid-cols-2 lg:grid-cols-3",
            isPending && "opacity-70",
          )}
        >
          {photos.map((photo, index) => (
            <li
              key={photo.id}
              className="bg-card grid gap-3 rounded-xl border p-3"
            >
              <div className="relative">
                <ProductImage
                  path={photo.path}
                  alt={photo.alt ?? productName}
                  sizes="300px"
                  className="rounded-lg"
                />
                {index === 0 ? (
                  <span className="bg-primary text-primary-foreground absolute top-2 left-2 inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold">
                    <Star className="size-3" aria-hidden="true" /> Portada
                  </span>
                ) : null}
              </div>

              <form
                className="grid gap-1.5"
                onSubmit={(e) => {
                  e.preventDefault();
                  const value =
                    new FormData(e.currentTarget).get("alt")?.toString() ?? "";
                  runAction(() => updateProductPhotoAlt(photo.id, value));
                }}
              >
                <label
                  className="text-xs font-medium"
                  htmlFor={`alt-${photo.id}`}
                >
                  Descripción de la foto (accesibilidad y Google)
                </label>
                <div className="flex gap-2">
                  <input
                    id={`alt-${photo.id}`}
                    name="alt"
                    defaultValue={photo.alt ?? ""}
                    maxLength={200}
                    className="border-input bg-background h-9 min-w-0 flex-1 rounded-md border px-2 text-sm"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    variant="outline"
                    disabled={isPending}
                  >
                    Guardar
                  </Button>
                </div>
              </form>

              <div className="flex items-center justify-between gap-2">
                <div className="flex gap-1">
                  <Button
                    size="icon"
                    variant="outline"
                    aria-label="Mover antes"
                    disabled={isPending || index === 0}
                    onClick={() =>
                      runAction(() => moveProductPhoto(photo.id, "up"))
                    }
                  >
                    <ArrowUp />
                  </Button>
                  <Button
                    size="icon"
                    variant="outline"
                    aria-label="Mover después"
                    disabled={isPending || index === photos.length - 1}
                    onClick={() =>
                      runAction(() => moveProductPhoto(photo.id, "down"))
                    }
                  >
                    <ArrowDown />
                  </Button>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                  disabled={isPending}
                  onClick={() => {
                    if (
                      window.confirm("¿Borrar esta foto? No se puede deshacer.")
                    ) {
                      runAction(() => deleteProductPhoto(photo.id));
                    }
                  }}
                >
                  <Trash2 aria-hidden="true" /> Borrar
                </Button>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
