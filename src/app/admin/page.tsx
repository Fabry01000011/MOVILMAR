import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  Camera,
  ClipboardList,
  EyeOff,
  Package,
  ShieldAlert,
  type LucideIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import {
  getDashboardSummary,
  type DashboardSummary,
} from "@/features/admin/dashboard";
import { checkoutOptions } from "@/features/checkout/options";
import { getStoreSettings } from "@/features/settings/queries";
import { formatArs } from "@/lib/money";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Inicio" };

export default function AdminHomePage() {
  return (
    <section className="grid gap-8">
      <div className="grid gap-1">
        <h1 className="text-3xl font-bold">Inicio</h1>
        <p className="text-muted-foreground">
          Lo que necesita tu atención hoy.
        </p>
      </div>
      <Suspense fallback={null}>
        <CheckoutReadiness />
      </Suspense>
      <Suspense fallback={<DashboardSkeleton />}>
        <Dashboard />
      </Suspense>
    </section>
  );
}

/** What the store still needs before customers can pay or receive orders. */
async function CheckoutReadiness() {
  // Per request: it reflects the current settings, never a build-time copy.
  await connection();
  const settings = await getStoreSettings().catch(() => null);
  if (!settings) return null; // the dashboard below still renders
  const options = checkoutOptions(settings);
  if (options.missing.length === 0) return null;
  const closed = options.payment.length === 0 || options.delivery.length === 0;
  return (
    <div
      role="status"
      className="border-sale/40 bg-sale/5 grid gap-2 rounded-xl border p-4 text-sm"
    >
      <p className="flex items-center gap-2 font-semibold">
        <AlertTriangle className="text-sale size-4" aria-hidden="true" />
        {closed
          ? "La compra online todavía no está habilitada para tus clientes."
          : "Hay medios de pago o entrega activados que todavía no funcionan."}
      </p>
      <ul className="grid gap-1 pl-6">
        {options.missing.map((m) => (
          <li key={m} className="list-disc">
            {m}
          </li>
        ))}
      </ul>
      <Link
        href="/admin/configuracion"
        className="text-primary inline-flex min-h-11 w-fit items-center gap-1 font-medium hover:underline"
      >
        Ir a Configuración <ArrowRight className="size-4" aria-hidden="true" />
      </Link>
    </div>
  );
}

async function Dashboard() {
  const s = await getDashboardSummary();
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Ventas de hoy"
          value={formatArs(s.sales_today.total_cents)}
          detail={pedidos(s.sales_today.orders, "pagado")}
        />
        <Stat
          label="Últimos 7 días"
          value={formatArs(s.sales_7d.total_cents)}
          detail={pedidos(s.sales_7d.orders, "pagado")}
        />
        <Stat
          label="Pedidos abiertos"
          value={String(s.orders_open)}
          detail={`${s.orders_to_prepare} para preparar`}
        />
        <Stat
          label="Productos publicados"
          value={String(s.products_active)}
          detail={
            s.products_hidden > 0
              ? `${s.products_hidden} ocultos`
              : "Ninguno oculto"
          }
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <LowStock summary={s} />
        <Attention summary={s} />
      </div>
    </>
  );
}

function pedidos(n: number, adjective: string) {
  return n === 1 ? `1 pedido ${adjective}` : `${n} pedidos ${adjective}s`;
}

function Stat({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <div className="bg-card grid gap-1 rounded-xl border p-4">
      <p className="text-muted-foreground text-sm">{label}</p>
      <p className="font-display text-2xl font-bold tabular-nums">{value}</p>
      <p className="text-muted-foreground text-xs">{detail}</p>
    </div>
  );
}

function LowStock({ summary }: { summary: DashboardSummary }) {
  const { low_stock: items, low_stock_count: total } = summary;
  return (
    <section
      aria-labelledby="low-stock-heading"
      className="bg-card grid content-start gap-4 rounded-xl border p-5"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id="low-stock-heading" className="text-lg font-bold">
          Stock bajo
        </h2>
        {total > 0 ? (
          <span className="bg-sale/10 text-sale rounded-full px-2.5 py-0.5 text-xs font-semibold">
            {total} {total === 1 ? "variante" : "variantes"}
          </span>
        ) : null}
      </div>
      {items.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          Todas las variantes publicadas están por encima de su mínimo.
        </p>
      ) : (
        <ul className="grid divide-y">
          {items.map((item) => (
            <li
              key={item.variant_id}
              className="flex items-center justify-between gap-4 py-2.5"
            >
              <div className="grid min-w-0 gap-0.5">
                <p className="truncate text-sm font-medium">
                  {item.product_name}
                  {item.variant_label ? (
                    <span className="text-muted-foreground">
                      {" "}
                      · {item.variant_label}
                    </span>
                  ) : null}
                </p>
                <p className="text-muted-foreground font-mono text-xs">
                  {item.sku}
                </p>
              </div>
              <span
                className={cn(
                  "shrink-0 rounded-md px-2 py-1 text-xs font-semibold tabular-nums",
                  item.available <= 0
                    ? "bg-destructive/10 text-destructive"
                    : "bg-sale/10 text-sale",
                )}
              >
                {item.available <= 0 ? "Sin stock" : `Quedan ${item.available}`}
              </span>
            </li>
          ))}
        </ul>
      )}
      {total > items.length ? (
        <p className="text-muted-foreground text-xs">
          Mostrando las {items.length} más urgentes de {total}.
        </p>
      ) : null}
      <Link
        href="/admin/inventario?filtro=bajo"
        className="text-primary inline-flex min-h-11 w-fit items-center gap-1.5 text-sm font-semibold hover:underline"
      >
        Reponer en Inventario
        <ArrowRight className="size-4" aria-hidden="true" />
      </Link>
    </section>
  );
}

function Attention({ summary: s }: { summary: DashboardSummary }) {
  const rows: {
    icon: LucideIcon;
    label: string;
    count: number;
    href?: string;
  }[] = [
    {
      icon: Banknote,
      label: "Transferencias por confirmar",
      count: s.transfers_to_confirm,
      href: "/admin/pedidos?vista=cobrar",
    },
    {
      icon: ShieldAlert,
      label: "Pedidos para revisar",
      count: s.orders_need_review,
      href: "/admin/pedidos?vista=revisar",
    },
    {
      icon: ClipboardList,
      label: "Pedidos para preparar",
      count: s.orders_to_prepare,
      href: "/admin/pedidos?vista=atender",
    },
    {
      icon: Camera,
      label: "Productos sin fotos",
      count: s.products_without_photos,
      href: "/admin/productos?estado=sin-fotos",
    },
    {
      icon: EyeOff,
      label: "Productos ocultos",
      count: s.products_hidden,
      href: "/admin/productos?estado=ocultos",
    },
  ];

  return (
    <section
      aria-labelledby="attention-heading"
      className="bg-card grid content-start gap-3 rounded-xl border p-5"
    >
      <h2 id="attention-heading" className="text-lg font-bold">
        Pendientes
      </h2>
      <ul className="grid gap-1">
        {rows.map(({ icon: Icon, label, count, href }) => {
          const content = (
            <>
              <Icon
                className={cn(
                  "size-4 shrink-0",
                  count > 0 ? "text-primary" : "text-muted-foreground",
                )}
                aria-hidden="true"
              />
              <span className="flex-1">{label}</span>
              <span
                className={cn(
                  "min-w-7 rounded-full px-2 py-0.5 text-center text-xs font-semibold tabular-nums",
                  count > 0
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground",
                )}
              >
                {count}
              </span>
              {href ? (
                <ArrowRight
                  className="text-muted-foreground size-4"
                  aria-hidden="true"
                />
              ) : null}
            </>
          );
          const cls =
            "flex min-h-11 items-center gap-3 rounded-lg px-2 text-sm";
          return (
            <li key={label}>
              {href ? (
                <Link href={href} className={cn(cls, "hover:bg-accent")}>
                  {content}
                </Link>
              ) : (
                <div className={cls}>{content}</div>
              )}
            </li>
          );
        })}
      </ul>
      {s.products_active === 0 ? (
        <p className="text-muted-foreground flex items-start gap-2 text-xs">
          <AlertTriangle className="mt-0.5 size-3.5" aria-hidden="true" />
          La tienda no muestra productos hasta que publiques al menos uno.
        </p>
      ) : (
        <Link
          href="/admin/productos"
          className="text-primary inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold hover:underline"
        >
          <Package className="size-4" aria-hidden="true" />
          Ir a productos
        </Link>
      )}
    </section>
  );
}

function DashboardSkeleton() {
  return (
    <div className="grid gap-6" aria-busy="true" aria-label="Cargando métricas">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="bg-muted h-24 animate-pulse rounded-xl" />
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="bg-muted h-64 animate-pulse rounded-xl" />
        <div className="bg-muted h-64 animate-pulse rounded-xl" />
      </div>
    </div>
  );
}
