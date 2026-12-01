import { describe, expect, it } from "vitest";
import {
  decodeCsv,
  detectDelimiter,
  parseCsv,
  toCsv,
} from "@/features/catalog/import/csv";
import {
  buildImportPlan,
  TEMPLATE,
} from "@/features/catalog/import/catalog-import";

describe("parseCsv", () => {
  it("handles quotes, escaped quotes, embedded newlines and CRLF", () => {
    const text = '﻿a,b,c\r\n"1,5","dijo ""hola""","línea\nnueva"\r\n\r\n';
    expect(parseCsv(text)).toEqual([
      ["a", "b", "c"],
      ["1,5", 'dijo "hola"', "línea\nnueva"],
    ]);
  });

  it("detects the semicolon Excel uses in Spanish", () => {
    expect(detectDelimiter("producto;sku;precio\nx;y;1.500,50")).toBe(";");
    expect(parseCsv("producto;precio\nFunda;1.500,50")).toEqual([
      ["producto", "precio"],
      ["Funda", "1.500,50"],
    ]);
  });

  it("round-trips through toCsv", () => {
    const rows = [
      ["a;b", 'c"d', "e\nf"],
      ["1", "", "3"],
    ];
    expect(parseCsv(toCsv(rows, ";"), ";")).toEqual(rows);
  });

  it("decodes Windows-1252 files saved by Excel", () => {
    const latin1 = new Uint8Array([
      0x6e, 0x61, 0x6d, 0x65, 0x0a, 0x46, 0x75, 0x6e, 0x64, 0xe1,
    ]); // "name\nFundá"
    expect(decodeCsv(latin1.buffer)).toBe("name\nFundá");
  });
});

describe("buildImportPlan", () => {
  it("accepts the downloadable template", () => {
    const plan = buildImportPlan(TEMPLATE);
    expect(plan.errors).toEqual([]);
    expect(plan.products).toHaveLength(2);
    const funda = plan.products[0]!;
    expect(funda).toMatchObject({
      slug: "funda-de-silicona-iphone-15",
      category: "Fundas",
      option_names: ["Color", null, null],
      is_active: true,
      is_featured: false,
    });
    expect(funda.variants.map((v) => v.sku)).toEqual([
      "FUN15-NEG",
      "FUN15-ROJ",
    ]);
    expect(funda.variants[0]).toMatchObject({
      price_ars_cents: 1_500_000,
      sale_price_ars_cents: 1_200_000,
      stock: 5,
    });
  });

  it("matches headers regardless of accents, case and separators", () => {
    const plan = buildImportPlan([
      [
        "Producto",
        "Categoría",
        "SKU",
        "Precio",
        "Precio Oferta",
        "Stock",
        "Columna rara",
      ],
      ["Cable", "Cables", "cab-1", "1.500,50", "", "", "x"],
    ]);
    expect(plan.errors).toEqual([]);
    expect(plan.warnings).toEqual([
      "La columna «Columna rara» no se usa y se ignora.",
    ]);
    expect(plan.products[0]!.variants[0]).toEqual({
      sku: "CAB-1",
      options: [null, null, null],
      price_ars_cents: 150_050,
      sale_price_ars_cents: null,
      stock: null,
    });
  });

  it("reports missing required columns", () => {
    expect(
      buildImportPlan([
        ["producto", "precio"],
        ["x", "1"],
      ]).errors[0]!.message,
    ).toContain("sku");
  });

  it("reports row errors with the spreadsheet line number", () => {
    const plan = buildImportPlan([
      ["producto", "sku", "precio", "precio_oferta", "stock", "publicado"],
      ["A", "A-1", "100", "", "", ""],
      ["B", "A-1", "abc", "", "", ""],
      ["C", "C 1", "100", "200", "-1", "quizás"],
    ]);
    const lines = plan.errors.map((e) => `${e.line}: ${e.message}`);
    expect(lines).toContain("3: SKU repetido: ya está en la línea 2.");
    expect(lines).toContain("3: Precio inválido «abc».");
    expect(lines.some((l) => l.startsWith("4: SKU inválido"))).toBe(true);
    expect(lines).toContain("4: El precio de oferta debe ser menor al precio.");
    expect(lines.some((l) => l.startsWith("4: Stock inválido"))).toBe(true);
    expect(lines).toContain("4: «publicado» tiene que ser si o no.");
    expect(plan.products.map((p) => p.name)).toEqual(["A"]);
  });

  it("rejects inconsistent rows of the same product", () => {
    const plan = buildImportPlan([
      [
        "producto",
        "opcion1_nombre",
        "opcion1_valor",
        "sku",
        "precio",
        "categoria",
      ],
      ["Funda", "Color", "Negro", "F-1", "100", "Fundas"],
      ["Funda", "Talle", "M", "F-2", "100", ""],
      ["Funda", "Color", "negro", "F-3", "100", ""],
      ["Funda", "Color", "Rojo", "F-4", "100", "Cables"],
    ]);
    const lines = plan.errors.map((e) => `${e.line}: ${e.message}`);
    expect(lines).toContain(
      "3: Las opciones no coinciden con la línea 2 del mismo producto.",
    );
    expect(lines).toContain(
      "4: Otra fila del mismo producto ya tiene esas opciones.",
    );
    expect(lines).toContain(
      "5: Otra categoría que la línea 2 del mismo producto.",
    );
  });

  it("allows only one row for products without options", () => {
    const plan = buildImportPlan([
      ["producto", "sku", "precio"],
      ["Cable", "C-1", "100"],
      ["Cable", "C-2", "100"],
    ]);
    expect(plan.errors[0]!.line).toBe(3);
  });

  it("caps the file size", () => {
    const rows = [
      ["producto", "sku", "precio"],
      ...Array.from({ length: 3001 }, (_, i) => [`P${i}`, `S-${i}`, "1"]),
    ];
    expect(buildImportPlan(rows).errors[0]!.message).toContain("Máximo 3000");
  });

  it("reads an optional subcategory and requires its category", () => {
    const plan = buildImportPlan([
      ["producto", "categoria", "subcategoría", "sku", "precio", "stock"],
      ["Tira led", "Electricidad", "Iluminación", "A-1", "1000", "1"],
      ["Arena", "", "", "A-2", "1000", "1"],
      ["Huérfana", "", "Sola", "A-3", "1000", "1"],
    ]);
    expect(
      plan.products.map((p) => [p.name, p.category, p.subcategory]),
    ).toEqual([
      ["Tira led", "Electricidad", "Iluminación"],
      ["Arena", null, null],
    ]);
    expect(plan.errors).toEqual([
      {
        line: 4,
        message: "Indicá la categoría a la que pertenece la subcategoría.",
      },
    ]);
  });
});
