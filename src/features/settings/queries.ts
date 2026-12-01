import { cacheLife, cacheTag } from "next/cache";
import { createSupabasePublicClient } from "@/lib/supabase/public";

export const SETTINGS_TAG = "store-settings";

export type StoreSettings = {
  storeName: string;
  addressLine: string;
  postalCode: string;
  city: string;
  pickupHours: string | null;
  contactEmail: string | null;
  whatsappNumber: string | null;
  instagramUrl: string | null;
  facebookUrl: string | null;
  pickupEnabled: boolean;
  shippingEnabled: boolean;
  shippingInfo: string;
  mercadopagoEnabled: boolean;
  bankTransferEnabled: boolean;
  cashOnPickupEnabled: boolean;
  bankTransferHolder: string | null;
  bankTransferBank: string | null;
  bankTransferAlias: string | null;
  bankTransferCbu: string | null;
  mercadopagoReservationMinutes: number;
  bankTransferReservationMinutes: number;
  cashReservationMinutes: number;
};

/**
 * Store settings (singleton row, public by RLS: it only holds what buyers
 * see anyway). Cached; the admin settings action updates the tag.
 */
export async function getStoreSettings(): Promise<StoreSettings> {
  "use cache";
  cacheTag(SETTINGS_TAG);
  cacheLife("hours");

  const supabase = createSupabasePublicClient();
  const { data: s, error } = await supabase
    .from("store_settings")
    .select("*")
    .single();
  if (error) throw new Error(`store settings failed: ${error.message}`);
  return {
    storeName: s.store_name,
    addressLine: s.address_line,
    postalCode: s.postal_code,
    city: s.city,
    pickupHours: s.pickup_hours,
    contactEmail: s.contact_email,
    whatsappNumber: s.whatsapp_number,
    instagramUrl: s.instagram_url,
    facebookUrl: s.facebook_url,
    pickupEnabled: s.pickup_enabled,
    shippingEnabled: s.shipping_enabled,
    shippingInfo: s.shipping_info,
    mercadopagoEnabled: s.mercadopago_enabled,
    bankTransferEnabled: s.bank_transfer_enabled,
    cashOnPickupEnabled: s.cash_on_pickup_enabled,
    bankTransferHolder: s.bank_transfer_holder,
    bankTransferBank: s.bank_transfer_bank,
    bankTransferAlias: s.bank_transfer_alias,
    bankTransferCbu: s.bank_transfer_cbu,
    mercadopagoReservationMinutes: s.mercadopago_reservation_minutes,
    bankTransferReservationMinutes: s.bank_transfer_reservation_minutes,
    cashReservationMinutes: s.cash_reservation_minutes,
  };
}

/** wa.me link to the store, or null until a number is configured. */
export function storeWhatsappLink(
  settings: Pick<StoreSettings, "whatsappNumber">,
  text?: string,
): string | null {
  if (!settings.whatsappNumber) return null;
  return `https://wa.me/${settings.whatsappNumber}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}
