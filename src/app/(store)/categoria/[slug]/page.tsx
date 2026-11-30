import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import {
  CatalogResults,
  CategoryChips,
} from "@/features/catalog/components/catalog-view";
import { ProductGridSkeleton } from "@/features/catalog/components/product-card";
import { parseCatalogFilters } from "@/features/catalog/filters";
import { getCategories } from "@/features/catalog/queries";

async function findCategory(slug: string) {
  const categories = await getCategories();
  return { category: categories.find((c) => c.slug === slug), categories };
}

export async function generateMetadata({
  params,
}: PageProps<"/categoria/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const { category } = await findCategory(slug);
  if (!category) return { title: "Categoría no encontrada" };
  return {
    title: category.name,
    description:
      category.description ??
      `${category.name} en Movilmar, con retiro en CABA.`,
    alternates: { canonical: `/categoria/${category.slug}` },
  };
}

async function CategoryContent({
  params,
  searchParams,
}: PageProps<"/categoria/[slug]">) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const { category, categories } = await findCategory(slug);
  if (!category) notFound();

  const filters = { ...parseCatalogFilters(query), category: category.slug };
  const activeTopLevel = category.parentId
    ? (categories.find((c) => c.id === category.parentId)?.slug ?? null)
    : category.slug;

  return (
    <>
      <div className="grid gap-1">
        <h1 className="text-3xl font-extrabold">{category.name}</h1>
        {category.description ? (
          <p className="text-muted-foreground">{category.description}</p>
        ) : null}
      </div>
      <CategoryChips categories={categories} activeSlug={activeTopLevel} />
      <CatalogResults
        filters={filters}
        categories={categories}
        basePath={`/categoria/${category.slug}`}
        lockCategory
      />
    </>
  );
}

export default function CategoryPage(props: PageProps<"/categoria/[slug]">) {
  return (
    <section className="mx-auto grid max-w-6xl gap-6 px-4 py-8">
      <Suspense fallback={<ProductGridSkeleton />}>
        <CategoryContent {...props} />
      </Suspense>
    </section>
  );
}
