import "server-only";
import {
  getStoreSettings,
  storeWhatsappLink,
} from "@/features/settings/queries";
import { isEmailConfigured, sendEmail } from "@/lib/email";
import { resolveSiteUrl } from "@/lib/env";
import { createSupabaseSecretClient } from "@/lib/supabase/admin";
import {
  renderEmail,
  type EmailKind,
  type EmailOrder,
  type EmailStore,
} from "./templates";

const MAX_ATTEMPTS = 5;
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

async function loadEmailOrder(orderId: string): Promise<EmailOrder | null> {
  const supabase = createSupabaseSecretClient();
  const { data: o } = await supabase
    .from("orders")
    .select(
      `order_number, customer_first_name, customer_last_name, customer_email, customer_phone,
       total_ars_cents, payment_method, delivery_method, reservation_expires_at, customer_notes,
       items:order_items ( product_name_snapshot, variant_label_snapshot, quantity, line_total_ars_cents )`,
    )
    .eq("id", orderId)
    .maybeSingle();
  if (!o) return null;
  return {
    number: o.order_number,
    firstName: o.customer_first_name,
    customerName: `${o.customer_first_name} ${o.customer_last_name}`,
    customerEmail: o.customer_email,
    customerPhone: o.customer_phone,
    totalCents: Number(o.total_ars_cents),
    paymentMethod: o.payment_method as EmailOrder["paymentMethod"],
    deliveryMethod: o.delivery_method as EmailOrder["deliveryMethod"],
    reservationExpiresAt: o.reservation_expires_at,
    customerNotes: o.customer_notes,
    items: o.items.map((i) => ({
      name: i.product_name_snapshot,
      variantLabel: i.variant_label_snapshot,
      quantity: i.quantity,
      lineCents: Number(i.line_total_ars_cents),
    })),
  };
}

async function loadEmailStore(): Promise<
  EmailStore & { contactEmail: string | null }
> {
  const s = await getStoreSettings();
  return {
    name: s.storeName,
    address: `${s.addressLine}, ${s.city}`,
    pickupHours: s.pickupHours,
    whatsappUrl: storeWhatsappLink(s),
    bankAlias: s.bankTransferAlias,
    bankCbu: s.bankTransferCbu,
    bankHolder: s.bankTransferHolder,
    bankName: s.bankTransferBank,
    logoUrl: `${resolveSiteUrl().replace(/\/$/, "")}/brand/movilmar-logo-email.png`,
    contactEmail: s.contactEmail,
  };
}

function links(orderId: string, orderUrl?: string) {
  const site = resolveSiteUrl().replace(/\/$/, "");
  return {
    order: orderUrl ?? null,
    account: `${site}/mi-cuenta`,
    admin: `${site}/admin/pedidos/${orderId}`,
  };
}

/**
 * "Pedido recibido" with the guest's private link. Sent straight from
 * checkout because the raw token only exists there (the database keeps its
 * hash). Never throws: a failed email must not fail the purchase.
 */
export async function sendOrderReceivedEmail(
  orderId: string,
  token: string,
): Promise<void> {
  if (!isEmailConfigured()) return;
  try {
    const [order, store] = await Promise.all([
      loadEmailOrder(orderId),
      loadEmailStore(),
    ]);
    if (!order) return;
    const orderUrl = `${resolveSiteUrl().replace(/\/$/, "")}/pedido/${orderId}?t=${token}`;
    const email = renderEmail(
      "order_received",
      order,
      store,
      links(orderId, orderUrl),
    );
    await sendEmail({
      to: order.customerEmail,
      ...email,
      replyTo: store.contactEmail,
      idempotencyKey: `order-received-${orderId}`,
    });
  } catch (error) {
    console.error("order received email failed", {
      orderId,
      message: (error as Error).message,
    });
  }
}

/**
 * Sends queued notifications (see migration email_outbox). Safe to run
 * concurrently: Resend drops repeats of the same idempotency key.
 */
export async function processEmailOutbox(
  limit = 20,
): Promise<{ sent: number; failed: number; skipped: boolean }> {
  if (!isEmailConfigured()) return { sent: 0, failed: 0, skipped: true };
  const supabase = createSupabaseSecretClient();
  // Older notifications are stale (the customer may already have the order),
  // and Resend's idempotency window is 24 h, so a retry past it could duplicate.
  const since = new Date(Date.now() - MAX_AGE_MS).toISOString();
  const { data: rows, error } = await supabase
    .from("email_outbox")
    .select("id, order_id, kind, attempts")
    .is("sent_at", null)
    .lt("attempts", MAX_ATTEMPTS)
    .gte("created_at", since)
    .order("created_at")
    .limit(limit);
  if (error) throw new Error(`outbox read failed: ${error.message}`);
  if (!rows || rows.length === 0) return { sent: 0, failed: 0, skipped: false };

  const store = await loadEmailStore();
  let sent = 0;
  let failed = 0;

  for (const row of rows) {
    try {
      const order = await loadEmailOrder(row.order_id);
      if (!order) throw new Error("order not found");
      const kind = row.kind as EmailKind;
      const to =
        kind === "store_new_order" ? store.contactEmail : order.customerEmail;
      if (!to) {
        // No store address configured: nothing to send, and nothing to retry.
        await supabase
          .from("email_outbox")
          .update({
            sent_at: new Date().toISOString(),
            last_error: "no recipient configured",
          })
          .eq("id", row.id);
        continue;
      }
      const email = renderEmail(kind, order, store, links(row.order_id));
      await sendEmail({
        to,
        ...email,
        replyTo:
          kind === "store_new_order" ? order.customerEmail : store.contactEmail,
        idempotencyKey: `outbox-${row.id}`,
      });
      await supabase
        .from("email_outbox")
        .update({ sent_at: new Date().toISOString(), last_error: null })
        .eq("id", row.id);
      sent++;
    } catch (e) {
      failed++;
      await supabase
        .from("email_outbox")
        .update({
          attempts: row.attempts + 1,
          last_error: (e as Error).message.slice(0, 500),
        })
        .eq("id", row.id);
    }
  }
  return { sent, failed, skipped: false };
}
