"use server";

import { updateTag } from "next/cache";
import { requireAdmin } from "@/features/auth/session";
import { fieldErrors } from "@/features/catalog/admin/product-schema";
import { CATALOG_TAGS } from "@/features/catalog/queries";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { movementInputSchema } from "./movement-schema";

export type MovementResult =
  | { ok: true; onHand: number }
  | { ok: false; message: string; fieldErrors?: Record<string, string> };

/**
 * Records a manual stock movement. The database does the arithmetic, locks
 * the variant, refuses to go below what is reserved, writes the movement
 * and the audit entry. This action only validates and translates errors.
 */
export async function recordMovement(input: unknown): Promise<MovementResult> {
  await requireAdmin();
  const parsed = movementInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Revisá los datos.",
      fieldErrors: fieldErrors(parsed.error),
    };
  }
  const { variantId, action, quantity, reason } = parsed.data;
  const supabase = await createSupabaseServerClient();

  const { data, error } =
    action === "count"
      ? await supabase.rpc("admin_set_stock_count", {
          p_variant_id: variantId,
          p_counted: Number(quantity),
          p_reason: reason || undefined,
        })
      : await supabase.rpc("admin_record_stock_movement", {
          p_variant_id: variantId,
          p_movement_type: action,
          p_quantity: Number(quantity),
          p_reason: reason || undefined,
        });

  if (error) {
    if (error.message.includes("insufficient stock")) {
      return {
        ok: false,
        message:
          "No alcanza el stock: no puede quedar menos de lo que hay reservado en pedidos abiertos.",
      };
    }
    console.error("stock movement failed", {
      code: error.code,
      message: error.message,
    });
    return { ok: false, message: "No se pudo registrar el movimiento." };
  }

  // Store pages show availability; refresh them so "sin stock" is accurate.
  updateTag(CATALOG_TAGS.all);
  return { ok: true, onHand: data };
}
