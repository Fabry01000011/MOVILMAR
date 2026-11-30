/**
 * Pure variant-selection logic for the product page. Kept free of React so
 * it can be unit-tested and reused by the cart later.
 */

export type VariantView = {
  id: string;
  sku: string;
  /** Values for option1..option3, aligned with ProductOptions.names. */
  options: (string | null)[];
  priceCents: number;
  salePriceCents: number | null;
  available: number;
};

export type OptionValue = {
  value: string;
  /** Some in-stock variant has this value: the button is clickable. */
  selectable: boolean;
  /** In stock combined with the current selection of the other dimensions. */
  inStockWithSelection: boolean;
};
export type OptionDimension = { name: string; values: OptionValue[] };
export type Selection = (string | null)[];

export const effectivePrice = (v: VariantView): number =>
  v.salePriceCents ?? v.priceCents;

export function variantLabel(
  names: string[],
  variant: VariantView,
): string | null {
  const parts = names
    .map((name, i) =>
      variant.options[i] ? `${name}: ${variant.options[i]}` : null,
    )
    .filter((p): p is string => p !== null);
  return parts.length ? parts.join(" · ") : null;
}

/** Variant matching every selected value, or undefined if the combo does not exist. */
export function findVariant(
  variants: VariantView[],
  selection: Selection,
): VariantView | undefined {
  return variants.find((v) =>
    selection.every((value, i) => v.options[i] === value),
  );
}

/**
 * First in-stock variant (cheapest among them), so the page opens on
 * something purchasable. Falls back to the first variant.
 */
export function initialSelection(
  variants: VariantView[],
  dimensions: number,
): Selection {
  const inStock = variants
    .filter((v) => v.available > 0)
    .sort((a, b) => effectivePrice(a) - effectivePrice(b));
  const chosen = inStock[0] ?? variants[0];
  if (!chosen) return [];
  return Array.from(
    { length: dimensions },
    (_, i) => chosen.options[i] ?? null,
  );
}

/**
 * Values per dimension, in first-seen order. A value is clickable whenever
 * any in-stock variant has it, so the buyer can always reach every
 * purchasable variant; `inStockWithSelection` only drives styling.
 */
export function buildDimensions(
  names: string[],
  variants: VariantView[],
  selection: Selection,
): OptionDimension[] {
  return names.map((name, dim) => {
    const values: string[] = [];
    for (const v of variants) {
      const value = v.options[dim];
      if (value && !values.includes(value)) values.push(value);
    }
    return {
      name,
      values: values.map((value) => {
        const inStock = variants.filter(
          (v) => v.available > 0 && v.options[dim] === value,
        );
        return {
          value,
          selectable: inStock.length > 0,
          inStockWithSelection: inStock.some((v) =>
            selection.every(
              (sel, other) =>
                other === dim || sel === null || v.options[other] === sel,
            ),
          ),
        };
      }),
    };
  });
}

/**
 * Applies a click on one dimension. Keeps the other dimensions when that
 * combination is in stock; otherwise keeps the clicked value and moves the
 * other dimensions to the closest variant, preferring in-stock ones.
 */
export function selectValue(
  variants: VariantView[],
  selection: Selection,
  dim: number,
  value: string,
): Selection {
  const next = selection.map((v, i) => (i === dim ? value : v));
  const exact = findVariant(variants, next);
  if (exact && exact.available > 0) return next;

  const candidates = variants
    .filter((v) => v.options[dim] === value)
    .sort((a, b) => {
      const score = (v: VariantView) =>
        selection.filter((sel, i) => i !== dim && v.options[i] === sel).length;
      return (
        Number(b.available > 0) - Number(a.available > 0) || score(b) - score(a)
      );
    });
  const best = candidates[0];
  return best ? selection.map((_, i) => best.options[i] ?? null) : next;
}
