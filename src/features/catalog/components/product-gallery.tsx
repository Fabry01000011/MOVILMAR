"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { ProductImage } from "./product-image";

type GalleryImage = { path: string; alt: string | null };

export function ProductGallery({
  images,
  productName,
}: {
  images: GalleryImage[];
  productName: string;
}) {
  const [active, setActive] = useState(0);
  const current = images[active] ?? null;

  return (
    <div className="grid gap-3">
      <ProductImage
        path={current?.path ?? null}
        alt={current?.alt ?? productName}
        sizes="(min-width: 1024px) 50vw, 100vw"
        priority
        className="rounded-2xl border"
      />
      {images.length > 1 ? (
        <ul
          className="flex gap-2 overflow-x-auto"
          aria-label="Fotos del producto"
        >
          {images.map((image, index) => (
            <li key={image.path} className="shrink-0">
              <button
                type="button"
                onClick={() => setActive(index)}
                aria-label={`Ver foto ${index + 1} de ${images.length}`}
                aria-current={index === active ? "true" : undefined}
                className={cn(
                  "block w-16 overflow-hidden rounded-lg border-2 sm:w-20",
                  index === active
                    ? "border-primary"
                    : "border-transparent opacity-70 hover:opacity-100",
                )}
              >
                <ProductImage path={image.path} alt="" sizes="80px" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
