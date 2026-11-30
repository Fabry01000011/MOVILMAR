/**
 * A cart is just (variant, quantity) pairs. Prices, names and stock are
 * always read from the database; nothing else is stored client-side.
 */
export type CartLine = { variantId: string; quantity: number };

export const MAX_CART_LINES = 50; // same bound as checkout_create_order
export const MAX_LINE_QUANTITY = 99;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Cookie value "uuid:qty,uuid:qty". Invalid parts are dropped, never trusted. */
export function decodeCartCookie(value: string | undefined): CartLine[] {
  if (!value) return [];
  const lines = new Map<string, number>();
  for (const part of value.split(",").slice(0, MAX_CART_LINES)) {
    const [id, qty] = part.split(":");
    const quantity = Number(qty);
    if (id && UUID_RE.test(id) && Number.isInteger(quantity) && quantity >= 1) {
      lines.set(
        id,
        Math.min(MAX_LINE_QUANTITY, (lines.get(id) ?? 0) + quantity),
      );
    }
  }
  return [...lines].map(([variantId, quantity]) => ({ variantId, quantity }));
}

export function encodeCartCookie(lines: CartLine[]): string {
  return lines
    .slice(0, MAX_CART_LINES)
    .map((l) => `${l.variantId}:${l.quantity}`)
    .join(",");
}

/** Adds quantities line by line (guest cart merged into an account cart). */
export function mergeLines(base: CartLine[], extra: CartLine[]): CartLine[] {
  const merged = new Map(base.map((l) => [l.variantId, l.quantity]));
  for (const l of extra) {
    merged.set(
      l.variantId,
      Math.min(MAX_LINE_QUANTITY, (merged.get(l.variantId) ?? 0) + l.quantity),
    );
  }
  return [...merged]
    .slice(0, MAX_CART_LINES)
    .map(([variantId, quantity]) => ({ variantId, quantity }));
}

export function setLine(
  lines: CartLine[],
  variantId: string,
  quantity: number,
): CartLine[] {
  const rest = lines.filter((l) => l.variantId !== variantId);
  if (quantity <= 0) return rest;
  const line = { variantId, quantity: Math.min(MAX_LINE_QUANTITY, quantity) };
  const index = lines.findIndex((l) => l.variantId === variantId);
  if (index === -1) return [...rest, line].slice(0, MAX_CART_LINES);
  return [...rest.slice(0, index), line, ...rest.slice(index)];
}
