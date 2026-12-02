import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { MovementType } from "./movement-schema";
import { fetchAllRows } from "@/lib/supabase/fetch-all";

export type InventoryRow = {
  variantId: string;
  productId: string;
  productName: string;
  productActive: boolean;
  variantLabel: string;
  sku: string;
  onHand: number;
  reserved: number;
  available: number;
  threshold: number;
  variantActive: boolean;
};

/**
 * Every variant with its stock, read with the admin session (uncached).
 * A few hundred products means at most a few thousand rows: fine to load
 * at once and filter on the page.
 */
export async function listInventory(): Promise<InventoryRow[]> {
  const supabase = await createSupabaseServerClient();
  // Paged: the catalog exceeds Supabase's 1000-row response cap.
  const data = await fetchAllRows((from, to) =>
    supabase
      .from("product_variants")
      .select(
        `id, sku, option1_value, option2_value, option3_value,
         stock_on_hand, stock_reserved, low_stock_threshold, is_active,
         product:products!inner ( id, name, is_active )`,
      )
      .order("sku")
      .order("id")
      .range(from, to),
  ).catch((e: Error) => {
    throw new Error(`inventory failed: ${e.message}`);
  });

  return data
    .map((v) => ({
      variantId: v.id,
      productId: v.product.id,
      productName: v.product.name,
      productActive: v.product.is_active,
      variantLabel: [v.option1_value, v.option2_value, v.option3_value]
        .filter(Boolean)
        .join(" / "),
      sku: v.sku,
      onHand: v.stock_on_hand,
      reserved: v.stock_reserved,
      available: v.stock_on_hand - v.stock_reserved,
      threshold: v.low_stock_threshold,
      variantActive: v.is_active,
    }))
    .sort(
      (a, b) =>
        a.productName.localeCompare(b.productName, "es") ||
        a.variantLabel.localeCompare(b.variantLabel, "es"),
    );
}

export type MovementRow = {
  id: number;
  createdAt: string;
  type: MovementType;
  delta: number;
  before: number;
  after: number;
  reason: string | null;
  referenceType: string | null;
  referenceId: string | null;
  sku: string;
  productName: string;
  variantLabel: string;
  actorName: string | null;
};

export const MOVEMENTS_PAGE_SIZE = 50;

export async function listMovements(options: {
  variantId?: string;
  page?: number;
}): Promise<{ rows: MovementRow[]; hasMore: boolean }> {
  const supabase = await createSupabaseServerClient();
  const page = Math.max(0, options.page ?? 0);
  let query = supabase
    .from("inventory_movements")
    .select(
      `id, created_at, movement_type, quantity_delta, on_hand_before, on_hand_after,
       reason, reference_type, reference_id, created_by,
       variant:product_variants!inner ( sku, option1_value, option2_value, option3_value,
         product:products!inner ( name ) )`,
    )
    .order("id", { ascending: false })
    // One extra row tells whether there is a next page without counting.
    .range(page * MOVEMENTS_PAGE_SIZE, (page + 1) * MOVEMENTS_PAGE_SIZE);
  if (options.variantId) query = query.eq("variant_id", options.variantId);

  const { data, error } = await query;
  if (error) throw new Error(`movements failed: ${error.message}`);

  // created_by points at auth.users; names live in profiles (admins can read them).
  const actorIds = [
    ...new Set(
      data.map((m) => m.created_by).filter((id): id is string => Boolean(id)),
    ),
  ];
  const names = new Map<string, string>();
  if (actorIds.length > 0) {
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, first_name, last_name")
      .in("id", actorIds);
    for (const p of profiles ?? []) {
      const name = [p.first_name, p.last_name].filter(Boolean).join(" ");
      if (name) names.set(p.id, name);
    }
  }

  const rows = data.slice(0, MOVEMENTS_PAGE_SIZE).map((m) => ({
    id: m.id,
    createdAt: m.created_at,
    type: m.movement_type as MovementType,
    delta: m.quantity_delta,
    before: m.on_hand_before,
    after: m.on_hand_after,
    reason: m.reason,
    referenceType: m.reference_type,
    referenceId: m.reference_id,
    sku: m.variant.sku,
    productName: m.variant.product.name,
    variantLabel: [
      m.variant.option1_value,
      m.variant.option2_value,
      m.variant.option3_value,
    ]
      .filter(Boolean)
      .join(" / "),
    actorName: m.created_by
      ? (names.get(m.created_by) ?? "Administrador")
      : "Sistema",
  }));
  return { rows, hasMore: data.length > MOVEMENTS_PAGE_SIZE };
}
