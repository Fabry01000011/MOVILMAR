"use server";

import { updateTag } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/features/auth/session";
import { CATALOG_TAGS } from "@/features/catalog/queries";
import { processEmailOutbox } from "@/features/notifications/send";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ORDER_STATUSES } from "./status";

export type OrderActionResult = { ok: true } | { ok: false; message: string };

const note = z.string().trim().max(500, "Máximo 500 caracteres");
const required = note.min(1, "Escribí una nota");

const schemas = {
  status: z.object({ orderId: z.uuid(), status: z.enum(ORDER_STATUSES), note }),
  confirmPayment: z.object({ orderId: z.uuid(), note }),
  refund: z.object({ orderId: z.uuid(), note: required }),
  resolveReview: z.object({ orderId: z.uuid(), note: required }),
  adminNotes: z.object({
    orderId: z.uuid(),
    notes: z.string().trim().max(2000, "Máximo 2000 caracteres"),
  }),
};

type PgError = { code?: string; message: string };

/** Database refusals -> what the admin should understand and do. */
function explain(error: PgError): OrderActionResult {
  const m = error.message;
  if (m.includes("has no approved payment")) {
    return {
      ok: false,
      message: "Primero tiene que estar el pago confirmado.",
    };
  }
  if (m.includes("not allowed") || m.includes("transition")) {
    return {
      ok: false,
      message:
        "Ese cambio de estado no está permitido. Recargá la página: puede que el pedido haya cambiado.",
    };
  }
  if (m.includes("cancelled order")) {
    return {
      ok: false,
      message: "El pedido está cancelado: no se puede confirmar el pago.",
    };
  }
  if (m.includes("only approved payments")) {
    return {
      ok: false,
      message: "Solo se puede registrar un reembolso de un pago aprobado.",
    };
  }
  if (m.includes("insufficient stock") || m.includes("no longer available")) {
    return {
      ok: false,
      message:
        "No hay stock suficiente para confirmar este pedido (venció la reserva y se vendió). Revisalo en Inventario.",
    };
  }
  console.error("order action failed", {
    code: error.code,
    message: error.message,
  });
  return { ok: false, message: "No se pudo completar la acción." };
}

function invalid(error: z.ZodError): OrderActionResult {
  return { ok: false, message: error.issues[0]?.message ?? "Datos inválidos." };
}

// Status changes move stock (reservations become sales, cancellations return
// units), so the storefront availability must be refreshed too.
function refreshStore() {
  updateTag(CATALOG_TAGS.all);
}

/** Status changes queue customer emails in the database; send them now. */
function flushEmails() {
  after(() =>
    processEmailOutbox().catch((e) =>
      console.error("outbox after admin action", (e as Error).message),
    ),
  );
}

export async function updateOrderStatus(
  input: unknown,
): Promise<OrderActionResult> {
  await requireAdmin();
  const parsed = schemas.status.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("admin_update_order_status", {
    p_order_id: parsed.data.orderId,
    p_status: parsed.data.status,
    p_note: parsed.data.note || undefined,
  });
  if (error) return explain(error);
  refreshStore();
  flushEmails();
  return { ok: true };
}

export async function confirmManualPayment(
  input: unknown,
): Promise<OrderActionResult> {
  await requireAdmin();
  const parsed = schemas.confirmPayment.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("admin_confirm_manual_payment", {
    p_order_id: parsed.data.orderId,
    p_note: parsed.data.note || undefined,
  });
  if (error) return explain(error);
  refreshStore();
  flushEmails();
  return { ok: true };
}

export async function markRefunded(input: unknown): Promise<OrderActionResult> {
  await requireAdmin();
  const parsed = schemas.refund.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("admin_mark_payment_refunded", {
    p_order_id: parsed.data.orderId,
    p_note: parsed.data.note,
  });
  if (error) return explain(error);
  flushEmails();
  return { ok: true };
}

export async function resolveReview(
  input: unknown,
): Promise<OrderActionResult> {
  await requireAdmin();
  const parsed = schemas.resolveReview.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("admin_resolve_review", {
    p_order_id: parsed.data.orderId,
    p_note: parsed.data.note,
  });
  if (error) return explain(error);
  return { ok: true };
}

export async function saveAdminNotes(
  input: unknown,
): Promise<OrderActionResult> {
  await requireAdmin();
  const parsed = schemas.adminNotes.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const supabase = await createSupabaseServerClient();
  // RLS policy "orders: admin notes" allows admins to update this column;
  // a trigger blocks status columns outside the commerce functions.
  const { error } = await supabase
    .from("orders")
    .update({ admin_notes: parsed.data.notes || null })
    .eq("id", parsed.data.orderId);
  if (error) return explain(error);
  return { ok: true };
}
