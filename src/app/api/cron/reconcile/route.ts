import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import {
  syncOrderPayments,
  syncPaymentById,
} from "@/features/payments/mercadopago-sync";
import { processEmailOutbox } from "@/features/notifications/send";
import { getServerEnv } from "@/lib/env.server";
import { isMercadoPagoConfigured } from "@/lib/mercadopago";
import { createSupabaseSecretClient } from "@/lib/supabase/admin";

/**
 * Safety net, run on a schedule with "Authorization: Bearer <CRON_SECRET>":
 *   1. expire unpaid orders whose reservation ran out (frees stock);
 *   2. retry Mercado Pago events that failed;
 *   3. ask Mercado Pago about recent pending orders (missed notifications).
 * Every step is idempotent, so overlapping runs are harmless.
 */
export const maxDuration = 60;

function authorized(request: NextRequest, secret: string | undefined): boolean {
  if (!secret) return false;
  const header = request.headers.get("authorization") ?? "";
  const expected = Buffer.from(`Bearer ${secret}`);
  const received = Buffer.from(header);
  return (
    received.length === expected.length && timingSafeEqual(received, expected)
  );
}

export async function GET(request: NextRequest) {
  const env = getServerEnv();
  if (!authorized(request, env.CRON_SECRET))
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const supabase = createSupabaseSecretClient();
  const report = {
    expired: 0,
    eventsRetried: 0,
    ordersChecked: 0,
    emailsSent: 0,
    errors: [] as string[],
  };

  const { data: expired, error: expireError } = await supabase.rpc(
    "expire_stale_reservations",
  );
  if (expireError) report.errors.push(`expire: ${expireError.message}`);
  else report.expired = expired;

  if (isMercadoPagoConfigured()) {
    const { data: events } = await supabase
      .from("payment_events")
      .select("id, resource_id, attempts")
      .is("processed_at", null)
      .lt("attempts", 10)
      .order("received_at")
      .limit(20);
    for (const e of events ?? []) {
      try {
        await syncPaymentById(e.resource_id);
        await supabase
          .from("payment_events")
          .update({
            processed_at: new Date().toISOString(),
            last_error: null,
            attempts: e.attempts + 1,
          })
          .eq("id", e.id);
        report.eventsRetried++;
      } catch (error) {
        await supabase
          .from("payment_events")
          .update({
            attempts: e.attempts + 1,
            last_error: (error as Error).message.slice(0, 500),
          })
          .eq("id", e.id);
        report.errors.push(`event ${e.id}`);
      }
    }

    const since = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
    const { data: orders } = await supabase
      .from("orders")
      .select("id")
      .eq("payment_method", "mercadopago")
      .in("payment_status", ["pending", "rejected", "cancelled"])
      .in("order_status", ["pending", "expired"])
      .gte("created_at", since)
      .limit(50);
    for (const o of orders ?? []) {
      try {
        await syncOrderPayments(o.id);
        report.ordersChecked++;
      } catch {
        report.errors.push(`order ${o.id}`);
      }
    }
  }

  try {
    report.emailsSent = (await processEmailOutbox(50)).sent;
  } catch (error) {
    report.errors.push(`emails: ${(error as Error).message}`);
  }

  if (report.errors.length > 0)
    console.error("reconcile finished with errors", report);
  return NextResponse.json(report);
}
