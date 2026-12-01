"use client";

import { useState } from "react";
import { formatArs } from "@/lib/money";
import { cn } from "@/lib/utils";
import { niceMax, type Bucket } from "../buckets";

/**
 * Revenue per day (or month): one series in the brand blue, so the title
 * names it and there is no legend. Bars are anchored to the baseline with
 * rounded data-ends and 2px gaps; gridlines are recessive. Each column is a
 * focusable hit target taller than its bar, with a tooltip on hover/focus.
 * The table below is the non-visual alternative.
 */
export function SalesChart({ buckets }: { buckets: Bucket[] }) {
  const [active, setActive] = useState<number | null>(null);
  const max = niceMax(Math.max(0, ...buckets.map((b) => b.revenueCents)));
  const ticks = [max, max / 2, 0];
  const empty = buckets.every((b) => b.revenueCents === 0);
  const labelEvery = Math.max(1, Math.ceil(buckets.length / 6));
  const current = active === null ? null : buckets[active];

  return (
    <figure className="grid gap-3">
      <div className="relative">
        <div className="grid grid-cols-[auto_1fr] gap-2">
          {/* Y axis */}
          <div className="text-muted-foreground flex h-48 flex-col justify-between text-right text-[11px] tabular-nums">
            {ticks.map((t) => (
              <span
                key={t}
                className="-translate-y-1/2 first:translate-y-0 last:translate-y-0"
              >
                {compactArs(t)}
              </span>
            ))}
          </div>
          <div className="relative h-48">
            {/* Gridlines */}
            {ticks.map((t, i) => (
              <div
                key={t}
                aria-hidden="true"
                className="border-border/60 absolute inset-x-0 border-t"
                style={{ top: `${(i / (ticks.length - 1)) * 100}%` }}
              />
            ))}
            {empty ? (
              <p className="text-muted-foreground absolute inset-0 grid place-items-center text-sm">
                Sin ventas pagadas en este período.
              </p>
            ) : null}
            <div
              className="absolute inset-0 flex items-end gap-[2px]"
              onMouseLeave={() => setActive(null)}
            >
              {buckets.map((b, i) => {
                const height = (b.revenueCents / max) * 100;
                return (
                  <button
                    key={b.key}
                    type="button"
                    className="group flex h-full min-w-0 flex-1 items-end outline-none"
                    onMouseEnter={() => setActive(i)}
                    onFocus={() => setActive(i)}
                    onBlur={() => setActive(null)}
                    aria-label={`${b.label}: ${formatArs(b.revenueCents)}, ${b.orders} ${b.orders === 1 ? "pedido" : "pedidos"}`}
                  >
                    <span
                      className={cn(
                        "bg-primary w-full rounded-t-[4px] transition-opacity",
                        active !== null && active !== i && "opacity-40",
                        "group-focus-visible:ring-ring group-focus-visible:ring-2",
                      )}
                      style={{
                        height:
                          b.revenueCents > 0 ? `max(${height}%, 2px)` : "0",
                      }}
                    />
                  </button>
                );
              })}
            </div>
            {current ? (
              <div
                role="status"
                className="bg-popover text-popover-foreground pointer-events-none absolute top-1 z-10 -translate-x-1/2 rounded-md border px-2.5 py-1.5 text-xs whitespace-nowrap shadow-md"
                // Kept inside the plot so it never covers the title or leaves the screen.
                style={{
                  left: `clamp(4.5rem, ${((active! + 0.5) / buckets.length) * 100}%, calc(100% - 4.5rem))`,
                }}
              >
                <p className="font-semibold">{current.label}</p>
                <p className="tabular-nums">
                  {formatArs(current.revenueCents)}
                </p>
                <p className="text-muted-foreground">
                  {current.orders} {current.orders === 1 ? "pedido" : "pedidos"}
                </p>
              </div>
            ) : null}
          </div>
          {/* X axis */}
          <span />
          <div className="text-muted-foreground flex text-[11px]">
            {buckets.map((b, i) => (
              <span
                key={b.key}
                className="min-w-0 flex-1 overflow-visible text-center whitespace-nowrap"
              >
                {i % labelEvery === 0 ? b.label : ""}
              </span>
            ))}
          </div>
        </div>
      </div>
      <details className="text-sm">
        <summary className="text-primary inline-flex min-h-11 cursor-pointer items-center font-medium">
          Ver como tabla
        </summary>
        <div className="max-h-72 overflow-y-auto rounded-lg border">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/50 text-muted-foreground sticky top-0 text-xs">
              <tr>
                <th className="px-3 py-2 font-medium">Período</th>
                <th className="px-3 py-2 text-right font-medium">Facturado</th>
                <th className="px-3 py-2 text-right font-medium">Pedidos</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {buckets.map((b) => (
                <tr key={b.key}>
                  <td className="px-3 py-1.5">{b.label}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">
                    {formatArs(b.revenueCents)}
                  </td>
                  <td className="px-3 py-1.5 text-right tabular-nums">
                    {b.orders}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

/** Axis labels: "$1,2 M", "$250 mil", "$0". */
function compactArs(cents: number): string {
  const pesos = cents / 100;
  if (pesos >= 1_000_000)
    return `$${(pesos / 1_000_000).toLocaleString("es-AR", { maximumFractionDigits: 1 })} M`;
  if (pesos >= 1_000)
    return `$${(pesos / 1_000).toLocaleString("es-AR", { maximumFractionDigits: 0 })} mil`;
  return `$${pesos.toLocaleString("es-AR", { maximumFractionDigits: 0 })}`;
}
