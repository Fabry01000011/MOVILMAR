import { Images } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Inicio" };

export default function AdminHomePage() {
  return (
    <section className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="text-3xl font-bold">Panel de administración</h1>
        <p className="text-muted-foreground">
          Métricas, pedidos e inventario se suman en el Sprint 2.
        </p>
      </div>
      <Link
        href="/admin/productos"
        className="bg-card flex max-w-sm items-start gap-3 rounded-xl border p-5 transition-shadow hover:shadow-md"
      >
        <Images className="text-primary mt-0.5 size-6" aria-hidden="true" />
        <span className="grid gap-1">
          <span className="font-semibold">Productos y fotos</span>
          <span className="text-muted-foreground text-sm">
            Revisá el catálogo y cargá las fotos de cada producto.
          </span>
        </span>
      </Link>
    </section>
  );
}
