import type { Metadata } from "next";

export const metadata: Metadata = { title: "Inicio" };

export default function AdminHomePage() {
  return (
    <section className="grid gap-2">
      <h1 className="text-3xl font-bold">Panel de administración</h1>
      <p className="text-muted-foreground">
        Acceso verificado. Los módulos de productos, inventario y pedidos se
        suman en el Sprint 2.
      </p>
    </section>
  );
}
