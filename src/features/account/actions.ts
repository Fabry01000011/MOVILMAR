"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/features/auth/session";
import { fieldErrors } from "@/features/catalog/admin/product-schema";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { addressInputSchema, profileInputSchema } from "./schema";

export type AccountResult =
  | { ok: true }
  | { ok: false; message: string; fieldErrors?: Record<string, string> };

const MAX_ADDRESSES = 10;

export async function updateProfile(input: unknown): Promise<AccountResult> {
  const user = await requireUser("/mi-cuenta");
  const parsed = profileInputSchema.safeParse(input);
  if (!parsed.success)
    return {
      ok: false,
      message: "Revisá los datos.",
      fieldErrors: fieldErrors(parsed.error),
    };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      first_name: parsed.data.firstName,
      last_name: parsed.data.lastName,
      phone: parsed.data.phone || null,
    })
    .eq("id", user.id);
  if (error) {
    console.error("profile update failed", { code: error.code });
    return { ok: false, message: "No se pudieron guardar tus datos." };
  }
  refresh();
  return { ok: true };
}

export async function saveAddress(input: unknown): Promise<AccountResult> {
  const user = await requireUser("/mi-cuenta");
  const parsed = addressInputSchema.safeParse(input);
  if (!parsed.success)
    return {
      ok: false,
      message: "Revisá los datos.",
      fieldErrors: fieldErrors(parsed.error),
    };
  const a = parsed.data;
  const row = {
    label: a.label || null,
    recipient_name: a.recipientName,
    phone: a.phone,
    street: a.street,
    street_number: a.streetNumber,
    floor_apartment: a.floorApartment || null,
    city: a.city,
    province: a.province,
    postal_code: a.postalCode.toUpperCase(),
    notes: a.notes || null,
  };
  const supabase = await createSupabaseServerClient();

  if (a.id) {
    // RLS: updating someone else's address matches no row.
    const { error } = await supabase
      .from("addresses")
      .update(row)
      .eq("id", a.id);
    if (error)
      return { ok: false, message: "No se pudo guardar la dirección." };
  } else {
    const { count } = await supabase
      .from("addresses")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id);
    if ((count ?? 0) >= MAX_ADDRESSES)
      return {
        ok: false,
        message: `Podés guardar hasta ${MAX_ADDRESSES} direcciones.`,
      };
    // The first address becomes the default one.
    const { error } = await supabase
      .from("addresses")
      .insert({ ...row, user_id: user.id, is_default: (count ?? 0) === 0 });
    if (error)
      return { ok: false, message: "No se pudo guardar la dirección." };
  }
  refresh();
  return { ok: true };
}

export async function deleteAddress(
  addressId: unknown,
): Promise<AccountResult> {
  await requireUser("/mi-cuenta");
  const id = z.uuid().safeParse(addressId);
  if (!id.success) return { ok: false, message: "Dirección inválida." };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("addresses").delete().eq("id", id.data);
  if (error) return { ok: false, message: "No se pudo borrar la dirección." };
  refresh();
  return { ok: true };
}

export async function setDefaultAddress(
  addressId: unknown,
): Promise<AccountResult> {
  await requireUser("/mi-cuenta");
  const id = z.uuid().safeParse(addressId);
  if (!id.success) return { ok: false, message: "Dirección inválida." };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("account_set_default_address", {
    p_address_id: id.data,
  });
  if (error)
    return { ok: false, message: "No se pudo cambiar la dirección principal." };
  refresh();
  return { ok: true };
}
