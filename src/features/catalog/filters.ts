import { z } from "zod";

/**
 * Catalog filters live in the URL so listings are shareable, bookmarkable
 * and indexable. Parsing never throws: invalid values fall back to defaults
 * instead of producing an error page for a hand-edited URL.
 */

export const SORT_OPTIONS = [
  { value: "destacados", label: "Destacados", db: "featured" },
  { value: "menor-precio", label: "Menor precio", db: "price_asc" },
  { value: "mayor-precio", label: "Mayor precio", db: "price_desc" },
  { value: "nuevos", label: "Más nuevos", db: "newest" },
  { value: "nombre", label: "Nombre (A-Z)", db: "name" },
] as const;

export type SortValue = (typeof SORT_OPTIONS)[number]["value"];
type DbSort = (typeof SORT_OPTIONS)[number]["db"];

export const PAGE_SIZE = 24;
const MAX_PAGE = 100;
const MAX_PESOS = 1_000_000_000;

export type CatalogFilters = {
  query: string | null;
  category: string | null;
  minPesos: number | null;
  maxPesos: number | null;
  onlyAvailable: boolean;
  sort: SortValue;
  page: number;
};

export const DEFAULT_FILTERS: CatalogFilters = {
  query: null,
  category: null,
  minPesos: null,
  maxPesos: null,
  onlyAvailable: false,
  sort: "destacados",
  page: 1,
};

type RawSearchParams = Record<string, string | string[] | undefined>;

const firstValue = (
  value: string | string[] | undefined,
): string | undefined => (Array.isArray(value) ? value[0] : value);

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v))
    .catch(null);

const optionalPesos = z.coerce
  .number()
  .int()
  .min(0)
  .max(MAX_PESOS)
  .nullable()
  .catch(null);

const sortValues = SORT_OPTIONS.map((o) => o.value) as [
  SortValue,
  ...SortValue[],
];

export function parseCatalogFilters(params: RawSearchParams): CatalogFilters {
  const rawMin = firstValue(params.min);
  const rawMax = firstValue(params.max);
  let minPesos = rawMin ? optionalPesos.parse(rawMin) : null;
  let maxPesos = rawMax ? optionalPesos.parse(rawMax) : null;
  if (minPesos !== null && maxPesos !== null && minPesos > maxPesos) {
    [minPesos, maxPesos] = [maxPesos, minPesos];
  }

  return {
    query: optionalText(80).parse(firstValue(params.q) ?? ""),
    category: z
      .string()
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
      .max(80)
      .nullable()
      .catch(null)
      .parse(firstValue(params.categoria) ?? null),
    minPesos,
    maxPesos,
    onlyAvailable: firstValue(params.disponible) === "1",
    sort: z
      .enum(sortValues)
      .catch("destacados")
      .parse(firstValue(params.orden)),
    page: z.coerce
      .number()
      .int()
      .min(1)
      .max(MAX_PAGE)
      .catch(1)
      .parse(firstValue(params.pagina) ?? 1),
  };
}

/** Builds a canonical querystring, omitting defaults. Resets page unless given. */
export function catalogQueryString(
  filters: CatalogFilters,
  overrides: Partial<CatalogFilters> = {},
): string {
  const merged: CatalogFilters = { ...filters, page: 1, ...overrides };
  const params = new URLSearchParams();
  if (merged.query) params.set("q", merged.query);
  if (merged.category) params.set("categoria", merged.category);
  if (merged.minPesos !== null) params.set("min", String(merged.minPesos));
  if (merged.maxPesos !== null) params.set("max", String(merged.maxPesos));
  if (merged.onlyAvailable) params.set("disponible", "1");
  if (merged.sort !== DEFAULT_FILTERS.sort) params.set("orden", merged.sort);
  if (merged.page > 1) params.set("pagina", String(merged.page));
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

export function toDbSort(sort: SortValue): DbSort {
  return SORT_OPTIONS.find((o) => o.value === sort)?.db ?? "featured";
}

export function hasActiveFilters(filters: CatalogFilters): boolean {
  return (
    filters.query !== null ||
    filters.minPesos !== null ||
    filters.maxPesos !== null ||
    filters.onlyAvailable
  );
}
