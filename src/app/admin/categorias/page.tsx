import type { Metadata } from "next";
import { CategoryManager } from "@/features/catalog/admin/category-manager";
import { listAdminCategories } from "@/features/catalog/admin/queries";

export const metadata: Metadata = { title: "Categorías" };

export default async function AdminCategoriesPage() {
  const categories = await listAdminCategories();
  return (
    <section className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="text-3xl font-bold">Categorías</h1>
        <p className="text-muted-foreground">
          Dos niveles: categorías principales y subcategorías. El orden de acá
          es el de la tienda.
        </p>
      </div>
      <CategoryManager categories={categories} />
    </section>
  );
}
