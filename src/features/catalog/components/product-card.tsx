import Link from "next/link";
import type { ProductCard as ProductCardData } from "../queries";
import { Price } from "./price";
import { ProductImage } from "./product-image";

export function ProductCard({
  product,
  priority = false,
}: {
  product: ProductCardData;
  priority?: boolean;
}) {
  const soldOut = product.availableUnits === 0;

  return (
    <article className="group bg-card text-card-foreground relative flex flex-col overflow-hidden rounded-xl border transition-shadow hover:shadow-md">
      <div className="relative">
        <ProductImage
          path={product.coverImagePath}
          alt={product.name}
          sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
          priority={priority}
          className={soldOut ? "opacity-60" : undefined}
        />
        {soldOut ? (
          <span className="bg-foreground/85 text-background absolute top-2 left-2 rounded-md px-2 py-0.5 text-xs font-semibold">
            Sin stock
          </span>
        ) : product.hasSale ? (
          <span className="bg-sale text-sale-foreground absolute top-2 left-2 rounded-md px-2 py-0.5 text-xs font-bold">
            Oferta
          </span>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        {product.brand ? (
          <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
            {product.brand}
          </p>
        ) : null}
        <h3 className="line-clamp-2 font-sans text-sm font-semibold tracking-normal">
          {/* The stretched link makes the whole card clickable. */}
          <Link
            href={`/producto/${product.slug}`}
            className="after:absolute after:inset-0"
          >
            {product.name}
          </Link>
        </h3>
        <Price
          className="mt-auto pt-2"
          amountCents={product.priceFromCents}
          listPriceCents={product.listPriceCents}
          isFrom={product.hasPriceRange}
        />
      </div>
    </article>
  );
}

export function ProductGrid({ products }: { products: ProductCardData[] }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
      {products.map((product, index) => (
        <li key={product.id} className="flex">
          <ProductCard product={product} priority={index < 4} />
        </li>
      ))}
    </ul>
  );
}

export function ProductGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <ul
      className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4"
      aria-hidden="true"
    >
      {Array.from({ length: count }, (_, i) => (
        <li key={i} className="bg-card overflow-hidden rounded-xl border">
          <div className="bg-muted aspect-square animate-pulse" />
          <div className="space-y-2 p-3">
            <div className="bg-muted h-3 w-1/3 animate-pulse rounded" />
            <div className="bg-muted h-4 w-4/5 animate-pulse rounded" />
            <div className="bg-muted h-5 w-1/2 animate-pulse rounded" />
          </div>
        </li>
      ))}
    </ul>
  );
}
