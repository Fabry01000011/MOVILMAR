import { ArrowLeft, ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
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
      <Link
        href="/admin/productos"
        className="text-muted-foreground hover:text-foreground inline-flex w-fit items-center gap-1 text-sm"
      >
        <ArrowLeft className="size-4" aria-hidden="true" /> Productos
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="text-2xl font-bold">{product.name}</h1>
          <p className="text-muted-foreground text-sm">
            La primera foto es la portada del producto en el catálogo.
          </p>
        </div>
        {product.isActive ? (
          <Link
            href={`/producto/${product.slug}`}
            target="_blank"
            className="text-primary inline-flex items-center gap-1 text-sm font-medium hover:underline"
          >
            Ver en la tienda{" "}
            <ExternalLink className="size-4" aria-hidden="true" />
          </Link>
        ) : null}
      </div>
      <PhotoManager
        productId={product.id}
        productName={product.name}
        photos={product.photos}
      />
    </section>
  );
}
