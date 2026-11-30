import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ProductForm } from "@/features/catalog/admin/product-form";
import {
  categoryChoices,
  EMPTY_PRODUCT,
} from "@/features/catalog/admin/product-form-data";
import { listAdminCategoryOptions } from "@/features/catalog/admin/queries";

export const metadata: Metadata = { title: "Nuevo producto" };

export default async function NewProductPage() {
  const categories = await listAdminCategoryOptions();
  return (
    <section className="grid gap-6">
      <div className="grid gap-2">
        <Link
          href="/admin/productos"
          className="text-muted-foreground hover:text-foreground inline-flex min-h-11 w-fit items-center gap-1 text-sm"
        >
          <ArrowLeft className="size-4" aria-hidden="true" /> Productos
        </Link>
        <h1 className="text-2xl font-bold">Nuevo producto</h1>
        <p className="text-muted-foreground text-sm">
          Se crea oculto por defecto. Después de guardarlo vas a poder cargar
          las fotos.
        </p>
      </div>
      <ProductForm
        initial={EMPTY_PRODUCT}
        categories={categoryChoices(categories)}
      />
    </section>
  );
}
