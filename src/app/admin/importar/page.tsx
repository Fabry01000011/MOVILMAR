import type { Metadata } from "next";
import { ImportWizard } from "@/features/catalog/import/import-wizard";

export const metadata: Metadata = { title: "Importar catálogo" };

export default function ImportPage() {
  return (
    <section className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="text-3xl font-bold">Importar catálogo</h1>
        <p className="text-muted-foreground">
          Cargá o actualizá muchos productos de una vez con una planilla.
        </p>
      </div>
      <ImportWizard />
    </section>
  );
}
