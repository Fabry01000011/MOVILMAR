import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getSessionUser, isCurrentUserAdmin } from "@/features/auth/session";
import { getCartView } from "@/features/cart/queries";
import { CheckoutForm } from "@/features/checkout/components/checkout-form";
import { checkoutOptions } from "@/features/checkout/options";
import { getStoreSettings } from "@/features/settings/queries";
import { formatArs } from "@/lib/money";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Finalizar compra",
  robots: { index: false },
};

export default function CheckoutPage() {
  return (
    <section className="mx-auto grid w-full max-w-5xl gap-6 px-4 py-8 sm:py-12">
      <h1 className="text-3xl font-extrabold">Finalizar compra</h1>
      <Suspense
        fallback={<div className="bg-muted h-96 animate-pulse rounded-xl" />}
      >
        <Checkout />
      </Suspense>
    </section>
  );
}

async function buyerDefaults() {
  const user = await getSessionUser();
  if (!user) return { firstName: "", lastName: "", email: "", phone: "" };
  const supabase = await createSupabaseServerClient();
  const [{ data }, { data: address }] = await Promise.all([
    supabase
      .from("profiles")
      .select("first_name, last_name, phone")
      .eq("id", user.id)
      .maybeSingle(),
    // RLS: only the buyer's own addresses are visible.
    supabase
      .from("addresses")
      .select(
        "street, street_number, floor_apartment, city, postal_code, notes",
      )
      .eq("is_default", true)
      .maybeSingle(),
  ]);
  return {
    firstName: data?.first_name ?? "",
    lastName: data?.last_name ?? "",
    email: user.email ?? "",
    phone: data?.phone ?? "",
    ...(address
      ? {
          street: address.street,
          streetNumber: address.street_number,
          apartment: address.floor_apartment ?? "",
          city: address.city,
          postalCode: address.postal_code,
          addressNotes: address.notes ?? "",
        }
      : {}),
  };
}

async function Checkout() {
  const cart = await getCartView();
  if (!cart.canCheckout) redirect("/carrito");
  const [settings, defaults, isAdmin] = await Promise.all([
    getStoreSettings(),
    buyerDefaults(),
    isCurrentUserAdmin(),
  ]);

  const options = checkoutOptions(settings);
  const address = `${settings.addressLine}, ${settings.city}`;

  if (options.payment.length === 0 || options.delivery.length === 0) {
    return (
      <div className="grid gap-3 rounded-xl border border-dashed p-8 text-center">
        <p className="font-semibold">
          La compra online se habilita en los próximos días.
        </p>
        <p className="text-muted-foreground text-sm">
          Mientras tanto podés consultarnos o comprar en el local: {address}.
        </p>
        {isAdmin && options.missing.length > 0 ? (
          <ul className="text-sale mx-auto grid max-w-md gap-1 text-left text-sm">
            {options.missing.map((m) => (
              <li key={m}>• {m}</li>
            ))}
          </ul>
        ) : null}
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
      <CheckoutForm
        defaults={defaults}
        delivery={options.delivery}
        payment={options.payment}
        pickupText={`Sin cargo. ${address}.${settings.pickupHours ? ` ${settings.pickupHours}.` : ""}`}
        shippingText="Por Uber Envíos. Te escribimos por WhatsApp y el envío se paga aparte, según la tarifa de la app."
      />
      <aside
        aria-label="Tu pedido"
        className="bg-card grid content-start gap-4 rounded-xl border p-5 lg:sticky lg:top-24"
      >
        <h2 className="text-lg font-bold">Tu pedido</h2>
        <ul className="grid gap-2 text-sm">
          {cart.items.map((i) => (
            <li key={i.variantId} className="flex justify-between gap-3">
              <span className="min-w-0">
                {i.quantity} × {i.productName}
                {i.variantLabel ? (
                  <span className="text-muted-foreground">
                    {" "}
                    · {i.variantLabel}
                  </span>
                ) : null}
              </span>
              <span className="shrink-0 tabular-nums">
                {formatArs(i.lineCents)}
              </span>
            </li>
          ))}
        </ul>
        <div className="flex items-baseline justify-between border-t pt-3">
          <span className="font-semibold">Total</span>
          <span className="font-display text-2xl font-bold tabular-nums">
            {formatArs(cart.subtotalCents)}
          </span>
        </div>
        <Link
          href="/carrito"
          className="text-primary inline-flex min-h-11 items-center text-sm font-medium hover:underline"
        >
          Editar carrito
        </Link>
        {isAdmin && options.missing.length > 0 ? (
          <p className="text-sale text-xs">
            Solo vos ves esto: {options.missing.join(" ")}
          </p>
        ) : null}
      </aside>
    </div>
  );
}
