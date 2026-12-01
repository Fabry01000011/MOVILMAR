import { CheckCircle2, Clock, MessageCircle, Store, Truck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { PayWithMercadoPagoButton } from "@/features/checkout/components/pay-button";
import {
  loadOrderForViewer,
  type BuyerOrder,
} from "@/features/checkout/order-view";
import {
  OrderStatusBadge,
  PaymentStatusBadge,
} from "@/features/orders/components/status-badge";
import {
  getStoreSettings,
  storeWhatsappLink,
  type StoreSettings,
} from "@/features/settings/queries";
import { isMercadoPagoConfigured } from "@/lib/mercadopago";
import { formatArs } from "@/lib/money";

// The access token may be in the URL: never send it to other sites.
export const metadata: Metadata = {
  title: "Tu pedido",
  robots: { index: false },
  referrer: "no-referrer",
};

const dateFormat = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/Argentina/Buenos_Aires",
});

export default function OrderPage(props: PageProps<"/pedido/[id]">) {
  return (
    <section className="mx-auto grid w-full max-w-3xl gap-6 px-4 py-8 sm:py-12">
      <Suspense
        fallback={<div className="bg-muted h-96 animate-pulse rounded-xl" />}
      >
        <Order {...props} />
      </Suspense>
    </section>
  );
}

function one(v: string | string[] | undefined) {
  return (Array.isArray(v) ? v[0] : v) ?? null;
}

async function Order({ params, searchParams }: PageProps<"/pedido/[id]">) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const token = one(query.t);
  const [order, settings] = await Promise.all([
    loadOrderForViewer(id, token),
    getStoreSettings(),
  ]);
  if (!order) notFound();

  const reservationOpen =
    order.status === "pending" &&
    new Date(order.reservationExpiresAt) > new Date();
  const whatsapp = storeWhatsappLink(
    settings,
    `Hola! Hice el pedido ${order.number} en la tienda online.`,
  );

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <p className="text-muted-foreground text-sm">Pedido {order.number}</p>
        <h1 className="text-3xl font-extrabold">{headline(order)}</h1>
        <div className="flex flex-wrap gap-2">
          <OrderStatusBadge status={order.status} />
          <PaymentStatusBadge status={order.paymentStatus} />
        </div>
      </div>

      {one(query.mp) === "error" && order.paymentStatus !== "approved" ? (
        <p role="alert" className="bg-sale/10 text-sale rounded-lg p-3 text-sm">
          Tu pedido quedó reservado, pero no pudimos abrir Mercado Pago. Probá
          de nuevo con el botón de abajo.
        </p>
      ) : null}

      <Instructions
        order={order}
        settings={settings}
        reservationOpen={reservationOpen}
        token={token}
      />

      <Card title="Detalle">
        <ul className="grid divide-y text-sm">
          {order.items.map((i, index) => (
            <li key={index} className="flex justify-between gap-3 py-2">
              <span>
                {i.quantity} × {i.name}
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
          <span className="font-display text-xl font-bold tabular-nums">
            {formatArs(order.totalCents)}
          </span>
        </div>
        <p className="text-muted-foreground text-xs">
          Hecho el {dateFormat.format(new Date(order.createdAt))}. Guardá esta
          página: es el enlace para seguir tu pedido.
        </p>
      </Card>

      <Card title={order.deliveryMethod === "pickup" ? "Retiro" : "Envío"}>
        {order.deliveryMethod === "pickup" ? (
          <p className="flex gap-2 text-sm">
            <Store
              className="text-primary mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            <span>
              {settings.addressLine}, {settings.city}.
              {settings.pickupHours ? ` ${settings.pickupHours}.` : ""} Te
              avisamos cuando esté listo para retirar.
            </span>
          </p>
        ) : (
          <p className="flex gap-2 text-sm">
            <Truck
              className="text-primary mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            <span>{settings.shippingInfo}</span>
          </p>
        )}
      </Card>

      {whatsapp ? (
        <a
          href={whatsapp}
          target="_blank"
          rel="noopener noreferrer"
          className="text-primary inline-flex min-h-11 items-center gap-2 font-semibold hover:underline"
        >
          <MessageCircle className="size-5" aria-hidden="true" /> Escribinos por
          WhatsApp
        </a>
      ) : null}
      <Link
        href="/catalogo"
        className="text-muted-foreground inline-flex min-h-11 items-center text-sm hover:underline"
      >
        ← Volver a la tienda
      </Link>
    </div>
  );
}

function headline(order: BuyerOrder): string {
  if (order.status === "cancelled") return "Pedido cancelado";
  if (order.status === "expired") return "La reserva venció";
  if (order.status === "delivered") return "¡Pedido entregado!";
  if (order.status === "ready_for_pickup") return "¡Listo para retirar!";
  if (order.status === "shipped") return "Tu pedido está en camino";
  if (order.paymentStatus === "approved" || order.status !== "pending")
    return `¡Gracias, ${order.customerFirstName}!`;
  return "Pedido recibido";
}

function Instructions({
  order,
  settings,
  reservationOpen,
  token,
}: {
  order: BuyerOrder;
  settings: StoreSettings;
  reservationOpen: boolean;
  token: string | null;
}) {
  const until = dateFormat.format(new Date(order.reservationExpiresAt));

  if (order.status === "expired" || order.status === "cancelled") {
    return (
      <Card title="¿Qué pasó?">
        <p className="text-sm">
          {order.status === "expired"
            ? "No recibimos el pago a tiempo y liberamos los productos. Si todavía los querés, armá el carrito de nuevo."
            : "El pedido fue cancelado. Si pagaste, te contactamos para devolverte el dinero."}
        </p>
      </Card>
    );
  }

  if (order.paymentStatus === "approved") {
    return (
      <Card title="Pago acreditado">
        <p className="text-success flex items-center gap-2 text-sm font-medium">
          <CheckCircle2 className="size-4" aria-hidden="true" /> Recibimos tu
          pago. Ya estamos preparando tu pedido.
        </p>
      </Card>
    );
  }

  if (order.paymentMethod === "bank_transfer") {
    return (
      <Card title="Transferí para confirmar tu pedido">
        <dl className="grid gap-2 text-sm sm:grid-cols-[9rem_1fr]">
          <Data label="Monto" value={formatArs(order.totalCents)} strong />
          {settings.bankTransferAlias ? (
            <Data label="Alias" value={settings.bankTransferAlias} mono />
          ) : null}
          {settings.bankTransferCbu ? (
            <Data label="CBU / CVU" value={settings.bankTransferCbu} mono />
          ) : null}
          {settings.bankTransferHolder ? (
            <Data label="Titular" value={settings.bankTransferHolder} />
          ) : null}
          {settings.bankTransferBank ? (
            <Data label="Banco" value={settings.bankTransferBank} />
          ) : null}
          <Data label="Referencia" value={order.number} mono />
        </dl>
        <p className="flex gap-2 text-sm">
          <Clock
            className="text-sale mt-0.5 size-4 shrink-0"
            aria-hidden="true"
          />
          Te reservamos los productos hasta el {until}. Mandanos el comprobante
          por WhatsApp y confirmamos el pedido cuando se acredite.
        </p>
      </Card>
    );
  }

  if (order.paymentMethod === "cash_on_pickup") {
    return (
      <Card title="Pagás al retirar">
        <p className="text-sm">
          Pagás {formatArs(order.totalCents)} en efectivo cuando lo retirás. Te
          reservamos los productos hasta el {until}.
        </p>
      </Card>
    );
  }

  // Mercado Pago, not approved yet.
  return (
    <Card
      title={
        order.paymentStatus === "rejected"
          ? "El pago fue rechazado"
          : "Falta el pago"
      }
    >
      <p className="text-sm">
        {order.paymentStatus === "rejected"
          ? "Mercado Pago rechazó el pago. Podés intentar con otra tarjeta o medio."
          : "Si ya pagaste, puede tardar unos minutos en acreditarse; recargá esta página."}{" "}
        Te reservamos los productos hasta el {until}.
      </p>
      {reservationOpen && isMercadoPagoConfigured() ? (
        <PayWithMercadoPagoButton orderId={order.id} token={token} />
      ) : null}
    </Card>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section
      aria-label={title}
      className="bg-card grid gap-3 rounded-xl border p-5"
    >
      <h2 className="text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

function Data({
  label,
  value,
  mono,
  strong,
}: {
  label: string;
  value: string;
  mono?: boolean;
  strong?: boolean;
}) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd
        className={`${mono ? "font-mono select-all" : ""} ${strong ? "font-bold" : ""}`}
      >
        {value}
      </dd>
    </>
  );
}
