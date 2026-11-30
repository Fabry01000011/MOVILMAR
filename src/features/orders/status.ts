/**
 * Order and payment states as the admin sees them.
 *
 * NEXT_ORDER_STATUS mirrors app_private.order_status_transition_allowed()
 * only to decide which buttons to show; the database enforces the real rule
 * and rejects anything else. tests/unit/order-status.test.ts pins the copy.
 */

export const ORDER_STATUSES = [
  "pending",
  "confirmed",
  "preparing",
  "ready_for_pickup",
  "shipped",
  "delivered",
  "cancelled",
  "expired",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "cancelled",
  "refunded",
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export type PaymentMethod = "mercadopago" | "bank_transfer" | "cash_on_pickup";
export type DeliveryMethod = "pickup" | "shipping";

type Tone = "neutral" | "info" | "warn" | "success" | "danger";

export const ORDER_STATUS_UI: Record<
  OrderStatus,
  { label: string; tone: Tone }
> = {
  pending: { label: "Pendiente", tone: "warn" },
  confirmed: { label: "Confirmado", tone: "info" },
  preparing: { label: "En preparación", tone: "info" },
  ready_for_pickup: { label: "Listo para retirar", tone: "success" },
  shipped: { label: "Enviado", tone: "success" },
  delivered: { label: "Entregado", tone: "neutral" },
  cancelled: { label: "Cancelado", tone: "danger" },
  expired: { label: "Vencido", tone: "danger" },
};

export const PAYMENT_STATUS_UI: Record<
  PaymentStatus,
  { label: string; tone: Tone }
> = {
  pending: { label: "Pago pendiente", tone: "warn" },
  approved: { label: "Pagado", tone: "success" },
  rejected: { label: "Pago rechazado", tone: "danger" },
  cancelled: { label: "Pago cancelado", tone: "danger" },
  refunded: { label: "Reembolsado", tone: "neutral" },
};

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  mercadopago: "Mercado Pago",
  bank_transfer: "Transferencia",
  cash_on_pickup: "Efectivo al retirar",
};

export const DELIVERY_METHOD_LABEL: Record<DeliveryMethod, string> = {
  pickup: "Retiro en el local",
  shipping: "Envío (Uber Envíos)",
};

export const TONE_CLASS: Record<Tone, string> = {
  neutral: "bg-muted text-muted-foreground",
  info: "bg-primary/10 text-primary",
  warn: "bg-sale/10 text-sale",
  success: "bg-success/15 text-success",
  danger: "bg-destructive/10 text-destructive",
};

export const NEXT_ORDER_STATUS: Record<OrderStatus, readonly OrderStatus[]> = {
  pending: ["confirmed", "cancelled", "expired"],
  expired: ["confirmed", "cancelled"],
  confirmed: ["preparing", "cancelled"],
  preparing: ["ready_for_pickup", "shipped", "cancelled"],
  ready_for_pickup: ["delivered", "cancelled"],
  shipped: ["delivered"],
  delivered: [],
  cancelled: [],
};

/** Verb shown on the button that moves an order into each state. */
export const ORDER_ACTION_LABEL: Partial<Record<OrderStatus, string>> = {
  confirmed: "Confirmar pedido",
  preparing: "Empezar a preparar",
  ready_for_pickup: "Listo para retirar",
  shipped: "Marcar enviado",
  delivered: "Marcar entregado",
  cancelled: "Cancelar pedido",
};

/**
 * Buttons to offer for an order. "expired" is set by the system only, and
 * the shipping/pickup step is limited to the order's delivery method.
 * Confirming requires an approved payment, except cash on pickup.
 */
export function availableOrderActions(order: {
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  deliveryMethod: DeliveryMethod;
}): OrderStatus[] {
  return NEXT_ORDER_STATUS[order.status].filter((to) => {
    if (to === "expired") return false;
    if (to === "ready_for_pickup") return order.deliveryMethod === "pickup";
    if (to === "shipped") return order.deliveryMethod === "shipping";
    if (to === "confirmed") {
      return (
        order.paymentStatus === "approved" ||
        order.paymentMethod === "cash_on_pickup"
      );
    }
    return true;
  });
}

export function canConfirmManualPayment(order: {
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
}): boolean {
  return (
    order.paymentMethod !== "mercadopago" &&
    order.paymentStatus !== "approved" &&
    order.paymentStatus !== "refunded" &&
    order.status !== "cancelled"
  );
}
