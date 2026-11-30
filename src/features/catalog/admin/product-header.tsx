import { ArrowLeft, ExternalLink } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

/** Title + tabs shared by the product editor pages. */
export function ProductHeader({
  product,
  current,
}: {
  product: { id: string; name: string; slug: string; isActive: boolean };
  current: "datos" | "fotos";
}) {
  const tabs = [
    {
      key: "datos",
      label: "Datos y variantes",
      href: `/admin/productos/${product.id}`,
    },
    {
      key: "fotos",
      label: "Fotos",
      href: `/admin/productos/${product.id}/fotos`,
    },
  ] as const;

  return (
    <div className="grid gap-4">
      <Link
        href="/admin/productos"
        className="text-muted-foreground hover:text-foreground inline-flex min-h-11 w-fit items-center gap-1 text-sm"
      >
        <ArrowLeft className="size-4" aria-hidden="true" /> Productos
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold">{product.name}</h1>
          <span
            className={cn(
              "rounded-full px-2.5 py-0.5 text-xs font-semibold",
              product.isActive
                ? "bg-success/15 text-success"
                : "bg-muted text-muted-foreground",
            )}
          >
            {product.isActive ? "Publicado" : "Oculto"}
          </span>
        </div>
        {product.isActive ? (
          <Link
            href={`/producto/${product.slug}`}
            target="_blank"
            className="text-primary inline-flex min-h-11 items-center gap-1 text-sm font-medium hover:underline"
          >
            Ver en la tienda{" "}
            <ExternalLink className="size-4" aria-hidden="true" />
          </Link>
        ) : null}
      </div>
      <nav aria-label="Secciones del producto" className="flex gap-1 border-b">
        {tabs.map((tab) => (
          <Link
            key={tab.key}
            href={tab.href}
            aria-current={tab.key === current ? "page" : undefined}
            className={cn(
              "-mb-px inline-flex min-h-11 items-center border-b-2 px-3 text-sm font-medium",
              tab.key === current
                ? "border-primary text-primary"
                : "text-muted-foreground hover:text-foreground border-transparent",
            )}
          >
            {tab.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
