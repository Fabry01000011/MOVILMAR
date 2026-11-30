import Image from "next/image";
import { LogoMark } from "@/components/brand/logo";
import { cn } from "@/lib/utils";
import { productImageUrl } from "../images";

type ProductImageProps = {
  path: string | null;
  alt: string;
  sizes: string;
  priority?: boolean;
  className?: string;
};

/** Square product photo, or a branded placeholder while photos are pending. */
export function ProductImage({
  path,
  alt,
  sizes,
  priority,
  className,
}: ProductImageProps) {
  return (
    <div
      className={cn(
        "bg-muted relative aspect-square overflow-hidden",
        className,
      )}
    >
      {path ? (
        <Image
          src={productImageUrl(path)}
          alt={alt}
          fill
          sizes={sizes}
          priority={priority}
          className="object-contain p-3"
        />
      ) : (
        <div
          className="flex h-full items-center justify-center"
          role="img"
          aria-label={`${alt} (sin foto)`}
        >
          <LogoMark className="size-12 opacity-25 grayscale" />
        </div>
      )}
    </div>
  );
}
