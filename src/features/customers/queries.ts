import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const CUSTOMERS_PAGE_SIZE = 30;

export type CustomerRow = {
  email: string;
  name: string;
  phone: string;
  hasAccount: boolean;
  ordersCount: number;
  paidOrders: number;
  spentCents: number;
  lastOrderAt: string;
  lastOrderId: string;
};

/** Customers derived from orders (guests included), newest activity first. */
export async function listCustomers(options: {
  query?: string;
  page?: number;
}): Promise<{ rows: CustomerRow[]; total: number }> {
  const supabase = await createSupabaseServerClient();
  const page = Math.max(0, options.page ?? 0);
  const { data, error } = await supabase.rpc("admin_list_customers", {
    p_query: options.query?.trim() || undefined,
    p_limit: CUSTOMERS_PAGE_SIZE,
    p_offset: page * CUSTOMERS_PAGE_SIZE,
  });
  if (error) throw new Error(`customers failed: ${error.message}`);
  return {
    total: Number(data[0]?.total_count ?? 0),
    rows: data.map((c) => ({
      email: c.email,
      name: `${c.first_name} ${c.last_name}`,
      phone: c.phone,
      hasAccount: c.has_account,
      ordersCount: Number(c.orders_count),
      paidOrders: Number(c.paid_orders),
      spentCents: Number(c.spent_cents),
      lastOrderAt: c.last_order_at,
      lastOrderId: c.last_order_id,
    })),
  };
}
