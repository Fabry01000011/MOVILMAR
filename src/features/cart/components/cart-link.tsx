import { ShoppingBag } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { getCartCount } from "../queries";

/** Header cart button. Reads cookies, so it renders inside <Suspense>. */
export async function CartLink() {
  const count = await getCartCount();
  return <CartLinkView count={count} />;
}

export function CartLinkView({ count }: { count: number }) {
  return (
    <Button asChild variant="ghost" size="icon" className="relative">
      <Link
        href="/carrito"
        aria-label={
          count > 0
            ? `Carrito, ${count} ${count === 1 ? "unidad" : "unidades"}`
            : "Carrito"
        }
      >
        <ShoppingBag className="size-5" />
        {count > 0 ? (
          <span
            aria-hidden="true"
            className="bg-primary text-primary-foreground absolute -top-0.5 -right-0.5 grid min-w-5 place-items-center rounded-full px-1 text-[11px] leading-5 font-bold tabular-nums"
          >
            {count > 99 ? "99+" : count}
          </span>
        ) : null}
      </Link>
    </Button>
  );
}
