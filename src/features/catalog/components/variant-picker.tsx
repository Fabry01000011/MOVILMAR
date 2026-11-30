"use client";

import { ShoppingCart } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  type VariantView,
  buildDimensions,
  findVariant,
  initialSelection,
  selectValue,
} from "../variants";
import { Price } from "./price";

const LOW_STOCK = 3;

export function VariantPicker({
  optionNames,
  variants,
}: {
  optionNames: string[];
  variants: VariantView[];
}) {
  const [selection, setSelection] = useState(() =>
    initialSelection(variants, optionNames.length),
  );
  const selected = findVariant(variants, selection);
  const dimensions = useMemo(
    () => buildDimensions(optionNames, variants, selection),
    [optionNames, variants, selection],
  );

  const available = selected?.available ?? 0;

  return (
    <div className="grid gap-5">
      {selected ? (
        <Price
          size="lg"
          amountCents={selected.salePriceCents ?? selected.priceCents}
          listPriceCents={selected.priceCents}
        />
      ) : null}

      {dimensions.map((dimension, dim) => (
        <fieldset key={dimension.name} className="grid gap-2">
          <legend className="mb-2 text-sm font-medium">
            {dimension.name}:{" "}
            <span className="font-semibold">
              {selection[dim] ?? "Elegí una opción"}
            </span>
          </legend>
          <div className="flex flex-wrap gap-2">
            {dimension.values.map((option) => {
              const isSelected = selection[dim] === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  disabled={!option.selectable}
                  aria-pressed={isSelected}
                  onClick={() =>
                    setSelection(
                      selectValue(variants, selection, dim, option.value),
                    )
                  }
                  className={cn(
                    "min-h-10 rounded-lg border px-3.5 text-sm font-medium transition-colors",
                    isSelected
                      ? "border-primary bg-primary/10 text-primary ring-primary ring-1"
                      : "hover:border-foreground/40",
                    !option.inStockWithSelection &&
                      option.selectable &&
                      !isSelected &&
                      "border-dashed",
                    !option.selectable &&
                      "text-muted-foreground cursor-not-allowed line-through opacity-50",
                  )}
                >
                  {option.value}
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}

      <p
        className={cn(
          "text-sm font-medium",
          available === 0
            ? "text-destructive"
            : available <= LOW_STOCK
              ? "text-sale"
              : "text-success",
        )}
        aria-live="polite"
      >
        {!selected
          ? "Esa combinación no está disponible."
          : available === 0
            ? "Sin stock por el momento."
            : available <= LOW_STOCK
              ? available === 1
                ? "¡Última unidad!"
                : `¡Últimas ${available} unidades!`
              : "En stock"}
      </p>

      {/* Cart arrives in Sprint 3 (days 15-16); the selected variant id is ready for it. */}
      <Button
        size="lg"
        disabled
        className="w-full sm:w-auto"
        data-variant-id={selected?.id}
      >
        <ShoppingCart aria-hidden="true" />
        Agregar al carrito
      </Button>
      <p className="text-muted-foreground -mt-3 text-xs">
        La compra online se habilita en los próximos días.
      </p>
    </div>
  );
}
