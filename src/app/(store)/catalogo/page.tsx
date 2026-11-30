import type { Metadata } from "next";
import { Suspense } from "react";
import {
  CatalogResults,
  CategoryChips,
} from "@/features/catalog/components/catalog-view";
import { ProductGridSkeleton } from "@/features/catalog/components/product-card";
import { parseCatalogFilters } from "@/features/catalog/filters";
import { getCategories } from "@/features/catalog/queries";

export const metadata: Metadata = {
  title: "Catálogo",
  description:
    "Todos los productos de Movilmar: tecnología, accesorios y más, con retiro en CABA.",
  alternates: { canonical: "/catalogo" },
};

async function CatalogContent({ searchParams }: PageProps<"/catalogo">) {
  // Read request data first: it makes this subtree dynamic, so the build's
  // prerender stops here instead of querying the database. Categories are
  // cached, so awaiting them afterwards costs no extra round trip.
  const filters = parseCatalogFilters(await searchParams);
  const categories = await getCategories();

  return (
    <>
      <CategoryChips categories={categories} activeSlug={filters.category} />
      <CatalogResults
        filters={filters}
        categories={categories}
        basePath="/catalogo"
      />
    </>
  );
}

export default function CatalogPage(props: PageProps<"/catalogo">) {
  return (
    <section className="mx-auto grid max-w-6xl gap-6 px-4 py-8">
      <h1 className="text-3xl font-extrabold">Catálogo</h1>
      <Suspense fallback={<ProductGridSkeleton />}>
        <CatalogContent {...props} />
      </Suspense>
    </section>
  );
}
