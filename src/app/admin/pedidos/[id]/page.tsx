import {
  ArrowLeft,
  Mail,
  MessageCircle,
  Phone,
  ShieldAlert,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { z } from "zod";
import {
  AdminNotesForm,
  OrderActions,
} from "@/features/orders/components/order-actions";
import {
  OrderStatusBadge,
  PaymentStatusBadge,
} from "@/features/orders/components/status-badge";
import { getOrder } from "@/features/orders/queries";
import {
  DELIVERY_METHOD_LABEL,
  ORDER_STATUS_UI,
  PAYMENT_METHOD_LABEL,
  PAYMENT_STATUS_UI,
  type OrderStatus,
  type PaymentStatus,
} from "@/features/orders/status";
import { whatsappLink } from "@/features/orders/whatsapp";
import { formatArs } from "@/lib/money";

export const metadata: Metadata = { title: "Pedido" };

const dateFormat = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/Argentina/Buenos_Aires",
});

const ACTOR_LABEL: Record<string, string> = {
  admin: "Administrador",
  system: "Sistema",
  customer: "Cliente",
};

const PROVIDER_LABEL: Record<string, string> = {
  mercadopago: "Mercado Pago",
  bank_transfer: "Transferencia",
  cash: "Efectivo",
};

function historyLabel(
  field: "order_status" | "payment_status",
  value: string | null,
): string {
  if (value === null) return "—";
  if (field === "order_status")
    return ORDER_STATUS_UI[value as OrderStatus]?.label ?? value;
  return PAYMENT_STATUS_UI[value as PaymentStatus]?.label ?? value;
}

/** The address snapshot shape is defined by checkout; show what is there. */
function addressLines(address: Record<string, unknown>): string[] {
  return Object.values(address)
    .filter(
      (v): v is string | number =>
        typeof v === "string" || typeof v === "number",
    )
    .map(String)
    .filter((v) => v.trim() !== "");
}

export default async function OrderPage({
  params,
}: PageProps<"/admin/pedidos/[id]">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const order = await getOrder(id);
  if (!order) notFound();

  const whatsapp = whatsappLink(
    order.customerPhone,
    `Hola ${order.customerFirstName}, te escribimos de Movilmar por tu pedido ${order.number}.`,
  );
  const openReservation =
    order.paymentStatus === "pending" &&
    (order.status === "pending" || order.status === "confirmed");

  return (
    <section className="grid gap-6">
      <div className="grid gap-3">
        <Link
          href="/admin/pedidos"
          className="text-muted-foreground hover:text-foreground inline-flex min-h-11 w-fit items-center gap-1 text-sm"
        >
          <ArrowLeft className="size-4" aria-hidden="true" /> Pedidos
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-mono text-2xl font-bold">{order.number}</h1>
          <OrderStatusBadge status={order.status} />
          <PaymentStatusBadge status={order.paymentStatus} />
        </div>
        <p className="text-muted-foreground text-sm">
          {dateFormat.format(new Date(order.createdAt))} ·{" "}
          {PAYMENT_METHOD_LABEL[order.paymentMethod]} ·{" "}
          {DELIVERY_METHOD_LABEL[order.deliveryMethod]}
        </p>
      </div>

      {order.requiresReview ? (
        <div
          role="alert"
          className="bg-destructive/10 text-destructive flex gap-2 rounded-lg p-4 text-sm"
        >
          <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">Este pedido necesita revisión</p>
            <p>
              {order.reviewReason ??
                "El sistema detectó una situación que hay que verificar a mano."}
            </p>
          </div>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="grid content-start gap-6">
          <Card title="Productos">
            <ul className="grid divide-y">
              {order.items.map((item) => (
                <li
                  key={item.id}
                  className="flex items-start justify-between gap-3 py-2.5"
                >
                  <div className="grid min-w-0 gap-0.5">
                    <p className="text-sm font-medium">
                      {item.productId ? (
                        <Link
                          href={`/admin/productos/${item.productId}`}
                          className="hover:underline"
                        >
                          {item.name}
                        </Link>
                      ) : (
                        item.name
                      )}
                      {item.variantLabel ? (
                        <span className="text-muted-foreground">
                          {" "}
                          · {item.variantLabel}
                        </span>
                      ) : null}
                    </p>
                    <p className="text-muted-foreground text-xs">
                      <span className="font-mono">{item.sku}</span> ·{" "}
                      {item.quantity} × {formatArs(item.unitCents)}
                    </p>
                  </div>
                  <span className="shrink-0 text-sm font-semibold tabular-nums">
                    {formatArs(item.lineCents)}
                  </span>
                </li>
              ))}
            </ul>
            <dl className="grid gap-1 border-t pt-3 text-sm">
              <Row label="Subtotal" value={formatArs(order.subtotalCents)} />
              {order.shippingCents > 0 ? (
                <Row label="Envío" value={formatArs(order.shippingCents)} />
              ) : null}
              <Row label="Total" value={formatArs(order.totalCents)} strong />
            </dl>
            {order.deliveryMethod === "shipping" ? (
              <p className="text-muted-foreground text-xs">
                El envío por Uber Envíos se cobra aparte, según la tarifa de la
                app.
              </p>
            ) : null}
          </Card>

          <Card title="Historial">
            {order.history.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                Sin cambios registrados.
              </p>
            ) : (
              <ol className="grid gap-3">
                {order.history.map((h) => (
                  <li key={h.id} className="grid gap-0.5 border-l-2 pl-3">
                    <p className="text-sm">
                      <span className="text-muted-foreground">
                        {h.field === "order_status" ? "Pedido" : "Pago"}:{" "}
                      </span>
                      {h.from ? `${historyLabel(h.field, h.from)} → ` : null}
                      <span className="font-semibold">
                        {historyLabel(h.field, h.to)}
                      </span>
                    </p>
                    <p className="text-muted-foreground text-xs">
                      {dateFormat.format(new Date(h.createdAt))} ·{" "}
                      {ACTOR_LABEL[h.actorType] ?? h.actorType}
                    </p>
                    {h.note ? <p className="text-sm">{h.note}</p> : null}
                  </li>
                ))}
              </ol>
            )}
          </Card>

          {order.payments.length > 0 ? (
            <Card title="Pagos">
              <ul className="grid divide-y text-sm">
                {order.payments.map((p) => (
                  <li
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2"
                  >
                    <span>
                      {PROVIDER_LABEL[p.provider] ?? p.provider}
                      {p.externalId ? (
                        <span className="text-muted-foreground font-mono text-xs">
                          {" "}
                          · {p.externalId}
                        </span>
                      ) : null}
                    </span>
                    <span className="flex items-center gap-2">
                      <PaymentStatusBadge status={p.status as PaymentStatus} />
                      <span className="font-semibold tabular-nums">
                        {formatArs(p.amountCents)}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
        </div>

        <div className="grid content-start gap-6">
          <Card title="Acciones">
            <OrderActions order={order} />
            {openReservation ? (
              <p className="text-muted-foreground text-xs">
                Stock reservado hasta el{" "}
                {dateFormat.format(new Date(order.reservationExpiresAt))}.
              </p>
            ) : null}
          </Card>

          <Card title="Cliente">
            <p className="font-medium">
              {order.customerName}
              <span className="text-muted-foreground text-xs font-normal">
                {" "}
                · {order.hasAccount ? "con cuenta" : "invitado"}
              </span>
            </p>
            <div className="grid gap-1 text-sm">
              <a
                href={`mailto:${order.customerEmail}`}
                className="text-primary inline-flex min-h-10 items-center gap-2 break-all hover:underline"
              >
                <Mail className="size-4 shrink-0" aria-hidden="true" />{" "}
                {order.customerEmail}
              </a>
              <a
                href={`tel:${order.customerPhone.replace(/[^\d+]/g, "")}`}
                className="text-primary inline-flex min-h-10 items-center gap-2 hover:underline"
              >
                <Phone className="size-4 shrink-0" aria-hidden="true" />{" "}
                {order.customerPhone}
              </a>
              {whatsapp ? (
                <a
                  href={whatsapp}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary inline-flex min-h-10 items-center gap-2 font-medium hover:underline"
                >
                  <MessageCircle
                    className="size-4 shrink-0"
                    aria-hidden="true"
                  />{" "}
                  Escribir por WhatsApp
                </a>
              ) : null}
            </div>
            <Link
              href={`/admin/pedidos?vista=todos&cliente=${encodeURIComponent(order.customerEmail)}`}
              className="text-muted-foreground hover:text-foreground inline-flex min-h-10 items-center text-sm underline-offset-2 hover:underline"
            >
              Ver otros pedidos de este cliente
            </Link>
          </Card>

          {order.deliveryMethod === "shipping" && order.shippingAddress ? (
            <Card title="Dirección de envío">
              <address className="grid gap-0.5 text-sm not-italic">
                {addressLines(order.shippingAddress).map((line, i) => (
                  <span key={i}>{line}</span>
                ))}
              </address>
            </Card>
          ) : null}

          {order.customerNotes ? (
            <Card title="Comentario del cliente">
              <p className="text-sm whitespace-pre-line">
                {order.customerNotes}
              </p>
            </Card>
          ) : null}

          <Card title="Notas">
            <AdminNotesForm orderId={order.id} initial={order.adminNotes} />
          </Card>
        </div>
      </div>
    </section>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section
      aria-label={title}
      className="bg-card grid gap-3 rounded-xl border p-4 sm:p-5"
    >
      <h2 className="text-base font-bold">{title}</h2>
      {children}
    </section>
  );
}

function Row({
  label,
  value,
  strong,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div
      className={
        strong
          ? "flex justify-between font-bold"
          : "text-muted-foreground flex justify-between"
      }
    >
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}
