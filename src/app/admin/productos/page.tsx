import { Camera } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ProductImage } from "@/features/catalog/components/product-image";
import { listAdminProducts } from "@/features/catalog/admin/queries";

export const metadata: Metadata = { title: "Productos" };

export default async function AdminProductsPage() {
  const products = await listAdminProducts();
  const withoutPhotos = products.filter((p) => p.photoCount === 0).length;

  return (
    <section className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="text-3xl font-bold">Productos</h1>
        <p className="text-muted-foreground">
          {products.length} productos
          {withoutPhotos > 0 ? ` · ${withoutPhotos} sin fotos` : null}. La
          creación y edición de productos llega en el Sprint 2.
        </p>
      </div>

      {products.length === 0 ? (
        <p className="text-muted-foreground rounded-xl border border-dashed p-8 text-center">
          Todavía no hay productos cargados.
        </p>
      ) : (
        <ul className="bg-card grid divide-y rounded-xl border">
          {products.map((product) => (
            <li key={product.id} className="flex items-center gap-4 p-3">
              <ProductImage
                path={product.coverPath}
                alt={product.name}
                sizes="64px"
                className="w-16 shrink-0 rounded-lg"
              />
              <div className="grid min-w-0 flex-1 gap-0.5">
                <p className="truncate font-medium">{product.name}</p>
                <p className="text-muted-foreground text-sm">
                  {product.categoryName ?? "Sin categoría"} ·{" "}
                  {product.variantCount}{" "}
                  {product.variantCount === 1 ? "variante" : "variantes"} ·{" "}
                  <span
                    className={
                      product.photoCount === 0
                        ? "text-sale font-medium"
                        : undefined
                    }
                  >
                    {product.photoCount}{" "}
                    {product.photoCount === 1 ? "foto" : "fotos"}
                  </span>
                  {product.isActive ? null : " · Borrador"}
                </p>
              </div>
              <Link
                href={`/admin/productos/${product.id}/fotos`}
                className="hover:bg-accent inline-flex shrink-0 items-center gap-1.5 rounded-md border px-3 py-2 text-sm font-medium"
              >
                <Camera className="size-4" aria-hidden="true" />
                Fotos
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
