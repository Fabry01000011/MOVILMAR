import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import { MOVEMENT_LABELS } from "@/features/inventory/movement-schema";
import { listMovements } from "@/features/inventory/queries";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Movimientos de stock" };

const dateFormat = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Argentina/Buenos_Aires",
});

export default function MovementsPage({
  searchParams,
}: PageProps<"/admin/inventario/movimientos">) {
  return (
    <section className="grid gap-6">
      <div className="grid gap-2">
        <Link
          href="/admin/inventario"
          className="text-muted-foreground hover:text-foreground inline-flex min-h-11 w-fit items-center gap-1 text-sm"
        >
          <ArrowLeft className="size-4" aria-hidden="true" /> Inventario
        </Link>
        <h1 className="text-3xl font-bold">Movimientos de stock</h1>
        <p className="text-muted-foreground text-sm">
          Historial completo y sin borrados: cada cambio de stock queda acá.
        </p>
      </div>
      <Suspense
        fallback={<div className="bg-muted h-64 animate-pulse rounded-xl" />}
      >
        <Movements searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

function one(v: string | string[] | undefined) {
  return Array.isArray(v) ? v[0] : v;
}

async function Movements({
  searchParams,
}: {
  searchParams: PageProps<"/admin/inventario/movimientos">["searchParams"];
}) {
  const params = await searchParams;
  const variant = z.uuid().safeParse(one(params.variante));
  const variantId = variant.success ? variant.data : undefined;
  const pageNumber = Math.max(
    1,
    Math.min(10_000, Number.parseInt(one(params.pagina) ?? "1", 10) || 1),
  );
  const { rows, hasMore } = await listMovements({
    variantId,
    page: pageNumber - 1,
  });

  const pageHref = (n: number) => {
    const sp = new URLSearchParams();
    if (variantId) sp.set("variante", variantId);
    if (n > 1) sp.set("pagina", String(n));
    const qs = sp.toString();
    return `/admin/inventario/movimientos${qs ? `?${qs}` : ""}`;
  };

  return (
    <div className="grid gap-4">
      {variantId ? (
        <p className="text-sm">
          Mostrando una sola variante
          {rows[0] ? (
            <>
              : <span className="font-semibold">{rows[0].productName}</span>
              {rows[0].variantLabel ? ` · ${rows[0].variantLabel}` : null}
            </>
          ) : null}
          .{" "}
          <Link
            href="/admin/inventario/movimientos"
            className="text-primary font-medium hover:underline"
          >
            Ver todas
          </Link>
        </p>
      ) : null}

      {rows.length === 0 ? (
        <p className="text-muted-foreground rounded-xl border border-dashed p-8 text-center">
          Todavía no hay movimientos.
        </p>
      ) : (
        <ul className="bg-card grid divide-y rounded-xl border">
          {rows.map((m) => (
            <li key={m.id} className="flex items-start gap-3 p-3">
              <span
                className={cn(
                  "mt-0.5 min-w-12 rounded-md px-2 py-1 text-center text-sm font-bold tabular-nums",
                  m.delta > 0
                    ? "bg-success/15 text-success"
                    : "bg-destructive/10 text-destructive",
                )}
              >
                {m.delta > 0 ? `+${m.delta}` : m.delta}
              </span>
              <div className="grid min-w-0 flex-1 gap-0.5">
                <p className="truncate text-sm font-medium">
                  {m.productName}
                  {m.variantLabel ? (
                    <span className="text-muted-foreground">
                      {" "}
                      · {m.variantLabel}
                    </span>
                  ) : null}
                </p>
                <p className="text-muted-foreground text-xs">
                  {MOVEMENT_LABELS[m.type]} · {m.before} → {m.after} ·{" "}
                  {m.actorName}
                  {m.referenceType === "order" && m.referenceId
                    ? ` · pedido ${m.referenceId}`
                    : null}
                </p>
                {m.reason ? <p className="text-sm">{m.reason}</p> : null}
              </div>
              <time
                dateTime={m.createdAt}
                className="text-muted-foreground shrink-0 text-xs tabular-nums"
              >
                {dateFormat.format(new Date(m.createdAt))}
              </time>
            </li>
          ))}
        </ul>
      )}

      {pageNumber > 1 || hasMore ? (
        <nav aria-label="Paginación" className="flex justify-between gap-3">
          {pageNumber > 1 ? (
            <Link
              href={pageHref(pageNumber - 1)}
              className="text-primary inline-flex min-h-11 items-center text-sm font-medium"
            >
              ← Más nuevos
            </Link>
          ) : (
            <span />
          )}
          {hasMore ? (
            <Link
              href={pageHref(pageNumber + 1)}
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
