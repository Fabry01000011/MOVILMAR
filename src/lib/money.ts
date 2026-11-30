/**
 * Money is stored and computed as integer cents (ARS) end to end.
 * Floating point is only used at the very edge, for display or for parsing
 * admin input, never for arithmetic on stored amounts.
 */

const arsFormatter = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function formatArs(cents: number): string {
  assertSafeCents(cents);
  return arsFormatter.format(cents / 100);
}

/**
 * Parses an admin-entered amount like "12.500", "12500,50" or "12500.5"
 * into integer cents. Accepts Argentine formatting (dot thousands, comma
 * decimals). Returns null when the input is not a valid non-negative amount.
 */
export function parseArsToCents(input: string): number | null {
  const trimmed = input.trim().replace(/\s|\$/g, "");
  if (trimmed === "") return null;

  let normalized: string;
  if (trimmed.includes(",")) {
    // Comma is the decimal separator; dots are thousands separators.
    normalized = trimmed.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(trimmed)) {
    // "12.500" -> thousands separators only.
    normalized = trimmed.replace(/\./g, "");
  } else {
    normalized = trimmed;
  }

  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;

  const [whole, fraction = ""] = normalized.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(cents) ? cents : null;
}

function assertSafeCents(cents: number): void {
  if (!Number.isSafeInteger(cents)) {
    throw new RangeError(`Invalid cents amount: ${cents}`);
  }
}

/**
 * Integer cents -> the editable text an admin would type:
 * 1500000 -> "15.000", 1250050 -> "12.500,50". Round-trips with
 * parseArsToCents.
 */
export function centsToInput(cents: number): string {
  assertSafeCents(cents);
  const pesos = Math.trunc(cents / 100);
  const rest = cents % 100;
  const grouped = pesos.toLocaleString("es-AR", {
    useGrouping: true,
    maximumFractionDigits: 0,
  });
  return rest === 0 ? grouped : `${grouped},${String(rest).padStart(2, "0")}`;
}
