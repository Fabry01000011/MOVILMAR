import { after, NextResponse, type NextRequest } from "next/server";
import { processEmailOutbox } from "@/features/notifications/send";
import { syncPaymentById } from "@/features/payments/mercadopago-sync";
import { getServerEnv } from "@/lib/env.server";
import { verifyWebhookSignature } from "@/lib/mercadopago";
import { createSupabaseSecretClient } from "@/lib/supabase/admin";

/**
 * Mercado Pago notifications.
 *   1. Verify x-signature (fails closed while the secret is not configured).
 *   2. Log the event in payment_events (unique key drops exact duplicates).
 *   3. Fetch the payment from the Mercado Pago API and apply THAT state.
 *   4. Mark processed. On failure keep last_error and answer 500 so Mercado
 *      Pago retries; the reconcile job also retries unprocessed events.
 */
export async function POST(request: NextRequest) {
  const env = getServerEnv();
  if (!env.MERCADOPAGO_ACCESS_TOKEN || !env.MERCADOPAGO_WEBHOOK_SECRET) {
    return NextResponse.json({ error: "not configured" }, { status: 503 });
  }

  const url = request.nextUrl;
  const body = (await request.json().catch(() => null)) as {
    type?: string;
    action?: string;
    data?: { id?: string | number };
  } | null;
  const topic =
    url.searchParams.get("type") ??
    url.searchParams.get("topic") ??
    body?.type ??
    "";
  const dataId =
    url.searchParams.get("data.id") ??
    url.searchParams.get("id") ??
    (body?.data?.id != null ? String(body.data.id) : null);
  const requestId = request.headers.get("x-request-id");

  const valid = verifyWebhookSignature({
    signature: request.headers.get("x-signature"),
    requestId,
    dataId,
    secret: env.MERCADOPAGO_WEBHOOK_SECRET,
  });
  if (!valid)
    return NextResponse.json({ error: "invalid signature" }, { status: 401 });

  // Only payments move orders; other topics are acknowledged and ignored.
  if (topic !== "payment" || !dataId || !/^\d{1,20}$/.test(dataId)) {
    return NextResponse.json({ ignored: true });
  }

  const supabase = createSupabaseSecretClient();
  const dedupeKey = requestId
    ? `req:${requestId}`
    : `payment:${dataId}:${body?.action ?? "unknown"}`;
  const { data: event, error: insertError } = await supabase
    .from("payment_events")
    .upsert(
      {
        provider: "mercadopago",
        dedupe_key: dedupeKey,
        topic,
        resource_id: dataId,
        payload: { action: body?.action ?? null, type: topic, data_id: dataId },
      },
      { onConflict: "provider,dedupe_key", ignoreDuplicates: true },
    )
    .select("id")
    .maybeSingle();
  if (insertError) {
    console.error("payment_events insert failed", {
      message: insertError.message,
    });
    return NextResponse.json({ error: "storage" }, { status: 500 });
  }
  if (!event) return NextResponse.json({ duplicate: true });

  try {
    const outcome = await syncPaymentById(dataId);
    await supabase
      .from("payment_events")
      .update({
        processed_at: new Date().toISOString(),
        attempts: 1,
        last_error: outcome.applied ? null : outcome.reason,
      })
      .eq("id", event.id);
    after(() =>
      processEmailOutbox().catch((e) =>
        console.error("outbox after webhook", (e as Error).message),
      ),
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = (error as Error).message.slice(0, 500);
    console.error("mercadopago webhook processing failed", {
      paymentId: dataId,
      message,
    });
    await supabase
      .from("payment_events")
      .update({ attempts: 1, last_error: message })
      .eq("id", event.id);
    return NextResponse.json({ error: "processing" }, { status: 500 });
  }
}
