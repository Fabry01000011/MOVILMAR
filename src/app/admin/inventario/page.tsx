import { History } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { InventoryTable } from "@/features/inventory/components/inventory-table";
import { listInventory } from "@/features/inventory/queries";

export const metadata: Metadata = { title: "Inventario" };

export default function InventoryPage({
  searchParams,
}: PageProps<"/admin/inventario">) {
  return (
    <section className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="text-3xl font-bold">Inventario</h1>
          <p className="text-muted-foreground">
            Disponible = en el local menos lo reservado por pedidos sin cerrar.
          </p>
        </div>
        <Link
          href="/admin/inventario/movimientos"
          className="text-primary inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold hover:underline"
        >
          <History className="size-4" aria-hidden="true" /> Ver movimientos
        </Link>
      </div>
      <Suspense
        fallback={<div className="bg-muted h-64 animate-pulse rounded-xl" />}
      >
        <Inventory searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function Inventory({
  searchParams,
}: {
  searchParams: PageProps<"/admin/inventario">["searchParams"];
}) {
  const [params, rows] = await Promise.all([searchParams, listInventory()]);
  const filter =
    params.filtro === "bajo" || params.filtro === "sin-stock"
      ? params.filtro
      : "todos";
  return <InventoryTable rows={rows} initialFilter={filter} />;
}
