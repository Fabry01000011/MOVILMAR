import { Camera } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ProductForm } from "@/features/catalog/admin/product-form";
import {
  categoryChoices,
  stockByVariant,
  toFormInput,
} from "@/features/catalog/admin/product-form-data";
import { ProductHeader } from "@/features/catalog/admin/product-header";
import {
  getAdminProduct,
  listAdminCategoryOptions,
} from "@/features/catalog/admin/queries";

export const metadata: Metadata = { title: "Editar producto" };

export default async function EditProductPage({
  params,
}: PageProps<"/admin/productos/[id]">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const [product, categories] = await Promise.all([
    getAdminProduct(id),
    listAdminCategoryOptions(),
  ]);
  if (!product) notFound();

  return (
    <section className="grid gap-6">
      <ProductHeader product={product} current="datos" />
      {product.photoCount === 0 ? (
        <Link
          href={`/admin/productos/${product.id}/fotos`}
          className="bg-sale/10 text-sale flex min-h-11 items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium"
        >
          <Camera className="size-4 shrink-0" aria-hidden="true" />
          Este producto no tiene fotos. Cargalas antes de publicarlo.
        </Link>
      ) : null}
      {/* Keyed by updatedAt: after each save the editor restarts from the saved data,
          so new variants pick up their ids and are never inserted twice. */}
      <ProductForm
        key={product.updatedAt}
        initial={toFormInput(product)}
        categories={categoryChoices(categories)}
        stockByVariantId={stockByVariant(product)}
      />
    </section>
  );
}
