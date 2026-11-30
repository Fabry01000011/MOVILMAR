"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { MAX_CART_LINES, MAX_LINE_QUANTITY } from "./lines";
import { readCartLines, setCartLine } from "./store";

export type CartActionResult =
  { ok: true; count: number } | { ok: false; message: string };

const lineInput = z.object({
  variantId: z.uuid(),
  quantity: z.number().int().min(0).max(MAX_LINE_QUANTITY),
});

const count = (lines: { quantity: number }[]) =>
  lines.reduce((s, l) => s + l.quantity, 0);

/**
 * Checks the variant is published and has enough stock for a friendly error
 * now. The binding check happens again, under a lock, at checkout.
 */
async function availableFor(variantId: string): Promise<number | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("product_variants")
    .select(
      "stock_on_hand, stock_reserved, is_active, product:products!inner ( is_active )",
    )
    .eq("id", variantId)
    .maybeSingle();
  if (!data || !data.is_active || !data.product.is_active) return null;
  return Math.max(0, data.stock_on_hand - data.stock_reserved);
}

export async function addToCart(input: unknown): Promise<CartActionResult> {
  const parsed = lineInput.safeParse(input);
  if (!parsed.success || parsed.data.quantity < 1)
    return { ok: false, message: "Cantidad inválida." };
  const { variantId, quantity } = parsed.data;

  const available = await availableFor(variantId);
  if (available === null)
    return { ok: false, message: "Este producto ya no está disponible." };

  const lines = await readCartLines();
  const current = lines.find((l) => l.variantId === variantId)?.quantity ?? 0;
  if (current === 0 && lines.length >= MAX_CART_LINES) {
    return {
      ok: false,
      message: `El carrito admite hasta ${MAX_CART_LINES} productos distintos.`,
    };
  }
  const wanted = current + quantity;
  if (wanted > available) {
    return {
      ok: false,
      message:
        available === 0
          ? "No queda stock de esta variante."
          : `Solo quedan ${available} ${available === 1 ? "unidad" : "unidades"}${current > 0 ? ` y ya tenés ${current} en el carrito` : ""}.`,
    };
  }

  const next = await setCartLine(variantId, wanted);
  refresh();
  return { ok: true, count: count(next) };
}

export async function updateCartQuantity(
  input: unknown,
): Promise<CartActionResult> {
  const parsed = lineInput.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Cantidad inválida." };
  const { variantId, quantity } = parsed.data;

  if (quantity > 0) {
    const available = await availableFor(variantId);
    if (available !== null && quantity > available) {
      return {
        ok: false,
        message: `Solo quedan ${available} ${available === 1 ? "unidad" : "unidades"}.`,
      };
    }
  }
  const next = await setCartLine(variantId, quantity);
  refresh();
  return { ok: true, count: count(next) };
}
