import { ArrowRight, ShoppingBag } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { CartItems } from "@/features/cart/components/cart-items";
import { isCurrentUserAdmin } from "@/features/auth/session";
import { getCartView } from "@/features/cart/queries";
import { AdminCheckoutNotice } from "@/features/checkout/components/admin-checkout-notice";
import { formatArs } from "@/lib/money";

export const metadata: Metadata = {
  title: "Carrito",
  robots: { index: false },
};

export default function CartPage() {
  return (
    <section className="mx-auto grid w-full max-w-5xl gap-6 px-4 py-8 sm:py-12">
      <h1 className="text-3xl font-extrabold">Tu carrito</h1>
      <Suspense
        fallback={<div className="bg-muted h-64 animate-pulse rounded-xl" />}
      >
        <Cart />
      </Suspense>
    </section>
  );
}

async function Cart() {
  const [cart, isAdmin] = await Promise.all([
    getCartView(),
    isCurrentUserAdmin(),
  ]);

  if (cart.items.length === 0) {
    return (
      <div className="grid justify-items-center gap-4 rounded-xl border border-dashed p-10 text-center">
        <ShoppingBag
          className="text-muted-foreground size-10"
          aria-hidden="true"
        />
        <p className="font-semibold">Tu carrito está vacío.</p>
        {cart.missing > 0 ? (
          <p className="text-muted-foreground text-sm">
            Algunos productos que tenías ya no están publicados.
          </p>
        ) : null}
        <Button asChild>
          <Link href="/catalogo">Ver catálogo</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <div className="grid content-start gap-3">
        {cart.missing > 0 ? (
          <p className="text-muted-foreground text-sm">
            {cart.missing === 1 ? "Un producto" : `${cart.missing} productos`}{" "}
            de tu carrito ya no{" "}
            {cart.missing === 1
              ? "está publicado y se quitó"
              : "están publicados y se quitaron"}
            .
          </p>
        ) : null}
        <CartItems items={cart.items} />
        <Link
          href="/catalogo"
          className="text-primary inline-flex min-h-11 w-fit items-center text-sm font-medium hover:underline"
        >
          ← Seguir comprando
        </Link>
      </div>

      <aside
        aria-label="Resumen"
        className="bg-card grid content-start gap-4 rounded-xl border p-5 lg:sticky lg:top-24"
      >
        <div className="flex items-baseline justify-between">
          <span className="text-muted-foreground">Subtotal</span>
          <span className="font-display text-2xl font-bold tabular-nums">
            {formatArs(cart.subtotalCents)}
          </span>
        </div>
        <p className="text-muted-foreground text-xs">
          Retiro sin cargo en el local. Si elegís envío, se coordina por
          WhatsApp y se paga aparte según la tarifa de Uber Envíos.
        </p>
        {isAdmin ? (
          <AdminCheckoutNotice />
        ) : cart.canCheckout ? (
          <Button asChild size="lg">
            <Link href="/checkout">
              Continuar compra <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        ) : (
          <>
            <Button size="lg" disabled>
              Continuar compra
            </Button>
            <p className="text-destructive text-sm">
              Revisá los productos marcados antes de continuar.
            </p>
          </>
        )}
      </aside>
    </div>
  );
}
