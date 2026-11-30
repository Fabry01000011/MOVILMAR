"use client";

import { Loader2, Minus, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { ProductImage } from "@/features/catalog/components/product-image";
import { formatArs } from "@/lib/money";
import { cn } from "@/lib/utils";
import { updateCartQuantity } from "../actions";
import type { CartItemView } from "../queries";

const PROBLEM_TEXT: Record<
  NonNullable<CartItemView["problem"]>,
  (i: CartItemView) => string
> = {
  unavailable: () => "Ya no está disponible. Quitalo para continuar.",
  out_of_stock: () => "Se agotó. Quitalo para continuar.",
  not_enough: (i) =>
    `Solo quedan ${i.available}. Bajá la cantidad para continuar.`,
};

export function CartItems({ items }: { items: CartItemView[] }) {
  return (
    <ul className="bg-card grid divide-y rounded-xl border">
      {items.map((item) => (
        <CartRow key={item.variantId} item={item} />
      ))}
    </ul>
  );
}

function CartRow({ item }: { item: CartItemView }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function setQuantity(quantity: number) {
    setError(null);
    startTransition(async () => {
      const r = await updateCartQuantity({
        variantId: item.variantId,
        quantity,
      });
      if (!r.ok) setError(r.message);
    });
  }

  const label = `${item.productName}${item.variantLabel ? ` (${item.variantLabel})` : ""}`;
  return (
    <li className={cn("grid gap-2 p-3 sm:p-4", pending && "opacity-60")}>
      <div className="flex gap-3">
        <Link href={`/producto/${item.productSlug}`} className="shrink-0">
          <ProductImage
            path={item.imagePath}
            alt={item.productName}
            sizes="80px"
            className="w-20 rounded-lg"
          />
        </Link>
        <div className="grid min-w-0 flex-1 content-start gap-1">
          <Link
            href={`/producto/${item.productSlug}`}
            className="line-clamp-2 font-medium hover:underline"
          >
            {item.productName}
          </Link>
          {item.variantLabel ? (
            <p className="text-muted-foreground text-sm">{item.variantLabel}</p>
          ) : null}
          <p className="text-sm tabular-nums">
            {formatArs(item.unitCents)}
            {item.listCents > item.unitCents ? (
              <span className="text-muted-foreground ml-1.5 text-xs line-through">
                {formatArs(item.listCents)}
              </span>
            ) : null}
          </p>
        </div>
        <p className="shrink-0 font-semibold tabular-nums">
          {formatArs(item.lineCents)}
        </p>
      </div>
      <div className="flex items-center justify-between gap-3">
        <div
          className="flex items-center rounded-lg border"
          role="group"
          aria-label={`Cantidad de ${label}`}
        >
          <Button
            variant="ghost"
            size="icon"
            aria-label="Restar uno"
            disabled={pending || item.quantity <= 1}
            onClick={() => setQuantity(item.quantity - 1)}
          >
            <Minus aria-hidden="true" />
          </Button>
          <span className="w-8 text-center font-semibold tabular-nums">
            {pending ? (
              <Loader2
                className="mx-auto size-4 animate-spin"
                aria-label="Actualizando"
              />
            ) : (
              item.quantity
            )}
          </span>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Sumar uno"
            disabled={pending || item.quantity >= Math.min(99, item.available)}
            onClick={() => setQuantity(item.quantity + 1)}
          >
            <Plus aria-hidden="true" />
          </Button>
        </div>
        <Button
          variant="ghost"
          className="text-muted-foreground hover:text-destructive"
          disabled={pending}
          onClick={() => setQuantity(0)}
          aria-label={`Quitar ${label}`}
        >
          <Trash2 aria-hidden="true" /> Quitar
        </Button>
      </div>
      {item.problem ? (
        <p
          role="alert"
          className="text-destructive flex flex-wrap items-center gap-2 text-sm"
        >
          {PROBLEM_TEXT[item.problem](item)}
          {item.problem === "not_enough" ? (
            <Button
              variant="link"
              className="text-destructive h-auto p-0"
              onClick={() => setQuantity(item.available)}
            >
              Dejar {item.available}
            </Button>
          ) : null}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}
    </li>
  );
}
