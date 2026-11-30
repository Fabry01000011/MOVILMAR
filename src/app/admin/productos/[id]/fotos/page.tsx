import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ProductHeader } from "@/features/catalog/admin/product-header";
import { PhotoManager } from "@/features/catalog/admin/photo-manager";
import { getAdminProductPhotos } from "@/features/catalog/admin/queries";

export const metadata: Metadata = { title: "Fotos del producto" };

export default async function ProductPhotosPage({
  params,
}: PageProps<"/admin/productos/[id]/fotos">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const product = await getAdminProductPhotos(id);
  if (!product) notFound();

  return (
    <section className="grid gap-6">
      <ProductHeader product={product} current="fotos" />
      <p className="text-muted-foreground text-sm">
        La primera foto es la portada del producto en el catálogo.
      </p>
      <PhotoManager
        productId={product.id}
        productName={product.name}
        photos={product.photos}
      />
    </section>
  );
}
