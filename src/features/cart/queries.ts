import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { CartLine } from "./lines";
import { readCartLines } from "./store";

export type CartItemView = {
  variantId: string;
  productName: string;
  productSlug: string;
  variantLabel: string | null;
  imagePath: string | null;
  unitCents: number;
  listCents: number;
  quantity: number;
  available: number;
  lineCents: number;
  /** null = ok. Otherwise why this line cannot be bought as is. */
  problem: null | "unavailable" | "out_of_stock" | "not_enough";
};

export type CartView = {
  items: CartItemView[];
  /** Lines whose product no longer exists or was hidden. */
  missing: number;
  subtotalCents: number;
  unitCount: number;
  canCheckout: boolean;
};

/**
 * Cart with current prices and stock from the database (RLS: only published
 * products and variants are visible, so hidden ones drop out). This is a
 * display; checkout_create_order re-checks everything under a lock.
 */
export async function buildCartView(lines: CartLine[]): Promise<CartView> {
  if (lines.length === 0)
    return {
      items: [],
      missing: 0,
      subtotalCents: 0,
      unitCount: 0,
      canCheckout: false,
    };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("product_variants")
    .select(
      `id, option1_value, option2_value, option3_value, price_ars_cents, sale_price_ars_cents,
       stock_on_hand, stock_reserved, is_active,
       product:products!inner ( name, slug, is_active,
         images:product_images ( storage_path, position ) )`,
    )
    .in(
      "id",
      lines.map((l) => l.variantId),
    );
  if (error) throw new Error(`cart view failed: ${error.message}`);

  const byId = new Map(data.map((v) => [v.id, v]));
  const items: CartItemView[] = [];
  let missing = 0;

  for (const line of lines) {
    const v = byId.get(line.variantId);
    if (!v) {
      missing++;
      continue;
    }
    const unit = Number(v.sale_price_ars_cents ?? v.price_ars_cents);
    const available = Math.max(0, v.stock_on_hand - v.stock_reserved);
    const purchasable = v.is_active && v.product.is_active;
    const cover = [...v.product.images].sort(
      (a, b) => a.position - b.position,
    )[0];
    items.push({
      variantId: v.id,
      productName: v.product.name,
      productSlug: v.product.slug,
      variantLabel:
        [v.option1_value, v.option2_value, v.option3_value]
          .filter(Boolean)
          .join(" / ") || null,
      imagePath: cover?.storage_path ?? null,
      unitCents: unit,
      listCents: Number(v.price_ars_cents),
      quantity: line.quantity,
      available,
      lineCents: unit * line.quantity,
      problem: !purchasable
        ? "unavailable"
        : available === 0
          ? "out_of_stock"
          : line.quantity > available
            ? "not_enough"
            : null,
    });
  }

  const buyable = items.filter((i) => i.problem === null);
  return {
    items,
    missing,
    subtotalCents: buyable.reduce((sum, i) => sum + i.lineCents, 0),
    unitCount: items.reduce((sum, i) => sum + i.quantity, 0),
    canCheckout: buyable.length > 0 && buyable.length === items.length,
  };
}

export async function getCartView(): Promise<CartView> {
  return buildCartView(await readCartLines());
}

/** Units in the cart, for the header badge. Never throws. */
export async function getCartCount(): Promise<number> {
  try {
    const lines = await readCartLines();
    return lines.reduce((sum, l) => sum + l.quantity, 0);
  } catch {
    return 0;
  }
}
