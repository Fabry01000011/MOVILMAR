import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { resolveSiteUrl } from "@/lib/env";
import { ProductGallery } from "@/features/catalog/components/product-gallery";
import { VariantPicker } from "@/features/catalog/components/variant-picker";
import { productImageUrl } from "@/features/catalog/images";
import {
  type ProductDetail,
  getProductBySlug,
} from "@/features/catalog/queries";
import { effectivePrice } from "@/features/catalog/variants";

export async function generateMetadata({
  params,
}: PageProps<"/producto/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) return { title: "Producto no encontrado" };

  const description =
    product.description?.slice(0, 155) ??
    `${product.name} en Movilmar. Retiro en el local en CABA.`;
  const cover = product.images[0];
  return {
    title: product.name,
    description,
    alternates: { canonical: `/producto/${product.slug}` },
    openGraph: {
      title: product.name,
      description,
      type: "website",
      images: cover
        ? [{ url: productImageUrl(cover.path), alt: cover.alt ?? product.name }]
        : undefined,
    },
  };
}

/** schema.org Product data so search engines can show price and stock. */
function ProductJsonLd({ product }: { product: ProductDetail }) {
  const url = `${resolveSiteUrl()}/producto/${product.slug}`;
  const data = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description ?? undefined,
    brand: product.brand
      ? { "@type": "Brand", name: product.brand }
      : undefined,
    image: product.images.map((i) => productImageUrl(i.path)),
    offers: product.variants.map((v) => ({
      "@type": "Offer",
      sku: v.sku,
      url,
      priceCurrency: "ARS",
      price: (effectivePrice(v) / 100).toFixed(2),
      availability:
        v.available > 0
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
    })),
  };
  return (
    <script
      type="application/ld+json"
      // JSON.stringify output with "<" escaped cannot break out of the script tag.
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(data).replace(/</g, "\\u003c"),
      }}
    />
  );
}

async function ProductContent({ params }: PageProps<"/producto/[slug]">) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) notFound();

  return (
    <>
      <ProductJsonLd product={product} />
      <nav
        aria-label="Ruta de navegación"
        className="text-muted-foreground flex flex-wrap items-center gap-1 text-sm"
      >
        <Link
          href="/catalogo"
          className="hover:text-foreground inline-flex min-h-11 items-center"
        >
          Catálogo
        </Link>
        {product.category ? (
          <>
            <ChevronRight className="size-4" aria-hidden="true" />
            <Link
              href={`/categoria/${product.category.slug}`}
              className="hover:text-foreground inline-flex min-h-11 items-center"
            >
              {product.category.name}
            </Link>
          </>
        ) : null}
      </nav>

      <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
        <ProductGallery
          images={product.images.map((i) => ({ path: i.path, alt: i.alt }))}
          productName={product.name}
        />

        <div className="grid content-start gap-6">
          <div className="grid gap-2">
            {product.brand ? (
              <p className="text-muted-foreground text-sm font-medium tracking-wide uppercase">
                {product.brand}
              </p>
            ) : null}
            <h1 className="text-3xl font-extrabold sm:text-4xl">
              {product.name}
            </h1>
          </div>

          <VariantPicker
            optionNames={product.optionNames}
            variants={product.variants}
          />

          {product.description ? (
            <section
              aria-labelledby="description-heading"
              className="grid gap-2 border-t pt-6"
            >
              <h2 id="description-heading" className="text-lg font-bold">
                Descripción
              </h2>
              <p className="text-muted-foreground whitespace-pre-line">
                {product.description}
              </p>
            </section>
          ) : null}
        </div>
      </div>
    </>
  );
}

function ProductSkeleton() {
  return (
    <div className="grid gap-8 lg:grid-cols-2" aria-hidden="true">
      <div className="bg-muted aspect-square animate-pulse rounded-2xl" />
      <div className="grid content-start gap-4">
        <div className="bg-muted h-9 w-3/4 animate-pulse rounded" />
        <div className="bg-muted h-8 w-1/3 animate-pulse rounded" />
        <div className="bg-muted h-24 animate-pulse rounded" />
      </div>
    </div>
  );
}

export default function ProductPage(props: PageProps<"/producto/[slug]">) {
  return (
    <article className="mx-auto grid max-w-6xl gap-6 px-4 py-8">
      <Suspense fallback={<ProductSkeleton />}>
        <ProductContent {...props} />
      </Suspense>
    </article>
  );
}
