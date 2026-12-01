import type { Metadata } from "next";
import { SettingsForm } from "@/features/settings/components/settings-form";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isMercadoPagoConfigured } from "@/lib/mercadopago";

export const metadata: Metadata = { title: "Configuración" };

function displayWhatsapp(stored: string | null): string {
  // 5491155556666 -> 11 5555-6666 for editing; anything else as stored.
  if (!stored) return "";
  const m = /^549(\d{2})(\d{4})(\d{4})$/.exec(stored);
  return m ? `${m[1]} ${m[2]}-${m[3]}` : stored;
}

export default async function SettingsPage() {
  // Read with the admin session (uncached) so the form shows the saved values.
  const supabase = await createSupabaseServerClient();
  const { data: s, error } = await supabase
    .from("store_settings")
    .select("*")
    .single();
  if (error) throw new Error(`settings failed: ${error.message}`);

  return (
    <section className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="text-3xl font-bold">Configuración</h1>
        <p className="text-muted-foreground">
          Datos del local, entregas y medios de pago. Dirección:{" "}
          {s.address_line}, {s.city} ({s.postal_code}).
        </p>
      </div>
      <SettingsForm
        mercadoPagoReady={isMercadoPagoConfigured()}
        initial={{
          pickupHours: s.pickup_hours ?? "",
          contactEmail: s.contact_email ?? "",
          whatsapp: displayWhatsapp(s.whatsapp_number),
          instagramUrl: s.instagram_url ?? "",
          facebookUrl: s.facebook_url ?? "",
          pickupEnabled: s.pickup_enabled,
          shippingEnabled: s.shipping_enabled,
          mercadopagoEnabled: s.mercadopago_enabled,
          bankTransferEnabled: s.bank_transfer_enabled,
          cashOnPickupEnabled: s.cash_on_pickup_enabled,
          bankTransferHolder: s.bank_transfer_holder ?? "",
          bankTransferBank: s.bank_transfer_bank ?? "",
          bankTransferAlias: s.bank_transfer_alias ?? "",
          bankTransferCbu: s.bank_transfer_cbu ?? "",
        }}
      />
    </section>
  );
}
