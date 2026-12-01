import { z } from "zod";
import type { CartView } from "@/features/cart/queries";

export const PRICES_CHANGED =
  "Los precios o el contenido de tu carrito cambiaron mientras completabas los datos. Revisá el nuevo total y confirmá de nuevo.";

const expectedTotal = z.number().int().nonnegative().max(1e12);

/**
 * The total the buyer saw on the checkout page must still be the total now.
 * The order price always comes from the database; this only stops the order
 * when the buyer was shown something else (a price edit, another tab adding
 * items). A missing or malformed value is treated as a mismatch.
 */
export function pricesChanged(
  expected: unknown,
  current: Pick<CartView, "subtotalCents">,
): boolean {
  const parsed = expectedTotal.safeParse(expected);
  return !parsed.success || parsed.data !== current.subtotalCents;
}
