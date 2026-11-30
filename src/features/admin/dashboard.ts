import "server-only";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const count = z.coerce.number().int().nonnegative();
const sales = z.object({ orders: count, total_cents: z.coerce.number().int() });

const summarySchema = z.object({
  sales_today: sales,
  sales_7d: sales,
  orders_open: count,
  orders_to_prepare: count,
  orders_need_review: count,
  transfers_to_confirm: count,
  products_active: count,
  products_hidden: count,
  products_without_photos: count,
  low_stock_count: count,
  low_stock: z.array(
    z.object({
      variant_id: z.uuid(),
      product_id: z.uuid(),
      product_name: z.string(),
      sku: z.string(),
      variant_label: z.string(),
      available: z.coerce.number().int(),
      threshold: count,
    }),
  ),
});

export type DashboardSummary = z.infer<typeof summarySchema>;

/**
 * Panel home metrics, computed in the database with the admin's session
 * (RLS applies). Uncached on purpose: the admin expects live numbers.
 */
export async function getDashboardSummary(): Promise<DashboardSummary> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("admin_dashboard_summary");
  if (error) throw new Error(`admin_dashboard_summary: ${error.message}`);
  return summarySchema.parse(data);
}
