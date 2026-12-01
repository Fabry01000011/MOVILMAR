"use server";

import { updateTag } from "next/cache";
import { requireAdmin } from "@/features/auth/session";
import { fieldErrors } from "@/features/catalog/admin/product-schema";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { SETTINGS_TAG } from "./queries";
import { settingsInputSchema } from "./schema";

export type SettingsResult =
  | { ok: true }
  | { ok: false; message: string; fieldErrors?: Record<string, string> };

export async function saveSettings(input: unknown): Promise<SettingsResult> {
  await requireAdmin();
  const parsed = settingsInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Revisá los campos marcados.",
      fieldErrors: fieldErrors(parsed.error),
    };
  }
  const s = parsed.data;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("store_settings")
    .update({
      pickup_hours: s.pickupHours || null,
      contact_email: s.contactEmail || null,
      whatsapp_number: s.whatsapp || null,
      instagram_url: s.instagramUrl || null,
      facebook_url: s.facebookUrl || null,
      pickup_enabled: s.pickupEnabled,
      shipping_enabled: s.shippingEnabled,
      mercadopago_enabled: s.mercadopagoEnabled,
      bank_transfer_enabled: s.bankTransferEnabled,
      cash_on_pickup_enabled: s.cashOnPickupEnabled,
      bank_transfer_holder: s.bankTransferHolder || null,
      bank_transfer_bank: s.bankTransferBank || null,
      bank_transfer_alias: s.bankTransferAlias || null,
      bank_transfer_cbu: s.bankTransferCbu || null,
    })
    .eq("id", true);
  if (error) {
    console.error("settings update failed", {
      code: error.code,
      message: error.message,
    });
    return { ok: false, message: "No se pudo guardar la configuración." };
  }
  updateTag(SETTINGS_TAG);
  return { ok: true };
}
