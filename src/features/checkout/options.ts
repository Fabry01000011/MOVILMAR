import "server-only";
import { isMercadoPagoConfigured } from "@/lib/mercadopago";
import type { StoreSettings } from "@/features/settings/queries";

export type PaymentMethod = "mercadopago" | "bank_transfer" | "cash_on_pickup";
export type DeliveryMethod = "pickup" | "shipping";

export type CheckoutOptions = {
  delivery: DeliveryMethod[];
  payment: PaymentMethod[];
  /** Why a method the store wants is not offered yet (shown to admins only). */
  missing: string[];
};

/**
 * What the buyer can choose right now. A method is offered only when the
 * store enabled it AND it can really work: Mercado Pago needs credentials,
 * transfers need the bank details. The database re-checks the store toggles.
 */
export function checkoutOptions(s: StoreSettings): CheckoutOptions {
  const delivery: DeliveryMethod[] = [];
  if (s.pickupEnabled) delivery.push("pickup");
  if (s.shippingEnabled) delivery.push("shipping");

  const payment: PaymentMethod[] = [];
  const missing: string[] = [];
  if (s.mercadopagoEnabled) {
    if (isMercadoPagoConfigured()) payment.push("mercadopago");
    else missing.push("Mercado Pago: faltan las credenciales en Vercel.");
  }
  if (s.bankTransferEnabled) {
    if (s.bankTransferHolder && (s.bankTransferAlias || s.bankTransferCbu))
      payment.push("bank_transfer");
    else
      missing.push(
        "Transferencia: faltan el titular y el alias o CBU en Configuración.",
      );
  }
  if (s.cashOnPickupEnabled && s.pickupEnabled) payment.push("cash_on_pickup");

  // Cash is pickup-only: without another method, shipping could not be paid.
  const canPayShipping = payment.some((p) => p !== "cash_on_pickup");
  const offeredDelivery = canPayShipping
    ? delivery
    : delivery.filter((d) => d !== "shipping");
  if (delivery.includes("shipping") && !canPayShipping) {
    missing.push(
      "Envío: se habilita cuando haya Mercado Pago o transferencia.",
    );
  }

  return { delivery: offeredDelivery, payment, missing };
}
