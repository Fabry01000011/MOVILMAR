import { ShieldAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import {
  OrderStatusBadge,
  PaymentStatusBadge,
} from "@/features/orders/components/status-badge";
import {
  listOrders,
  ORDER_VIEWS,
  type OrderView,
} from "@/features/orders/queries";
import {
  DELIVERY_METHOD_LABEL,
  PAYMENT_METHOD_LABEL,
} from "@/features/orders/status";
import { formatArs } from "@/lib/money";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Pedidos" };

const dateFormat = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Argentina/Buenos_Aires",
});

export default function OrdersPage({
  searchParams,
}: PageProps<"/admin/pedidos">) {
  return (
    <section className="grid gap-6">
      <h1 className="text-3xl font-bold">Pedidos</h1>
      <Suspense
        fallback={<div className="bg-muted h-64 animate-pulse rounded-xl" />}
      >
        <Orders searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

function one(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

async function Orders({
  searchParams,
}: {
  searchParams: PageProps<"/admin/pedidos">["searchParams"];
}) {
  const params = await searchParams;
  const rawView = one(params.vista);
  const view: OrderView = ORDER_VIEWS.some((v) => v.value === rawView)
    ? (rawView as OrderView)
    : "atender";
  const q = one(params.q).trim().slice(0, 80);
  const email = one(params.cliente).trim().slice(0, 254) || undefined;
  const page = Math.max(
    1,
    Math.min(10_000, Number.parseInt(one(params.pagina), 10) || 1),
  );
  const { rows, hasMore } = await listOrders({
    view,
    query: q,
    email,
    page: page - 1,
  });

  const href = (next: { vista?: OrderView; pagina?: number }) => {
    const sp = new URLSearchParams();
    sp.set("vista", next.vista ?? view);
    if (q) sp.set("q", q);
    if (email) sp.set("cliente", email);
    if (next.pagina && next.pagina > 1) sp.set("pagina", String(next.pagina));
    return `/admin/pedidos?${sp.toString()}`;
  };

  return (
    <div className="grid gap-4">
      <form method="get" role="search" className="flex gap-2">
        <input type="hidden" name="vista" value={view} />
        <label className="flex-1">
          <span className="sr-only">Buscar pedidos</span>
          <input
            type="search"
            name="q"
            defaultValue={q}
            maxLength={80}
            placeholder="Número (1001), nombre o correo"
            className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-10 w-full rounded-md border px-3 text-base outline-none focus-visible:ring-[3px] sm:text-sm"
          />
        </label>
        <Button type="submit" variant="outline">
          Buscar
        </Button>
      </form>

      {email ? (
        <p className="text-sm">
          Pedidos de <span className="font-semibold">{email}</span>.{" "}
          <Link
            href={`/admin/pedidos?vista=${view}`}
            className="text-primary font-medium hover:underline"
          >
            Ver todos
          </Link>
        </p>
      ) : null}

      <nav
        aria-label="Vistas de pedidos"
        className="-mx-4 flex gap-2 overflow-x-auto px-4"
      >
        {ORDER_VIEWS.map((v) => (
          <Link
            key={v.value}
            href={href({ vista: v.value })}
            aria-current={v.value === view ? "page" : undefined}
            className={cn(
              "inline-flex min-h-10 shrink-0 items-center rounded-full border px-3.5 text-sm font-medium",
              v.value === view
                ? "border-primary bg-primary text-primary-foreground"
                : "hover:bg-accent",
            )}
          >
            {v.label}
          </Link>
        ))}
      </nav>

      {rows.length === 0 ? (
        <p className="text-muted-foreground rounded-xl border border-dashed p-8 text-center">
          {view === "atender" && !q
            ? "No hay pedidos para atender. Los pedidos online aparecen acá cuando se habilite la compra en la tienda."
            : "No hay pedidos en esta vista."}
        </p>
      ) : (
        <ul className="bg-card grid divide-y rounded-xl border">
          {rows.map((o) => (
            <li key={o.id}>
              <Link
                href={`/admin/pedidos/${o.id}`}
                className="hover:bg-accent/50 grid gap-1.5 p-3 sm:p-4"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-semibold">{o.number}</span>
                  <OrderStatusBadge status={o.status} />
                  <PaymentStatusBadge status={o.paymentStatus} />
                  {o.requiresReview ? (
                    <span className="text-destructive inline-flex items-center gap-1 text-xs font-semibold">
                      <ShieldAlert className="size-3.5" aria-hidden="true" />{" "}
                      Revisar
                    </span>
                  ) : null}
                  <span className="ml-auto font-semibold tabular-nums">
                    {formatArs(o.totalCents)}
                  </span>
                </div>
                <p className="text-sm">
                  {o.customerName}
                  <span className="text-muted-foreground">
                    {" "}
                    · {o.itemCount} {o.itemCount === 1 ? "unidad" : "unidades"}
                  </span>
                </p>
                <p className="text-muted-foreground text-xs">
                  {dateFormat.format(new Date(o.createdAt))} ·{" "}
                  {PAYMENT_METHOD_LABEL[o.paymentMethod]} ·{" "}
                  {DELIVERY_METHOD_LABEL[o.deliveryMethod]}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {page > 1 || hasMore ? (
        <nav aria-label="Paginación" className="flex justify-between">
          {page > 1 ? (
            <Link
              href={href({ pagina: page - 1 })}
              className="text-primary inline-flex min-h-11 items-center text-sm font-medium"
            >
              ← Más nuevos
            </Link>
          ) : (
            <span />
          )}
          {hasMore ? (
            <Link
              href={href({ pagina: page + 1 })}
              className="text-primary inline-flex min-h-11 items-center text-sm font-medium"
            >
              Más viejos →
            </Link>
          ) : null}
        </nav>
      ) : null}
    </div>
  );
}
