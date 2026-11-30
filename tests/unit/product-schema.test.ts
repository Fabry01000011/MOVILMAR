import { describe, expect, it } from "vitest";
import {
  fieldErrors,
  productInputSchema,
  slugify,
  toSavePayload,
  type ProductInput,
  type VariantInput,
} from "@/features/catalog/admin/product-schema";

const variant = (over: Partial<VariantInput> = {}): VariantInput => ({
  sku: "FUN-NEG",
  options: ["Negro", "", ""],
  price: "15.000",
  salePrice: "",
  lowStockThreshold: "2",
  initialStock: "",
  isActive: true,
  ...over,
});

const product = (over: Partial<ProductInput> = {}): ProductInput => ({
  name: "Funda iPhone 15",
  slug: "funda-iphone-15",
  categoryId: "",
  brand: "",
  description: "",
  optionNames: ["Color", "", ""],
  isActive: false,
  isFeatured: false,
  variants: [variant()],
  ...over,
});

function errorsOf(input: ProductInput) {
  const r = productInputSchema.safeParse(input);
  return r.success ? {} : fieldErrors(r.error);
}

describe("slugify", () => {
  it("removes accents, symbols and repeated dashes", () => {
    expect(slugify("  Funda Silicona 100% — Ñandú  ")).toBe(
      "funda-silicona-100-nandu",
    );
  });
  it("never ends with a dash after truncating", () => {
    expect(slugify(`${"a".repeat(119)} b`)).not.toMatch(/-$/);
  });
});

describe("productInputSchema", () => {
  it("accepts a valid product and converts prices to cents", () => {
    const r = productInputSchema.parse(
      product({
        variants: [
          variant({
            price: "15.000",
            salePrice: "12.500,50",
            initialStock: "4",
          }),
        ],
      }),
    );
    const payload = toSavePayload(r);
    expect(payload.variants[0]).toMatchObject({
      price_ars_cents: 1_500_000,
      sale_price_ars_cents: 1_250_050,
      initial_stock: 4,
      option1_value: "Negro",
      option2_value: null,
      position: 0,
    });
    expect(payload.product).toMatchObject({
      option1_name: "Color",
      option2_name: null,
      category_id: null,
    });
  });

  it("requires a value for every defined option", () => {
    expect(
      errorsOf(product({ variants: [variant({ options: ["", "", ""] })] })),
    ).toHaveProperty("variants.0.options.0", "Ingresá color");
  });

  it("ignores stray option values when the option is not defined", () => {
    const r = productInputSchema.parse(
      product({
        optionNames: ["", "", ""],
        variants: [variant({ options: ["Rojo", "", ""] })],
      }),
    );
    expect(toSavePayload(r).variants[0]!.option1_value).toBeNull();
  });

  it("rejects options out of order and repeated option names", () => {
    expect(
      errorsOf(product({ optionNames: ["", "Talle", ""] })),
    ).toHaveProperty("optionNames.0");
    expect(
      errorsOf(product({ optionNames: ["Color", "color", ""] })),
    ).toHaveProperty("optionNames.1");
  });

  it("rejects duplicate SKUs and duplicate option combinations", () => {
    const e = errorsOf(
      product({ variants: [variant(), variant({ sku: "fun-neg" })] }),
    );
    expect(e).toHaveProperty("variants.1.sku", "SKU repetido");
    expect(e).toHaveProperty(
      "variants.1.options.0",
      "Ya hay otra variante con esas opciones",
    );
  });

  it("allows a single variant when the product has no options", () => {
    const ok = product({
      optionNames: ["", "", ""],
      variants: [variant({ options: ["", "", ""] })],
    });
    expect(productInputSchema.safeParse(ok).success).toBe(true);
    const two = product({
      optionNames: ["", "", ""],
      variants: [
        variant({ options: ["", "", ""] }),
        variant({ sku: "OTRO", options: ["", "", ""] }),
      ],
    });
    expect(errorsOf(two)).toHaveProperty("variants.1.sku");
  });

  it("validates prices, sale prices and stock numbers", () => {
    const e = errorsOf(
      product({
        variants: [
          variant({
            price: "abc",
            salePrice: "",
            lowStockThreshold: "-1",
            initialStock: "2.5",
          }),
        ],
      }),
    );
    expect(e).toHaveProperty("variants.0.price");
    expect(e).toHaveProperty("variants.0.lowStockThreshold");
    expect(e).toHaveProperty("variants.0.initialStock");
    expect(
      errorsOf(
        product({ variants: [variant({ price: "100", salePrice: "100" })] }),
      ),
    ).toHaveProperty("variants.0.salePrice", "Debe ser menor al precio");
  });

  it("never sends initial stock for existing variants", () => {
    const r = productInputSchema.parse(
      product({
        variants: [
          variant({
            id: "3389ef6b-a1a5-4fba-a1fe-e2e4dd8b0a5f",
            initialStock: "99",
          }),
        ],
      }),
    );
    expect(toSavePayload(r).variants[0]!.initial_stock).toBe(0);
  });

  it("rejects slugs that are not URL-safe and SKUs with spaces", () => {
    expect(errorsOf(product({ slug: "Funda iPhone" }))).toHaveProperty("slug");
    expect(
      errorsOf(product({ variants: [variant({ sku: "FUN NEG" })] })),
    ).toHaveProperty("variants.0.sku");
  });
});
