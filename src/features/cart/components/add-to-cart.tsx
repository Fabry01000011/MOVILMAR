"use client";

import { Check, Loader2, Minus, Plus, ShoppingCart } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { addToCart } from "../actions";

/** Quantity stepper + add button for the selected variant. */
export function AddToCart({
  variantId,
  available,
}: {
  variantId: string | null;
  available: number;
}) {
  const [quantity, setQuantity] = useState(1);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const [pending, startTransition] = useTransition();

  const max = Math.min(available, 99);
  const qty = Math.min(Math.max(1, quantity), Math.max(1, max));
  const disabled = !variantId || available === 0 || pending;

  function add() {
    if (!variantId) return;
    setResult(null);
    startTransition(async () => {
      const r = await addToCart({ variantId, quantity: qty });
      setResult(
        r.ok
          ? { ok: true, text: "Agregado al carrito." }
          : { ok: false, text: r.message },
      );
      if (r.ok) setQuantity(1);
    });
  }

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <div
          className="flex items-center rounded-lg border"
          role="group"
          aria-label="Cantidad"
        >
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Restar uno"
            disabled={disabled || qty <= 1}
            onClick={() => setQuantity(qty - 1)}
          >
            <Minus aria-hidden="true" />
          </Button>
          <span
            className="w-8 text-center font-semibold tabular-nums"
            aria-live="polite"
          >
            {qty}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Sumar uno"
            disabled={disabled || qty >= max}
            onClick={() => setQuantity(qty + 1)}
          >
            <Plus aria-hidden="true" />
          </Button>
        </div>
        <Button
          size="lg"
          className="flex-1 sm:flex-none"
          disabled={disabled}
          onClick={add}
        >
          {pending ? (
            <Loader2 className="animate-spin" aria-hidden="true" />
          ) : (
            <ShoppingCart aria-hidden="true" />
          )}
          Agregar al carrito
        </Button>
      </div>
      {result ? (
        <p
          role="status"
          className={
            result.ok
              ? "text-success flex items-center gap-2 text-sm font-medium"
              : "text-destructive text-sm"
          }
        >
          {result.ok ? <Check className="size-4" aria-hidden="true" /> : null}
          {result.text}
          {result.ok ? (
            <Link
              href="/carrito"
              className="text-primary ml-1 font-semibold underline-offset-2 hover:underline"
            >
              Ver carrito
            </Link>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}
