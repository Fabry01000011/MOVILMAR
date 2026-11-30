import { MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import {
  CUSTOMERS_PAGE_SIZE,
  listCustomers,
} from "@/features/customers/queries";
import { whatsappLink } from "@/features/orders/whatsapp";
import { formatArs } from "@/lib/money";

export const metadata: Metadata = { title: "Clientes" };

const dateFormat = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "short",
  timeZone: "America/Argentina/Buenos_Aires",
});

export default function CustomersPage({
  searchParams,
}: PageProps<"/admin/clientes">) {
  return (
    <section className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="text-3xl font-bold">Clientes</h1>
        <p className="text-muted-foreground">
          Todas las personas que hicieron un pedido, con o sin cuenta. «Gastado»
          suma solo pedidos pagados.
        </p>
      </div>
      <Suspense
        fallback={<div className="bg-muted h-64 animate-pulse rounded-xl" />}
      >
        <Customers searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

function one(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

async function Customers({
  searchParams,
}: {
  searchParams: PageProps<"/admin/clientes">["searchParams"];
}) {
  const params = await searchParams;
  const q = one(params.q).trim().slice(0, 80);
  const page = Math.max(
    1,
    Math.min(10_000, Number.parseInt(one(params.pagina), 10) || 1),
  );
  const { rows, total } = await listCustomers({ query: q, page: page - 1 });
  const pages = Math.max(1, Math.ceil(total / CUSTOMERS_PAGE_SIZE));

  const href = (n: number) => {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (n > 1) sp.set("pagina", String(n));
    const qs = sp.toString();
    return `/admin/clientes${qs ? `?${qs}` : ""}`;
  };

  return (
    <div className="grid gap-4">
      <form method="get" role="search" className="flex gap-2">
        <label className="flex-1">
          <span className="sr-only">Buscar clientes</span>
          <input
            type="search"
            name="q"
            defaultValue={q}
            maxLength={80}
            placeholder="Nombre, correo o teléfono"
            className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-10 w-full rounded-md border px-3 text-base outline-none focus-visible:ring-[3px] sm:text-sm"
          />
        </label>
        <Button type="submit" variant="outline">
          Buscar
        </Button>
      </form>

      {rows.length === 0 ? (
        <p className="text-muted-foreground rounded-xl border border-dashed p-8 text-center">
          {q
            ? "Nadie coincide con la búsqueda."
            : "Todavía no hay clientes: aparecen con su primer pedido."}
        </p>
      ) : (
        <ul className="bg-card grid divide-y rounded-xl border">
          {rows.map((c) => {
            const wa = whatsappLink(c.phone);
            return (
              <li key={c.email} className="flex items-center gap-3 p-3 sm:p-4">
                <div className="grid min-w-0 flex-1 gap-0.5">
                  <p className="truncate font-medium">
                    {c.name}
                    {c.hasAccount ? (
                      <span className="bg-primary/10 text-primary ml-2 rounded px-1.5 py-0.5 text-xs font-medium">
                        Con cuenta
                      </span>
                    ) : null}
                  </p>
                  <p className="text-muted-foreground truncate text-xs">
                    {c.email} · {c.phone}
                  </p>
                  <p className="text-muted-foreground text-xs">
                    {c.ordersCount} {c.ordersCount === 1 ? "pedido" : "pedidos"}{" "}
                    · gastado{" "}
                    <span className="text-foreground font-semibold">
                      {formatArs(c.spentCents)}
                    </span>{" "}
                    · último {dateFormat.format(new Date(c.lastOrderAt))}
                  </p>
                </div>
                <div className="flex shrink-0 gap-1">
                  {wa ? (
                    <Button asChild variant="ghost" size="icon">
                      <a
                        href={wa}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`WhatsApp a ${c.name}`}
                      >
                        <MessageCircle aria-hidden="true" />
                      </a>
                    </Button>
                  ) : null}
                  <Button asChild variant="outline" size="sm" className="h-10">
                    <Link
                      href={`/admin/pedidos?vista=todos&cliente=${encodeURIComponent(c.email)}`}
                    >
                      Pedidos
                    </Link>
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {pages > 1 ? (
        <nav
          aria-label="Paginación"
          className="flex items-center justify-between text-sm"
        >
          {page > 1 ? (
            <Link
              href={href(page - 1)}
              className="text-primary inline-flex min-h-11 items-center font-medium"
            >
              ← Anterior
            </Link>
          ) : (
            <span />
          )}
          <span className="text-muted-foreground">
            Página {page} de {pages}
          </span>
          {page < pages ? (
            <Link
              href={href(page + 1)}
              className="text-primary inline-flex min-h-11 items-center font-medium"
            >
              Siguiente →
            </Link>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </div>
  );
}
