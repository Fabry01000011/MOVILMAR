import "server-only";
import {
  amountToCents,
  getPayment,
  type MercadoPagoPayment,
  paymentAuditPayload,
  searchPaymentsByOrder,
} from "@/lib/mercadopago";
import { createSupabaseSecretClient } from "@/lib/supabase/admin";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Applies a payment AS FETCHED FROM the Mercado Pago API (never a webhook
 * body or a return URL) through payments_apply_mercadopago, which is
 * idempotent and moves stock/status in one transaction.
 */
export async function applyVerifiedPayment(payment: MercadoPagoPayment) {
  const orderId = payment.external_reference ?? "";
  if (!UUID_RE.test(orderId))
    return { applied: false as const, reason: "not a Movilmar order" };
  if (payment.currency_id && payment.currency_id !== "ARS") {
    return {
      applied: false as const,
      reason: `unexpected currency ${payment.currency_id}`,
    };
  }

  const supabase = createSupabaseSecretClient();
  const { data, error } = await supabase.rpc("payments_apply_mercadopago", {
    p_order_id: orderId,
    p_external_id: payment.id,
    p_status: payment.status,
    p_status_detail: payment.status_detail ?? "",
    p_amount_cents: amountToCents(payment.transaction_amount),
    p_payload: paymentAuditPayload(payment),
  });
  if (error) {
    // Payments for orders that do not exist (e.g. another integration on the
    // same account) are not retried forever.
    if (error.code === "P0002" || error.code === "22023")
      return { applied: false as const, reason: error.message };
    throw new Error(`payments_apply_mercadopago: ${error.message}`);
  }
  return { applied: true as const, result: data };
}

export async function syncPaymentById(paymentId: string) {
  return applyVerifiedPayment(await getPayment(paymentId));
}

/** Asks Mercado Pago about an order (missed webhooks, buyer returning). */
export async function syncOrderPayments(orderId: string) {
  const payments = await searchPaymentsByOrder(orderId);
  for (const p of payments.reverse()) await applyVerifiedPayment(p); // oldest first
  return payments.length;
}
