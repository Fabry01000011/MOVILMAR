import type { StoreSettings } from "@/features/settings/queries";
import type { ProductDetail } from "./queries";

/*
 * Search-engine helpers. Pure functions so they can be tested; pages render
 * the results. Nothing here states a price in meta text: prices change and
 * pages are cached, while the JSON-LD below is rendered with the page.
 */

export type Crumb = { name: string; path: string };

/** Catálogo › Parent › Category (the product itself is not a link). */
export function productTrail(
  product: Pick<ProductDetail, "category">,
): Crumb[] {
  const trail: Crumb[] = [{ name: "Catálogo", path: "/catalogo" }];
  const c = product.category;
  if (c?.parent)
    trail.push({ name: c.parent.name, path: `/categoria/${c.parent.slug}` });
  if (c) trail.push({ name: c.name, path: `/categoria/${c.slug}` });
  return trail;
}

/**
 * Meta description, ~155 chars. Uses the product description when there is
 * one; imported products often have none, so a factual sentence is built
 * from name, brand, category and availability instead of a shared boilerplate.
 */
export function productMetaDescription(
  product: Pick<
    ProductDetail,
    "name" | "description" | "brand" | "category" | "variants"
  >,
): string {
  const description = product.description?.replace(/\s+/g, " ").trim();
  if (description) return truncate(description, 155);

  const available = product.variants.some((v) => v.available > 0);
  const parts = [
    product.brand ? `${product.name} (${product.brand})` : product.name,
    product.category ? `en ${product.category.name}` : null,
  ].filter(Boolean);
  const tail = available
    ? "Comprá online en Movilmar y retiralo en nuestro local de CABA."
    : "Consultá disponibilidad en Movilmar, CABA.";
  return truncate(`${parts.join(" ")}. ${tail}`, 155);
}

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,.;:]+$/, "")}…`;
}

const SCHEMA = "https://schema.org";
const USED = /\b(usad[oa]s?|reacondicionad[oa]s?)\b/i;

export function productJsonLd(
  product: ProductDetail,
  siteUrl: string,
  imageUrl: (path: string) => string,
  effectivePriceCents: (v: ProductDetail["variants"][number]) => number,
) {
  const url = `${siteUrl}/producto/${product.slug}`;
  const images = product.images.map((i) => imageUrl(i.path));
  return {
    "@context": SCHEMA,
    "@type": "Product",
    name: product.name,
    url,
    description: product.description ?? undefined,
    brand: product.brand
      ? { "@type": "Brand", name: product.brand }
      : undefined,
    // Omitted rather than empty: imported products have no photos yet.
    image: images.length > 0 ? images : undefined,
    sku: product.variants.length === 1 ? product.variants[0]?.sku : undefined,
    offers: product.variants.map((v) => ({
      "@type": "Offer",
      sku: v.sku,
      url,
      priceCurrency: "ARS",
      price: (effectivePriceCents(v) / 100).toFixed(2),
      itemCondition: USED.test(product.name)
        ? `${SCHEMA}/UsedCondition`
        : `${SCHEMA}/NewCondition`,
      availability:
        v.available > 0 ? `${SCHEMA}/InStock` : `${SCHEMA}/OutOfStock`,
    })),
  };
}

export function breadcrumbJsonLd(
  trail: Crumb[],
  current: Crumb,
  siteUrl: string,
) {
  return {
    "@context": SCHEMA,
    "@type": "BreadcrumbList",
    itemListElement: [...trail, current].map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.name,
      item: `${siteUrl}${c.path}`,
    })),
  };
}

/** The physical store, for local results ("Movilmar cerca de mí"). */
export function storeJsonLd(settings: StoreSettings, siteUrl: string) {
  const sameAs = [settings.instagramUrl, settings.facebookUrl].filter(
    (u): u is string => Boolean(u),
  );
  return {
    "@context": SCHEMA,
    "@type": "Store",
    name: settings.storeName,
    url: siteUrl,
    logo: `${siteUrl}/icons/icon-512.png`,
    image: `${siteUrl}/opengraph-image.png`,
    telephone: settings.whatsappNumber
      ? `+${settings.whatsappNumber}`
      : undefined,
    email: settings.contactEmail ?? undefined,
    address: {
      "@type": "PostalAddress",
      streetAddress: settings.addressLine,
      postalCode: settings.postalCode,
      addressLocality: settings.city,
      addressRegion: "Ciudad Autónoma de Buenos Aires",
      addressCountry: "AR",
    },
    sameAs: sameAs.length > 0 ? sameAs : undefined,
  };
}

/** Serialized for a <script type="application/ld+json">: "<" cannot close the tag. */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
