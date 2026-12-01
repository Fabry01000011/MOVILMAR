import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { toBuckets } from "@/features/analytics/buckets";
import { SalesChart } from "@/features/analytics/components/sales-chart";
import {
  getSalesReport,
  rangeDates,
  REPORT_RANGES,
  type ReportRange,
} from "@/features/analytics/report";
import {
  DELIVERY_METHOD_LABEL,
  PAYMENT_METHOD_LABEL,
  type DeliveryMethod,
  type PaymentMethod,
} from "@/features/orders/status";
import { formatArs } from "@/lib/money";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Reportes" };

export default function ReportsPage({
  searchParams,
}: PageProps<"/admin/reportes">) {
  return (
    <section className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="text-3xl font-bold">Reportes</h1>
        <p className="text-muted-foreground">
          Se cuentan solo los pedidos con pago confirmado, por el día en que se
          hicieron (hora de Buenos Aires).
        </p>
      </div>
      <Suspense
        fallback={<div className="bg-muted h-96 animate-pulse rounded-xl" />}
      >
        <Report searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function Report({
  searchParams,
}: {
  searchParams: PageProps<"/admin/reportes">["searchParams"];
}) {
  const params = await searchParams;
  const raw = Array.isArray(params.rango) ? params.rango[0] : params.rango;
  const range: ReportRange = REPORT_RANGES.some((r) => r.value === raw)
    ? (raw as ReportRange)
    : "30";
  const { from, to } = rangeDates(range);
  const report = await getSalesReport(from, to);
  const t = report.totals;
  const methodTotal = report.by_payment_method.reduce(
    (s, m) => s + m.revenue_cents,
    0,
  );
  const topMax = Math.max(1, ...report.top_products.map((p) => p.units));

  return (
    <div className="grid gap-6">
      <nav
        aria-label="Período"
        className="-mx-4 flex gap-2 overflow-x-auto px-4"
      >
        {REPORT_RANGES.map((r) => (
          <Link
            key={r.value}
            href={`/admin/reportes?rango=${r.value}`}
            aria-current={r.value === range ? "page" : undefined}
            className={cn(
              "inline-flex min-h-10 shrink-0 items-center rounded-full border px-3.5 text-sm font-medium",
              r.value === range
                ? "border-primary bg-primary text-primary-foreground"
                : "hover:bg-accent",
            )}
          >
            {r.label}
          </Link>
        ))}
      </nav>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Facturado" value={formatArs(t.revenue_cents)} />
        <Stat
          label="Pedidos pagados"
          value={String(t.paid_orders)}
          detail={`de ${t.placed_orders} realizados`}
        />
        <Stat
          label="Ticket promedio"
          value={t.paid_orders > 0 ? formatArs(t.avg_ticket_cents) : "—"}
        />
        <Stat label="Unidades vendidas" value={String(t.units)} />
      </div>

      <Card title="Facturado por día">
        <SalesChart buckets={toBuckets(report.by_day)} />
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Por medio de pago">
          {report.by_payment_method.length === 0 ? (
            <Empty />
          ) : (
            <ul className="grid gap-3">
              {report.by_payment_method.map((m) => (
                <li key={m.method} className="grid gap-1">
                  <div className="flex justify-between gap-3 text-sm">
                    <span>
                      {PAYMENT_METHOD_LABEL[m.method as PaymentMethod] ??
                        m.method}
                    </span>
                    <span className="tabular-nums">
                      {formatArs(m.revenue_cents)} · {m.orders}{" "}
                      {m.orders === 1 ? "pedido" : "pedidos"}
                    </span>
                  </div>
                  <Meter value={m.revenue_cents} max={methodTotal} />
                </li>
              ))}
            </ul>
          )}
          {report.by_delivery_method.length > 0 ? (
            <p className="text-muted-foreground border-t pt-3 text-xs">
              {report.by_delivery_method
                .map(
                  (d) =>
                    `${DELIVERY_METHOD_LABEL[d.method as DeliveryMethod] ?? d.method}: ${d.orders}`,
                )
                .join(" · ")}
            </p>
          ) : null}
        </Card>

        <Card title="Más vendidos">
          {report.top_products.length === 0 ? (
            <Empty />
          ) : (
            <ol className="grid gap-3">
              {report.top_products.map((p, i) => (
                <li key={`${p.product_id}-${p.name}`} className="grid gap-1">
                  <div className="flex justify-between gap-3 text-sm">
                    <span className="min-w-0 truncate">
                      <span className="text-muted-foreground tabular-nums">
                        {i + 1}.{" "}
                      </span>
                      {p.product_id ? (
                        <Link
                          href={`/admin/productos/${p.product_id}`}
                          className="hover:underline"
                        >
                          {p.name}
                        </Link>
                      ) : (
                        p.name
                      )}
                    </span>
                    <span className="shrink-0 tabular-nums">
                      {p.units} u. · {formatArs(p.revenue_cents)}
                    </span>
                  </div>
                  <Meter value={p.units} max={topMax} />
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>

      <Card title="Pedidos que no se concretaron">
        <dl className="grid grid-cols-3 gap-3 text-sm">
          <Mini label="Cancelados" value={t.cancelled_orders} />
          <Mini label="Vencidos sin pago" value={t.expired_orders} />
          <Mini label="Reembolsados" value={t.refunded_orders} />
        </dl>
      </Card>
    </div>
  );
}

function Stat({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail?: string;
}) {
  return (
    <div className="bg-card grid gap-1 rounded-xl border p-4">
      <p className="text-muted-foreground text-sm">{label}</p>
      <p className="font-display text-2xl font-bold tabular-nums">{value}</p>
      {detail ? (
        <p className="text-muted-foreground text-xs">{detail}</p>
      ) : null}
    </div>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section
      aria-label={title}
      className="bg-card grid content-start gap-4 rounded-xl border p-4 sm:p-5"
    >
      <h2 className="text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

/** Proportion bar; the number is in the text next to it, never color alone. */
function Meter({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? (value / max) * 100 : 0;
  return (
    <div
      aria-hidden="true"
      className="bg-muted h-2 overflow-hidden rounded-full"
    >
      <div
        className="bg-primary h-full rounded-full"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

function Mini({ label, value }: { label: string; value: number }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="text-xl font-bold tabular-nums">{value}</dd>
    </div>
  );
}

function Empty() {
  return (
    <p className="text-muted-foreground text-sm">
      Sin ventas pagadas en este período.
    </p>
  );
}
