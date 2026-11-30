import { describe, expect, it } from "vitest";
import {
  DEFAULT_FILTERS,
  catalogQueryString,
  parseCatalogFilters,
  toDbSort,
} from "@/features/catalog/filters";

describe("parseCatalogFilters", () => {
  it("returns defaults for an empty URL", () => {
    expect(parseCatalogFilters({})).toEqual(DEFAULT_FILTERS);
  });

  it("parses every supported parameter", () => {
    expect(
      parseCatalogFilters({
        q: "  funda iphone ",
        categoria: "fundas",
        min: "1000",
        max: "50000",
        disponible: "1",
        orden: "menor-precio",
        pagina: "3",
      }),
    ).toEqual({
      query: "funda iphone",
      category: "fundas",
      minPesos: 1000,
      maxPesos: 50000,
      onlyAvailable: true,
      sort: "menor-precio",
      page: 3,
    });
  });

  it("never throws on hand-edited garbage and falls back per field", () => {
    const parsed = parseCatalogFilters({
      q: "x".repeat(500),
      categoria: "../../etc",
      min: "-5",
      max: "abc",
      disponible: "yes",
      orden: "drop table",
      pagina: "999999",
    });
    expect(parsed).toEqual(DEFAULT_FILTERS);
  });

  it("swaps an inverted price range", () => {
    const parsed = parseCatalogFilters({ min: "9000", max: "100" });
    expect([parsed.minPesos, parsed.maxPesos]).toEqual([100, 9000]);
  });

  it("uses the first value of repeated parameters", () => {
    expect(parseCatalogFilters({ q: ["uno", "dos"] }).query).toBe("uno");
  });
});

describe("catalogQueryString", () => {
  it("omits defaults so URLs stay canonical", () => {
    expect(catalogQueryString(DEFAULT_FILTERS)).toBe("");
  });

  it("resets to page 1 when filters change", () => {
    const current = { ...DEFAULT_FILTERS, page: 4 };
    expect(catalogQueryString(current, { category: "audio" })).toBe(
      "?categoria=audio",
    );
  });

  it("keeps an explicit page and round-trips through the parser", () => {
    const filters = {
      ...DEFAULT_FILTERS,
      query: "cargador 20w",
      minPesos: 0,
      onlyAvailable: true,
      sort: "mayor-precio" as const,
    };
    const qs = catalogQueryString(filters, { page: 2 });
    const params = Object.fromEntries(new URLSearchParams(qs));
    expect(parseCatalogFilters(params)).toEqual({ ...filters, page: 2 });
  });
});

describe("toDbSort", () => {
  it("maps URL values to database sort keys", () => {
    expect(toDbSort("destacados")).toBe("featured");
    expect(toDbSort("menor-precio")).toBe("price_asc");
    expect(toDbSort("nombre")).toBe("name");
  });
});
