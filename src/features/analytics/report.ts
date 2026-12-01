import "server-only";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const n = z.coerce.number();

const reportSchema = z.object({
  totals: z.object({
    revenue_cents: n,
    paid_orders: n,
    avg_ticket_cents: n,
    units: n,
    placed_orders: n,
    cancelled_orders: n,
    expired_orders: n,
    refunded_orders: n,
  }),
  by_day: z.array(z.object({ day: z.string(), revenue_cents: n, orders: n })),
  by_payment_method: z.array(
    z.object({ method: z.string(), orders: n, revenue_cents: n }),
  ),
  by_delivery_method: z.array(z.object({ method: z.string(), orders: n })),
  top_products: z.array(
    z.object({
      name: z.string(),
      product_id: z.string().nullable(),
      units: n,
      revenue_cents: n,
    }),
  ),
});
export type SalesReport = z.infer<typeof reportSchema>;

export const REPORT_RANGES = [
  { value: "7", label: "7 días", days: 7 },
  { value: "30", label: "30 días", days: 30 },
  { value: "90", label: "90 días", days: 90 },
  { value: "365", label: "12 meses", days: 365 },
] as const;
export type ReportRange = (typeof REPORT_RANGES)[number]["value"];

/** Today in Buenos Aires as YYYY-MM-DD (the server may run in another zone). */
export function todayInBuenosAires(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
  }).format(now);
}

export function rangeDates(
  range: ReportRange,
  now = new Date(),
): { from: string; to: string } {
  const days = REPORT_RANGES.find((r) => r.value === range)!.days;
  const to = todayInBuenosAires(now);
  const from = new Date(`${to}T12:00:00Z`);
  from.setUTCDate(from.getUTCDate() - (days - 1));
  return { from: from.toISOString().slice(0, 10), to };
}

/** Uncached: computed in the database with the admin's session. */
export async function getSalesReport(
  from: string,
  to: string,
): Promise<SalesReport> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("admin_sales_report", {
    p_from: from,
    p_to: to,
  });
  if (error) throw new Error(`admin_sales_report: ${error.message}`);
  return reportSchema.parse(data);
}
