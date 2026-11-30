"use client";

import { History, Loader2, PackagePlus, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fieldErrors } from "@/features/catalog/admin/product-schema";
import { cn } from "@/lib/utils";
import { recordMovement } from "../actions";
import {
  MANUAL_ACTIONS,
  movementInputSchema,
  type ManualAction,
} from "../movement-schema";
import type { InventoryRow } from "../queries";

const FILTERS = [
  { value: "todos", label: "Todos" },
  { value: "bajo", label: "Stock bajo" },
  { value: "sin-stock", label: "Sin stock" },
] as const;
type Filter = (typeof FILTERS)[number]["value"];

const isLow = (r: InventoryRow) => r.available <= r.threshold;
const fold = (t: string) =>
  t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function InventoryTable({
  rows,
  initialFilter,
}: {
  rows: InventoryRow[];
  initialFilter: Filter;
}) {
  const [filter, setFilter] = useState<Filter>(initialFilter);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  const counts = useMemo(
    () => ({
      todos: rows.length,
      bajo: rows.filter(isLow).length,
      "sin-stock": rows.filter((r) => r.available <= 0).length,
    }),
    [rows],
  );

  const visible = useMemo(() => {
    const needle = fold(query.trim());
    return rows.filter(
      (r) =>
        (filter === "todos" ||
          (filter === "bajo" ? isLow(r) : r.available <= 0)) &&
        (!needle ||
          fold(`${r.productName} ${r.variantLabel} ${r.sku}`).includes(needle)),
    );
  }, [rows, filter, query]);

  return (
    <div className="grid gap-4">
      <label className="relative">
        <span className="sr-only">Buscar en el inventario</span>
        <Search
          className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
          aria-hidden="true"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Producto, variante o SKU"
          className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-10 w-full rounded-md border pr-3 pl-9 text-base outline-none focus-visible:ring-[3px] sm:text-sm"
        />
      </label>

      <div
        role="group"
        aria-label="Filtrar"
        className="-mx-4 flex gap-2 overflow-x-auto px-4"
      >
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            aria-pressed={filter === f.value}
            onClick={() => setFilter(f.value)}
            className={cn(
              "inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium",
              filter === f.value
                ? "border-primary bg-primary text-primary-foreground"
                : "hover:bg-accent",
            )}
          >
            {f.label}
            <span className="tabular-nums opacity-70">{counts[f.value]}</span>
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <p className="text-muted-foreground rounded-xl border border-dashed p-8 text-center">
          {rows.length === 0
            ? "Todavía no hay variantes cargadas."
            : "Nada coincide con la búsqueda."}
        </p>
      ) : (
        <ul className="bg-card grid divide-y rounded-xl border">
          {visible.map((r) => (
            <li key={r.variantId} className="grid gap-3 p-3">
              <div className="flex items-center gap-3">
                <div className="grid min-w-0 flex-1 gap-0.5">
                  <Link
                    href={`/admin/productos/${r.productId}`}
                    className="truncate font-medium hover:underline"
                  >
                    {r.productName}
                  </Link>
                  <p className="text-muted-foreground flex flex-wrap items-center gap-x-2 text-xs">
                    {r.variantLabel ? (
                      <span className="text-foreground font-semibold">
                        {r.variantLabel}
                      </span>
                    ) : null}
                    <span className="font-mono">{r.sku}</span>
                    {r.reserved > 0 ? (
                      <span>{r.reserved} reservadas</span>
                    ) : null}
                    {!r.productActive || !r.variantActive ? (
                      <span className="bg-muted text-foreground rounded px-1.5 py-0.5 font-medium">
                        Oculto
                      </span>
                    ) : null}
                  </p>
                </div>
                <div className="grid shrink-0 justify-items-end">
                  <span
                    className={cn(
                      "font-display text-xl font-bold tabular-nums",
                      r.available <= 0
                        ? "text-destructive"
                        : isLow(r)
                          ? "text-sale"
                          : undefined,
                    )}
                  >
                    {r.available}
                  </span>
                  <span className="text-muted-foreground text-[11px]">
                    disponibles
                  </span>
                </div>
                <Button
                  variant={open === r.variantId ? "secondary" : "outline"}
                  size="icon"
                  className="shrink-0 sm:w-auto sm:px-3"
                  aria-expanded={open === r.variantId}
                  aria-label={`Registrar movimiento de ${r.sku}`}
                  onClick={() =>
                    setOpen(open === r.variantId ? null : r.variantId)
                  }
                >
                  <PackagePlus aria-hidden="true" />
                  <span className="hidden sm:inline">Movimiento</span>
                </Button>
              </div>
              {open === r.variantId ? (
                <MovementForm row={r} onDone={() => setOpen(null)} />
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function MovementForm({
  row,
  onDone,
}: {
  row: InventoryRow;
  onDone: () => void;
}) {
  const router = useRouter();
  const id = useId();
  const [action, setAction] = useState<ManualAction>("restock");
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const n = /^\d+$/.test(quantity) ? Number(quantity) : null;
  const preview =
    n === null
      ? null
      : action === "restock"
        ? row.onHand + n
        : action === "count"
          ? n
          : row.onHand - n;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const input = { variantId: row.variantId, action, quantity, reason };
    const local = movementInputSchema.safeParse(input);
    if (!local.success) {
      setErrors(fieldErrors(local.error));
      return;
    }
    setErrors({});
    setMessage(null);
    startTransition(async () => {
      const result = await recordMovement(input);
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        setMessage(result.message);
        return;
      }
      onDone();
      router.refresh();
    });
  }

  const selected = MANUAL_ACTIONS.find((a) => a.value === action)!;

  return (
    <form
      onSubmit={submit}
      noValidate
      className="bg-background grid gap-4 rounded-lg border p-3 sm:p-4"
    >
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">¿Qué pasó?</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {MANUAL_ACTIONS.map((a) => (
            <label
              key={a.value}
              className={cn(
                "flex min-h-11 cursor-pointer items-center justify-center rounded-lg border px-2 text-center text-sm font-medium",
                action === a.value
                  ? "border-primary bg-primary/10 text-primary"
                  : "hover:bg-accent",
              )}
            >
              <input
                type="radio"
                name={`${id}-action`}
                value={a.value}
                checked={action === a.value}
                onChange={() => setAction(a.value)}
                className="sr-only"
              />
              {a.label}
            </label>
          ))}
        </div>
        <p className="text-muted-foreground text-xs">{selected.hint}</p>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
        <div className="grid content-start gap-1.5">
          <Label htmlFor={`${id}-qty`}>
            {action === "count" ? "Hay en total" : "Cantidad"}
          </Label>
          <Input
            id={`${id}-qty`}
            value={quantity}
            inputMode="numeric"
            autoFocus
            onChange={(e) => setQuantity(e.target.value)}
            aria-invalid={errors.quantity ? true : undefined}
            aria-describedby={errors.quantity ? `${id}-qty-error` : undefined}
          />
          {errors.quantity ? (
            <p id={`${id}-qty-error`} className="text-destructive text-sm">
              {errors.quantity}
            </p>
          ) : null}
        </div>
        <div className="grid content-start gap-1.5">
          <Label htmlFor={`${id}-reason`}>
            Motivo{" "}
            {action === "loss" ? (
              ""
            ) : (
              <span className="text-muted-foreground font-normal">
                (opcional)
              </span>
            )}
          </Label>
          <Input
            id={`${id}-reason`}
            value={reason}
            maxLength={300}
            placeholder={
              action === "restock" ? "Ej.: proveedor, remito 0012" : undefined
            }
            onChange={(e) => setReason(e.target.value)}
            aria-invalid={errors.reason ? true : undefined}
            aria-describedby={errors.reason ? `${id}-reason-error` : undefined}
          />
          {errors.reason ? (
            <p id={`${id}-reason-error`} className="text-destructive text-sm">
              {errors.reason}
            </p>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? (
            <Loader2 className="animate-spin" aria-hidden="true" />
          ) : null}
          Registrar
        </Button>
        <p className="text-muted-foreground text-sm" aria-live="polite">
          Stock:{" "}
          <span className="text-foreground font-semibold tabular-nums">
            {row.onHand}
          </span>
          {preview !== null && preview !== row.onHand ? (
            <>
              {" "}
              →{" "}
              <span
                className={cn(
                  "font-semibold tabular-nums",
                  preview < 0 ? "text-destructive" : "text-foreground",
                )}
              >
                {preview}
              </span>
            </>
          ) : null}
        </p>
        <Link
          href={`/admin/inventario/movimientos?variante=${row.variantId}`}
          className="text-primary ml-auto inline-flex min-h-11 items-center gap-1 text-sm font-medium hover:underline"
        >
          <History className="size-4" aria-hidden="true" /> Historial
        </Link>
      </div>
      {message ? (
        <p role="alert" className="text-destructive text-sm">
          {message}
        </p>
      ) : null}
    </form>
  );
}
