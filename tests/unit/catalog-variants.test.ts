import { describe, expect, it } from "vitest";
import {
  type VariantView,
  buildDimensions,
  effectivePrice,
  findVariant,
  initialSelection,
  selectValue,
  variantLabel,
} from "@/features/catalog/variants";

const variant = (
  id: string,
  options: (string | null)[],
  available: number,
  priceCents = 1000,
  salePriceCents: number | null = null,
): VariantView => ({
  id,
  sku: id,
  options,
  priceCents,
  salePriceCents,
  available,
});

// Color x Capacidad, with gaps: no "Azul 256GB", and "Negro 128GB" out of stock.
const VARIANTS = [
  variant("negro-128", ["Negro", "128GB"], 0, 1000),
  variant("negro-256", ["Negro", "256GB"], 2, 1500),
  variant("azul-128", ["Azul", "128GB"], 5, 900),
];

describe("effectivePrice", () => {
  it("prefers the sale price", () => {
    expect(effectivePrice(variant("a", [], 1, 1000, 800))).toBe(800);
    expect(effectivePrice(variant("b", [], 1, 1000))).toBe(1000);
  });
});

describe("initialSelection", () => {
  it("opens on the cheapest in-stock variant", () => {
    expect(initialSelection(VARIANTS, 2)).toEqual(["Azul", "128GB"]);
  });

  it("falls back to the first variant when nothing is in stock", () => {
    const soldOut = VARIANTS.map((v) => ({ ...v, available: 0 }));
    expect(initialSelection(soldOut, 2)).toEqual(["Negro", "128GB"]);
  });

  it("handles products without options", () => {
    expect(initialSelection([variant("unica", [], 3)], 0)).toEqual([]);
    expect(findVariant([variant("unica", [], 3)], [])?.id).toBe("unica");
  });
});

describe("findVariant", () => {
  it("matches the exact combination", () => {
    expect(findVariant(VARIANTS, ["Negro", "256GB"])?.id).toBe("negro-256");
    expect(findVariant(VARIANTS, ["Azul", "256GB"])).toBeUndefined();
  });
});

describe("buildDimensions", () => {
  it("keeps every value with stock clickable and flags the current combination", () => {
    const dims = buildDimensions(["Color", "Capacidad"], VARIANTS, [
      "Azul",
      "128GB",
    ]);
    expect(dims.map((d) => d.name)).toEqual(["Color", "Capacidad"]);
    // Negro 128GB is sold out, but Negro 256GB is reachable: still clickable.
    expect(dims[0]?.values).toEqual([
      { value: "Negro", selectable: true, inStockWithSelection: false },
      { value: "Azul", selectable: true, inStockWithSelection: true },
    ]);
    // Azul 256GB does not exist, but 256GB exists in stock for Negro.
    expect(dims[1]?.values).toEqual([
      { value: "128GB", selectable: true, inStockWithSelection: true },
      { value: "256GB", selectable: true, inStockWithSelection: false },
    ]);
  });

  it("disables a value no in-stock variant has", () => {
    const dims = buildDimensions(
      ["Color"],
      [variant("rojo", ["Rojo"], 0), variant("verde", ["Verde"], 1)],
      ["Verde"],
    );
    expect(dims[0]?.values.map((v) => [v.value, v.selectable])).toEqual([
      ["Rojo", false],
      ["Verde", true],
    ]);
  });
});

describe("selectValue", () => {
  it("keeps other dimensions when that combination is in stock", () => {
    const withAzul256 = [
      ...VARIANTS,
      variant("azul-256", ["Azul", "256GB"], 1, 1400),
    ];
    expect(selectValue(withAzul256, ["Azul", "128GB"], 1, "256GB")).toEqual([
      "Azul",
      "256GB",
    ]);
  });

  it("does not stay on a sold-out combination when an in-stock one has the value", () => {
    // Negro 128GB is sold out: picking 128GB moves to Azul 128GB.
    expect(selectValue(VARIANTS, ["Negro", "256GB"], 1, "128GB")).toEqual([
      "Azul",
      "128GB",
    ]);
  });

  it("jumps to the closest in-stock combination when it does not exist", () => {
    // Azul + 256GB does not exist: picking 256GB moves color to Negro.
    expect(selectValue(VARIANTS, ["Azul", "128GB"], 1, "256GB")).toEqual([
      "Negro",
      "256GB",
    ]);
    // Negro 128GB exists but is sold out: land on the in-stock Negro 256GB.
    expect(selectValue(VARIANTS, ["Azul", "128GB"], 0, "Negro")).toEqual([
      "Negro",
      "256GB",
    ]);
  });
});

describe("variantLabel", () => {
  it("joins option names and values", () => {
    expect(variantLabel(["Color", "Capacidad"], VARIANTS[1]!)).toBe(
      "Color: Negro · Capacidad: 256GB",
    );
    expect(variantLabel([], variant("unica", [], 1))).toBeNull();
  });
});
