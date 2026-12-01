"use server";

import { refresh, updateTag } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { getSessionUser, isCurrentUserAdmin } from "@/features/auth/session";
import { buildCartView } from "@/features/cart/queries";
import { readCartLines, clearCart } from "@/features/cart/store";
import { fieldErrors } from "@/features/catalog/admin/product-schema";
import { CATALOG_TAGS } from "@/features/catalog/queries";
import {
  processEmailOutbox,
  sendOrderReceivedEmail,
} from "@/features/notifications/send";
import { getStoreSettings } from "@/features/settings/queries";
import { resolveSiteUrl } from "@/lib/env";
import { withinRateLimits, type RateLimit } from "@/lib/rate-limit";
import {
  createPreference,
  isMercadoPagoConfigured,
  MercadoPagoError,
} from "@/lib/mercadopago";
import { createSupabaseSecretClient } from "@/lib/supabase/admin";
import { ADMIN_CANNOT_BUY } from "./components/admin-checkout-notice";
import { checkoutOptions } from "./options";
import { PRICES_CHANGED, pricesChanged } from "./price-guard";
import { newOrderToken, rememberOrder } from "./order-access";
import { loadOrderForViewer } from "./order-view";
import { checkoutInputSchema, shippingAddress } from "./schema";

/**
 * Orders per client IP. Generous for real shoppers (mobile carriers share
 * IPs), tight enough that nobody can keep the catalog reserved with fake
 * orders. Checked only when the order is otherwise valid.
 */
const CHECKOUT_LIMITS: readonly RateLimit[] = [
  { bucket: "checkout-10m", max: 10, windowSeconds: 600 },
  { bucket: "checkout-day", max: 30, windowSeconds: 86_400 },
];

export type CheckoutResult = {
  ok: false;
  message: string;
  fieldErrors?: Record<string, string>;
};

/**
 * Creates the order. The browser sends contact, delivery and payment choices
 * only; items come from the server-side cart and prices/stock are computed
 * and reserved by checkout_create_order in a single transaction.
 */
export async function placeOrder(
  input: unknown,
  expectedTotalCents: unknown,
): Promise<CheckoutResult> {
  const parsed = checkoutInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Revisá los datos marcados.",
      fieldErrors: fieldErrors(parsed.error),
    };
  }
  const c = parsed.data;

  // Staff accounts manage the store; the database refuses their orders too.
  if (await isCurrentUserAdmin())
    return { ok: false, message: ADMIN_CANNOT_BUY };

  const options = checkoutOptions(await getStoreSettings());
  if (!options.delivery.includes(c.delivery)) {
    return {
      ok: false,
      message: "Esa forma de entrega no está disponible.",
      fieldErrors: { delivery: "No disponible" },
    };
  }
  if (!options.payment.includes(c.payment)) {
    return {
      ok: false,
      message: "Ese medio de pago no está disponible.",
      fieldErrors: { payment: "No disponible" },
    };
  }

  const lines = await readCartLines();
  if (lines.length === 0)
    return { ok: false, message: "Tu carrito está vacío." };

  // The buyer must confirm the total they were shown (see price-guard.ts).
  const current = await buildCartView(lines);
  if (!current.canCheckout) redirect("/carrito");
  if (pricesChanged(expectedTotalCents, current)) {
    refresh(); // re-render the summary with the current prices
    return { ok: false, message: PRICES_CHANGED };
  }

  if (!(await withinRateLimits(await headers(), CHECKOUT_LIMITS))) {
    return {
      ok: false,
      message:
        "Hiciste muchos pedidos seguidos. Esperá unos minutos o escribinos por WhatsApp.",
    };
  }

  const user = await getSessionUser();
  const { token, hash } = newOrderToken();
  const supabase = createSupabaseSecretClient();
  const { data, error } = await supabase.rpc("checkout_create_order", {
    // Guests have no user id. The SQL function accepts NULL, but the generated
    // types cannot express nullable arguments, hence the assertion.
    p_user_id: (user?.id ?? null) as string,
    p_access_token_hash: hash,
    p_customer: {
      first_name: c.firstName,
      last_name: c.lastName,
      email: c.email,
      phone: c.phone,
    },
    p_items: lines.map((l) => ({
      variant_id: l.variantId,
      quantity: l.quantity,
    })),
    p_payment_method: c.payment,
    p_delivery_method: c.delivery,
    p_shipping_address: shippingAddress(c) ?? undefined,
    p_customer_notes: c.notes || undefined,
  });

  if (error || !data?.[0]) {
    const m = error?.message ?? "";
    if (
      m.includes("insufficient stock") ||
      m.includes("is not available") ||
      m.includes("do not exist")
    ) {
      return {
        ok: false,
        // The cart page marks which product ran out; internal SKUs mean
        // nothing to the buyer.
        message:
          "Mientras completabas los datos se agotó alguno de los productos. Revisá el carrito y volvé a intentar.",
      };
    }
    if (m.includes("admin accounts cannot place orders")) {
      return { ok: false, message: ADMIN_CANNOT_BUY };
    }
    console.error("checkout_create_order failed", {
      code: error?.code,
      message: m,
    });
    return {
      ok: false,
      message:
        "No pudimos crear el pedido. No se hizo ningún cargo; intentá de nuevo.",
    };
  }

  const order = data[0];
  await rememberOrder(order.order_id, token);
  await clearCart();
  updateTag(CATALOG_TAGS.all); // availability changed
  // Emails go out after the response: the buyer never waits for them.
  after(async () => {
    await sendOrderReceivedEmail(order.order_id, token);
    await processEmailOutbox().catch((e) =>
      console.error("outbox after checkout", (e as Error).message),
    );
  });

  if (c.payment === "mercadopago") {
    const url = await mercadoPagoCheckoutUrl(order.order_id);
    if (url) redirect(url);
    redirect(`/pedido/${order.order_id}?t=${token}&mp=error`);
  }
  redirect(`/pedido/${order.order_id}?t=${token}`);
}

/** Preference URL for an order, or null if Mercado Pago could not be reached. */
async function mercadoPagoCheckoutUrl(orderId: string): Promise<string | null> {
  const supabase = createSupabaseSecretClient();
  const { data: order } = await supabase
    .from("orders")
    .select(
      `id, order_number, customer_first_name, customer_last_name, customer_email, reservation_expires_at,
       items:order_items ( sku_snapshot, product_name_snapshot, variant_label_snapshot, quantity, unit_price_ars_cents )`,
    )
    .eq("id", orderId)
    .single();
  if (!order) return null;

  try {
    const preference = await createPreference({
      orderId: order.id,
      orderNumber: order.order_number,
      items: order.items.map((i) => ({
        sku: i.sku_snapshot,
        title: i.variant_label_snapshot
          ? `${i.product_name_snapshot} (${i.variant_label_snapshot})`
          : i.product_name_snapshot,
        quantity: i.quantity,
        unitCents: Number(i.unit_price_ars_cents),
      })),
      payer: {
        firstName: order.customer_first_name,
        lastName: order.customer_last_name,
        email: order.customer_email,
      },
      expiresAt: new Date(order.reservation_expires_at),
      siteUrl: resolveSiteUrl(),
    });
    return preference.init_point;
  } catch (e) {
    console.error("mercadopago preference failed", {
      orderId,
      status: e instanceof MercadoPagoError ? e.status : undefined,
      message: (e as Error).message,
    });
    return null;
  }
}

/**
 * "Pagar con Mercado Pago" from the order page (first attempt failed, or the
 * buyer closed the tab). Only the order's owner (token or session) may do it,
 * and only while the reservation is still active.
 */
export async function payWithMercadoPago(
  input: unknown,
): Promise<{ ok: false; message: string }> {
  const parsed = z
    .object({ orderId: z.uuid(), token: z.string().max(64).nullable() })
    .safeParse(input);
  if (!parsed.success) return { ok: false, message: "Pedido inválido." };
  if (!isMercadoPagoConfigured())
    return {
      ok: false,
      message: "Mercado Pago no está disponible en este momento.",
    };

  const order = await loadOrderForViewer(
    parsed.data.orderId,
    parsed.data.token,
  );
  if (!order || order.paymentMethod !== "mercadopago")
    return { ok: false, message: "Pedido inválido." };
  if (order.paymentStatus === "approved")
    return { ok: false, message: "Este pedido ya está pagado." };
  if (
    order.status !== "pending" ||
    new Date(order.reservationExpiresAt) <= new Date()
  ) {
    return {
      ok: false,
      message: "La reserva de este pedido venció. Armá el carrito de nuevo.",
    };
  }

  const url = await mercadoPagoCheckoutUrl(order.id);
  if (!url)
    return {
      ok: false,
      message: "No pudimos abrir Mercado Pago. Probá de nuevo en unos minutos.",
    };
  redirect(url);
}
