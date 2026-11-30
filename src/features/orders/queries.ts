import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  DeliveryMethod,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
} from "./status";

/** Order list tabs. Each maps to a database filter, not an in-memory one. */
export const ORDER_VIEWS = [
  { value: "atender", label: "Para atender" },
  { value: "cobrar", label: "Por cobrar" },
  { value: "revisar", label: "Para revisar" },
  { value: "todos", label: "Todos" },
] as const;
export type OrderView = (typeof ORDER_VIEWS)[number]["value"];

export const ORDERS_PAGE_SIZE = 30;

export type OrderListRow = {
  id: string;
  number: string;
  createdAt: string;
  customerName: string;
  customerEmail: string;
  totalCents: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  deliveryMethod: DeliveryMethod;
  requiresReview: boolean;
  itemCount: number;
};

const LIST_COLUMNS = `id, order_number, created_at, customer_first_name, customer_last_name,
  customer_email, total_ars_cents, order_status, payment_status, payment_method,
  delivery_method, requires_review, items:order_items ( quantity )`;

export async function listOrders(options: {
  view: OrderView;
  query?: string;
  email?: string;
  page?: number;
}): Promise<{ rows: OrderListRow[]; hasMore: boolean }> {
  const supabase = await createSupabaseServerClient();
  const page = Math.max(0, options.page ?? 0);
  let q = supabase
    .from("orders")
    .select(LIST_COLUMNS)
    .order("created_at", { ascending: false })
    .range(page * ORDERS_PAGE_SIZE, (page + 1) * ORDERS_PAGE_SIZE);

  if (options.view === "atender") {
    q = q.in("order_status", [
      "confirmed",
      "preparing",
      "ready_for_pickup",
      "shipped",
    ]);
  } else if (options.view === "cobrar") {
    q = q
      .in("payment_method", ["bank_transfer", "cash_on_pickup"])
      .eq("payment_status", "pending")
      .in("order_status", [
        "pending",
        "confirmed",
        "preparing",
        "ready_for_pickup",
        "expired",
      ]);
  } else if (options.view === "revisar") {
    q = q.eq("requires_review", true);
  }

  if (options.email) q = q.eq("customer_email", options.email.toLowerCase());

  const text = options.query?.trim();
  if (text) {
    // Strip PostgREST filter syntax characters before building the or() filter.
    const safe = text
      .replace(/[,()*%\\]/g, " ")
      .trim()
      .slice(0, 80);
    if (safe) {
      const number = safe.toUpperCase().startsWith("MM-")
        ? safe.toUpperCase()
        : `MM-${safe}`;
      q = q.or(
        [
          `order_number.eq.${number}`,
          `customer_email.ilike.*${safe}*`,
          `customer_first_name.ilike.*${safe}*`,
          `customer_last_name.ilike.*${safe}*`,
        ].join(","),
      );
    }
  }

  const { data, error } = await q;
  if (error) throw new Error(`orders failed: ${error.message}`);

  const rows = data.slice(0, ORDERS_PAGE_SIZE).map((o) => ({
    id: o.id,
    number: o.order_number,
    createdAt: o.created_at,
    customerName: `${o.customer_first_name} ${o.customer_last_name}`,
    customerEmail: o.customer_email,
    totalCents: Number(o.total_ars_cents),
    status: o.order_status as OrderStatus,
    paymentStatus: o.payment_status as PaymentStatus,
    paymentMethod: o.payment_method as PaymentMethod,
    deliveryMethod: o.delivery_method as DeliveryMethod,
    requiresReview: o.requires_review,
    itemCount: o.items.reduce((sum, i) => sum + i.quantity, 0),
  }));
  return { rows, hasMore: data.length > ORDERS_PAGE_SIZE };
}

export type OrderDetail = OrderListRow & {
  customerFirstName: string;
  customerLastName: string;
  customerPhone: string;
  hasAccount: boolean;
  shippingAddress: Record<string, unknown> | null;
  subtotalCents: number;
  shippingCents: number;
  reservationExpiresAt: string;
  reviewReason: string | null;
  customerNotes: string | null;
  adminNotes: string | null;
  items: {
    id: string;
    name: string;
    variantLabel: string | null;
    sku: string;
    unitCents: number;
    quantity: number;
    lineCents: number;
    productId: string | null;
  }[];
  payments: {
    id: string;
    provider: string;
    status: string;
    amountCents: number;
    externalId: string | null;
    approvedAt: string | null;
    createdAt: string;
  }[];
  history: {
    id: number;
    field: "order_status" | "payment_status";
    from: string | null;
    to: string;
    actorType: string;
    note: string | null;
    createdAt: string;
  }[];
};

export async function getOrder(orderId: string): Promise<OrderDetail | null> {
  const supabase = await createSupabaseServerClient();
  const { data: o, error } = await supabase
    .from("orders")
    .select(
      `id, order_number, created_at, user_id, customer_first_name, customer_last_name,
       customer_email, customer_phone, payment_method, delivery_method,
       shipping_address_snapshot, subtotal_ars_cents, shipping_ars_cents, total_ars_cents,
       order_status, payment_status, reservation_expires_at, requires_review, review_reason,
       customer_notes, admin_notes,
       items:order_items ( id, product_id, product_name_snapshot, variant_label_snapshot,
         sku_snapshot, unit_price_ars_cents, quantity, line_total_ars_cents ),
       payments ( id, provider, status, amount_ars_cents, external_id, approved_at, created_at ),
       history:order_status_history ( id, field, from_value, to_value, actor_type, note, created_at )`,
    )
    .eq("id", orderId)
    .maybeSingle();
  if (error) throw new Error(`order failed: ${error.message}`);
  if (!o) return null;

  const address =
    o.shipping_address_snapshot &&
    typeof o.shipping_address_snapshot === "object" &&
    !Array.isArray(o.shipping_address_snapshot)
      ? (o.shipping_address_snapshot as Record<string, unknown>)
      : null;

  return {
    id: o.id,
    number: o.order_number,
    createdAt: o.created_at,
    customerName: `${o.customer_first_name} ${o.customer_last_name}`,
    customerFirstName: o.customer_first_name,
    customerLastName: o.customer_last_name,
    customerEmail: o.customer_email,
    customerPhone: o.customer_phone,
    hasAccount: o.user_id !== null,
    totalCents: Number(o.total_ars_cents),
    subtotalCents: Number(o.subtotal_ars_cents),
    shippingCents: Number(o.shipping_ars_cents),
    status: o.order_status as OrderStatus,
    paymentStatus: o.payment_status as PaymentStatus,
    paymentMethod: o.payment_method as PaymentMethod,
    deliveryMethod: o.delivery_method as DeliveryMethod,
    shippingAddress: address,
    requiresReview: o.requires_review,
    reviewReason: o.review_reason,
    reservationExpiresAt: o.reservation_expires_at,
    customerNotes: o.customer_notes,
    adminNotes: o.admin_notes,
    itemCount: o.items.reduce((sum, i) => sum + i.quantity, 0),
    items: o.items.map((i) => ({
      id: i.id,
      name: i.product_name_snapshot,
      variantLabel: i.variant_label_snapshot,
      sku: i.sku_snapshot,
      unitCents: Number(i.unit_price_ars_cents),
      quantity: i.quantity,
      lineCents: Number(i.line_total_ars_cents),
      productId: i.product_id,
    })),
    payments: [...o.payments]
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((p) => ({
        id: p.id,
        provider: p.provider,
        status: p.status,
        amountCents: Number(p.amount_ars_cents),
        externalId: p.external_id,
        approvedAt: p.approved_at,
        createdAt: p.created_at,
      })),
    history: [...o.history]
      .sort((a, b) => a.id - b.id)
      .map((h) => ({
        id: h.id,
        field: h.field as "order_status" | "payment_status",
        from: h.from_value,
        to: h.to_value,
        actorType: h.actor_type,
        note: h.note,
        createdAt: h.created_at,
      })),
  };
}
