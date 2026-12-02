import { describe, expect, it } from "vitest";
import type { ProductDetail } from "@/features/catalog/queries";
import {
  breadcrumbJsonLd,
  productJsonLd,
  productMetaDescription,
  productTrail,
  serializeJsonLd,
  storeJsonLd,
} from "@/features/catalog/seo";
import type { StoreSettings } from "@/features/settings/queries";

const SITE = "https://movilmar.test";

function product(overrides: Partial<ProductDetail> = {}): ProductDetail {
  return {
    id: "p1",
    slug: "tira-led-rgb",
    name: "Tira Led RGB 5M",
    description: null,
    brand: "Aitech",
    optionNames: [],
    category: {
      slug: "electricidad-iluminacion",
      name: "Iluminación",
      parent: { slug: "electricidad", name: "Electricidad" },
    },
    variants: [
      {
        id: "v1",
        sku: "010632",
        options: [],
        priceCents: 900_000,
        salePriceCents: null,
        available: 1,
      },
    ],
    images: [],
    ...overrides,
  } as ProductDetail;
}

describe("productTrail", () => {
  it("includes the parent of a subcategory", () => {
    expect(productTrail(product())).toEqual([
      { name: "Catálogo", path: "/catalogo" },
      { name: "Electricidad", path: "/categoria/electricidad" },
      { name: "Iluminación", path: "/categoria/electricidad-iluminacion" },
    ]);
  });

  it("handles top-level and uncategorized products", () => {
    expect(
      productTrail(
        product({ category: { slug: "audio", name: "Audio", parent: null } }),
      ),
    ).toHaveLength(2);
    expect(productTrail(product({ category: null }))).toEqual([
      { name: "Catálogo", path: "/catalogo" },
    ]);
  });
});

describe("productMetaDescription", () => {
  it("builds a specific sentence when there is no description", () => {
    expect(productMetaDescription(product())).toBe(
      "Tira Led RGB 5M (Aitech) en Iluminación. Comprá online en Movilmar y retiralo en nuestro local de CABA.",
    );
  });

  it("does not promise pickup when out of stock", () => {
    const p = product({
      variants: [{ ...product().variants[0]!, available: 0 }],
    });
    expect(productMetaDescription(p)).toContain("Consultá disponibilidad");
  });

  it("prefers the description and cuts at a word boundary", () => {
    const text = "Cargador rápido de pared ".repeat(12);
    const out = productMetaDescription(product({ description: text }));
    expect(out.length).toBeLessThanOrEqual(155);
    expect(out.endsWith("…")).toBe(true);
    expect(out).not.toMatch(/\s…$/);
  });
});

describe("productJsonLd", () => {
  const ld = (p: ProductDetail) =>
    productJsonLd(
      p,
      SITE,
      (path) => `${SITE}/img/${path}`,
      (v) => v.salePriceCents ?? v.priceCents,
    );

  it("states price in pesos, ARS, stock and condition", () => {
    const data = ld(product());
    expect(data.offers[0]).toMatchObject({
      priceCurrency: "ARS",
      price: "9000.00",
      sku: "010632",
      availability: "https://schema.org/InStock",
      itemCondition: "https://schema.org/NewCondition",
    });
    expect(data.url).toBe(`${SITE}/producto/tira-led-rgb`);
  });

  it("omits images instead of sending an empty list", () => {
    expect(ld(product()).image).toBeUndefined();
    const withImage = ld(
      product({ images: [{ path: "a.webp", alt: null, variantId: null }] }),
    );
    expect(withImage.image).toEqual([`${SITE}/img/a.webp`]);
  });

  it("marks used items as used", () => {
    const data = ld(product({ name: "Aire acondicionado Noblex usado" }));
    expect(data.offers[0]?.itemCondition).toBe(
      "https://schema.org/UsedCondition",
    );
  });
});

describe("breadcrumbJsonLd", () => {
  it("numbers the trail and ends with the product", () => {
    const data = breadcrumbJsonLd(
      productTrail(product()),
      { name: "Tira Led RGB 5M", path: "/producto/tira-led-rgb" },
      SITE,
    );
    expect(data.itemListElement.map((i) => [i.position, i.item])).toEqual([
      [1, `${SITE}/catalogo`],
      [2, `${SITE}/categoria/electricidad`],
      [3, `${SITE}/categoria/electricidad-iluminacion`],
      [4, `${SITE}/producto/tira-led-rgb`],
    ]);
  });
});

describe("storeJsonLd", () => {
  it("describes the physical store with an international phone", () => {
    const settings = {
      storeName: "Movilmar",
      addressLine: "Álvar Núñez Cabeza de Vaca 162",
      postalCode: "C1163AAD",
      city: "CABA",
      whatsappNumber: "5491153223007",
      contactEmail: "contacto@movilmar.test",
      instagramUrl: null,
      facebookUrl: null,
    } as StoreSettings;
    const data = storeJsonLd(settings, SITE);
    expect(data).toMatchObject({
      "@type": "Store",
      telephone: "+5491153223007",
      address: {
        streetAddress: "Álvar Núñez Cabeza de Vaca 162",
        addressCountry: "AR",
      },
    });
    expect(data.sameAs).toBeUndefined();
  });
});

describe("serializeJsonLd", () => {
  it("cannot close the script tag", () => {
    const out = serializeJsonLd({ name: "</script><script>alert(1)</script>" });
    expect(out).not.toContain("</script>");
    expect(JSON.parse(out)).toEqual({
      name: "</script><script>alert(1)</script>",
    });
  });
});
