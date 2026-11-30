import { formatArs } from "@/lib/money";
import { cn } from "@/lib/utils";

type PriceProps = {
  /** Price actually charged (sale price when there is one). */
  amountCents: number;
  /** List price; rendered struck through when higher than `amountCents`. */
  listPriceCents?: number;
  /** Prefix "Desde" for products whose variants have different prices. */
  isFrom?: boolean;
  size?: "md" | "lg";
  className?: string;
};

export function Price({
  amountCents,
  listPriceCents,
  isFrom,
  size = "md",
  className,
}: PriceProps) {
  const onSale = listPriceCents !== undefined && listPriceCents > amountCents;
  const discount = onSale
    ? Math.round((1 - amountCents / listPriceCents) * 100)
    : 0;

  return (
    <div
      className={cn(
        "flex flex-wrap items-baseline gap-x-2 gap-y-0.5",
        className,
      )}
    >
      {isFrom ? (
        <span className="text-muted-foreground text-xs">Desde</span>
      ) : null}
      <span
        className={cn(
          "font-display font-bold tracking-tight",
          size === "lg" ? "text-3xl" : "text-lg",
          onSale && "text-sale",
        )}
      >
        {formatArs(amountCents)}
      </span>
      {onSale ? (
        <>
          <span className="text-muted-foreground text-sm line-through">
            <span className="sr-only">Precio anterior: </span>
            {formatArs(listPriceCents)}
          </span>
          {discount > 0 ? (
            <span className="bg-sale text-sale-foreground rounded px-1.5 py-0.5 text-xs font-bold">
              -{discount}%
            </span>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
