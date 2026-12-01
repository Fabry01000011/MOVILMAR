import "server-only";
import { getSessionUser } from "@/features/auth/session";
import type {
  DeliveryMethod,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
} from "@/features/orders/status";
import { createSupabaseSecretClient } from "@/lib/supabase/admin";
import { rememberedToken, tokenMatches } from "./order-access";

export type BuyerOrder = {
  id: string;
  number: string;
  createdAt: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  deliveryMethod: DeliveryMethod;
  totalCents: number;
  reservationExpiresAt: string;
  customerFirstName: string;
  customerEmail: string;
  shippingAddress: Record<string, string | null> | null;
  items: {
    name: string;
    variantLabel: string | null;
    quantity: number;
    unitCents: number;
    lineCents: number;
  }[];
};

/**
 * The order as its buyer may see it, or null. Allowed when the signed-in user
 * owns it, or when the token (from the link or this browser's cookie) matches.
 * Uses the secret client because guests have no session; the check above is
 * the authorization, so a wrong id or token looks exactly like "not found".
 */
export async function loadOrderForViewer(
  orderId: string,
  token: string | null,
): Promise<BuyerOrder | null> {
  if (!/^[0-9a-f-]{36}$/.test(orderId)) return null;
  const supabase = createSupabaseSecretClient();
  const { data: o } = await supabase
    .from("orders")
    .select(
      `id, order_number, created_at, user_id, access_token_hash, order_status, payment_status,
       payment_method, delivery_method, total_ars_cents, reservation_expires_at,
       customer_first_name, customer_email, shipping_address_snapshot,
       items:order_items ( product_name_snapshot, variant_label_snapshot, quantity,
         unit_price_ars_cents, line_total_ars_cents )`,
    )
    .eq("id", orderId)
    .maybeSingle();
  if (!o) return null;

  const user = await getSessionUser();
  const owner = user !== null && o.user_id === user.id;
  const allowed =
    owner ||
    tokenMatches(token, o.access_token_hash) ||
    tokenMatches(await rememberedToken(orderId), o.access_token_hash);
  if (!allowed) return null;

  const address =
    o.shipping_address_snapshot &&
    typeof o.shipping_address_snapshot === "object" &&
    !Array.isArray(o.shipping_address_snapshot)
      ? (o.shipping_address_snapshot as Record<string, string | null>)
      : null;

  return {
    id: o.id,
    number: o.order_number,
    createdAt: o.created_at,
    status: o.order_status as OrderStatus,
    paymentStatus: o.payment_status as PaymentStatus,
    paymentMethod: o.payment_method as PaymentMethod,
    deliveryMethod: o.delivery_method as DeliveryMethod,
    totalCents: Number(o.total_ars_cents),
    reservationExpiresAt: o.reservation_expires_at,
    customerFirstName: o.customer_first_name,
    customerEmail: o.customer_email,
    shippingAddress: address,
    items: o.items.map((i) => ({
      name: i.product_name_snapshot,
      variantLabel: i.variant_label_snapshot,
      quantity: i.quantity,
      unitCents: Number(i.unit_price_ars_cents),
      lineCents: Number(i.line_total_ars_cents),
    })),
  };
}
