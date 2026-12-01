import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { loadOrderForViewer } from "@/features/checkout/order-view";
import { syncOrderPayments } from "@/features/payments/mercadopago-sync";
import { isMercadoPagoConfigured } from "@/lib/mercadopago";

export const metadata: Metadata = {
  title: "Procesando pago",
  robots: { index: false },
  referrer: "no-referrer",
};

/**
 * Mercado Pago sends the buyer back here. The query string it adds (status,
 * payment_id, ...) is IGNORED: we ask Mercado Pago directly for this order's
 * payments, apply what it says, and show the order page.
 */
export default function ResultPage(props: PageProps<"/checkout/resultado">) {
  return (
    <Suspense
      fallback={
        <p className="text-muted-foreground px-4 py-12 text-center">
          Verificando tu pago…
        </p>
      }
    >
      <Result {...props} />
    </Suspense>
  );
}

// Always redirects or 404s; the explicit type keeps it usable as a JSX component.
async function Result({
  searchParams,
}: PageProps<"/checkout/resultado">): Promise<React.ReactNode> {
  const query = await searchParams;
  const orderId = typeof query.pedido === "string" ? query.pedido : "";
  const order = await loadOrderForViewer(orderId, null); // owner session or this browser's cookie
  if (!order) notFound();

  if (
    order.paymentMethod === "mercadopago" &&
    order.paymentStatus !== "approved" &&
    isMercadoPagoConfigured()
  ) {
    try {
      await syncOrderPayments(order.id);
    } catch (error) {
      // The webhook and the reconcile job will catch up; the page says "pending".
      console.error("payment sync on return failed", {
        orderId: order.id,
        message: (error as Error).message,
      });
    }
  }
  redirect(`/pedido/${order.id}`);
}
