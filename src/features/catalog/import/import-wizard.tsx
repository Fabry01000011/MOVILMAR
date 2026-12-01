"use client";

import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileUp,
  Loader2,
  Upload,
} from "lucide-react";
import Link from "next/link";
import { useId, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { formatArs } from "@/lib/money";
import { exportCatalog, importCatalog, type ImportStats } from "./actions";
import { buildImportPlan, TEMPLATE, type ImportPlan } from "./catalog-import";
import { decodeCsv, parseCsv, toCsv } from "./csv";

const MAX_FILE_BYTES = 3 * 1024 * 1024;

/** Semicolon + BOM: what Excel in Spanish opens correctly with accents. */
function download(rows: string[][], filename: string) {
  const blob = new Blob(["﻿" + toCsv(rows, ";")], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function ImportWizard() {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [table, setTable] = useState<string[][] | null>(null);
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [stats, setStats] = useState<ImportStats | null>(null);
  const [importing, startImport] = useTransition();
  const [exporting, startExport] = useTransition();

  function reset() {
    setTable(null);
    setPlan(null);
    setProblem(null);
    setStats(null);
    setFileName(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  async function onFile(file: File | undefined) {
    reset();
    if (!file) return;
    setFileName(file.name);
    if (/\.xlsx?$/i.test(file.name)) {
      setProblem(
        "Ese es un archivo de Excel. Abrilo y usá «Guardar como» → «CSV (delimitado por comas)».",
      );
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setProblem("El archivo pesa más de 3 MB. Dividilo en partes más chicas.");
      return;
    }
    const rows = parseCsv(decodeCsv(await file.arrayBuffer()));
    setTable(rows);
    setPlan(buildImportPlan(rows));
  }

  function runImport() {
    if (!table) return;
    setProblem(null);
    startImport(async () => {
      const result = await importCatalog(table);
      if (result.ok) {
        setStats(result.stats);
        setPlan(null);
        setTable(null);
      } else {
        setProblem(result.message);
      }
    });
  }

  const variantCount =
    plan?.products.reduce((n, p) => n + p.variants.length, 0) ?? 0;
  const canImport =
    plan && plan.errors.length === 0 && plan.products.length > 0 && !importing;

  return (
    <div className="grid gap-6">
      <section
        aria-labelledby="step-1"
        className="bg-card grid gap-3 rounded-xl border p-4 sm:p-6"
      >
        <h2 id="step-1" className="text-lg font-bold">
          1. Prepará la planilla
        </h2>
        <p className="text-muted-foreground text-sm">
          Una fila por variante. Las filas con el mismo producto se agrupan.
          Obligatorias: <b>producto</b>, <b>sku</b> y <b>precio</b>. Una celda
          vacía significa «no cambiar»: volver a importar el mismo archivo
          actualiza los productos por SKU, no los duplica, y nunca borra nada.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              download(TEMPLATE, "plantilla-catalogo-movilmar.csv")
            }
          >
            <Download aria-hidden="true" /> Descargar plantilla
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={exporting}
            onClick={() =>
              startExport(async () => {
                const rows = await exportCatalog();
                const date = new Date().toISOString().slice(0, 10);
                download(rows, `catalogo-movilmar-${date}.csv`);
              })
            }
          >
            {exporting ? (
              <Loader2 className="animate-spin" aria-hidden="true" />
            ) : (
              <Download aria-hidden="true" />
            )}
            Descargar catálogo actual
          </Button>
        </div>
        <p className="text-muted-foreground text-xs">
          Tip: descargá el catálogo actual, cambiá precios o stock en Excel y
          volvé a subirlo. El stock que escribas reemplaza al actual (se
          registra como conteo en Inventario).
        </p>
      </section>

      <section
        aria-labelledby="step-2"
        className="bg-card grid gap-4 rounded-xl border p-4 sm:p-6"
      >
        <h2 id="step-2" className="text-lg font-bold">
          2. Subí el archivo y revisá
        </h2>
        <label
          htmlFor={inputId}
          className="hover:bg-accent/50 flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-4 text-center"
        >
          <FileUp className="text-primary size-6" aria-hidden="true" />
          <span className="text-sm font-medium">
            {fileName ?? "Elegí un archivo .csv"}
          </span>
          <span className="text-muted-foreground text-xs">
            Separado por comas o punto y coma, hasta 3000 filas
          </span>
        </label>
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          onChange={(e) => void onFile(e.target.files?.[0])}
        />

        {plan ? (
          <div className="grid gap-4">
            <p className="text-sm">
              <b>{plan.rowCount}</b> filas → <b>{plan.products.length}</b>{" "}
              productos con <b>{variantCount}</b> variantes válidas.
            </p>

            {plan.warnings.length > 0 ? (
              <ul className="text-muted-foreground grid gap-1 text-xs">
                {plan.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            ) : null}

            {plan.errors.length > 0 ? (
              <div
                role="alert"
                className="bg-destructive/10 grid gap-2 rounded-lg p-3 text-sm"
              >
                <p className="text-destructive flex items-center gap-2 font-semibold">
                  <AlertTriangle className="size-4" aria-hidden="true" />
                  {plan.errors.length}{" "}
                  {plan.errors.length === 1 ? "error" : "errores"}: corregilos
                  en la planilla y volvé a subirla. No se importa nada hasta que
                  no haya errores.
                </p>
                <ul className="grid max-h-64 gap-1 overflow-y-auto">
                  {plan.errors.slice(0, 100).map((e, i) => (
                    <li key={i}>
                      <span className="font-mono font-semibold">
                        Línea {e.line}:
                      </span>{" "}
                      {e.message}
                    </li>
                  ))}
                </ul>
                {plan.errors.length > 100 ? (
                  <p className="text-xs">…y {plan.errors.length - 100} más.</p>
                ) : null}
              </div>
            ) : null}

            {plan.products.length > 0 ? (
              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full min-w-[32rem] text-left text-sm">
                  <thead className="bg-muted/50 text-muted-foreground text-xs">
                    <tr>
                      <th className="px-3 py-2 font-medium">Producto</th>
                      <th className="px-3 py-2 font-medium">Categoría</th>
                      <th className="px-3 py-2 font-medium">Variantes</th>
                      <th className="px-3 py-2 font-medium">Precio</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {plan.products.slice(0, 50).map((p) => {
                      const prices = p.variants.map(
                        (v) => v.sale_price_ars_cents ?? v.price_ars_cents,
                      );
                      const min = Math.min(...prices);
                      const max = Math.max(...prices);
                      return (
                        <tr key={p.slug}>
                          <td className="px-3 py-2">
                            <span className="font-medium">{p.name}</span>
                            <span className="text-muted-foreground block text-xs">
                              /producto/{p.slug}
                            </span>
                          </td>
                          <td className="px-3 py-2">
                            {p.category
                              ? [p.category, p.subcategory]
                                  .filter(Boolean)
                                  .join(" › ")
                              : "—"}
                          </td>
                          <td className="px-3 py-2 tabular-nums">
                            {p.variants.length}
                          </td>
                          <td className="px-3 py-2 tabular-nums">
                            {min === max
                              ? formatArs(min)
                              : `${formatArs(min)} – ${formatArs(max)}`}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {plan.products.length > 50 ? (
                  <p className="text-muted-foreground border-t px-3 py-2 text-xs">
                    …y {plan.products.length - 50} productos más.
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </section>

      <section
        aria-labelledby="step-3"
        className="bg-card grid gap-3 rounded-xl border p-4 sm:p-6"
      >
        <h2 id="step-3" className="text-lg font-bold">
          3. Importá
        </h2>
        <p className="text-muted-foreground text-sm">
          Se guarda todo junto: si algo falla, no se cambia nada. Los productos
          nuevos quedan ocultos salvo que la planilla diga «publicado: si».
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" disabled={!canImport} onClick={runImport}>
            {importing ? (
              <Loader2 className="animate-spin" aria-hidden="true" />
            ) : (
              <Upload aria-hidden="true" />
            )}
            {plan && plan.products.length > 0
              ? `Importar ${plan.products.length} ${plan.products.length === 1 ? "producto" : "productos"}`
              : "Importar"}
          </Button>
          {table || stats || problem ? (
            <Button
              type="button"
              variant="ghost"
              onClick={reset}
              disabled={importing}
            >
              Empezar de nuevo
            </Button>
          ) : null}
        </div>
        {problem ? (
          <p role="alert" className="text-destructive text-sm">
            {problem}
          </p>
        ) : null}
        {stats ? (
          <div
            role="status"
            className="bg-success/10 grid gap-2 rounded-lg p-3 text-sm"
          >
            <p className="text-success flex items-center gap-2 font-semibold">
              <CheckCircle2 className="size-4" aria-hidden="true" /> Importación
              terminada
            </p>
            <ul className="grid gap-0.5">
              <li>
                Productos: {stats.products_created} nuevos,{" "}
                {stats.products_updated} actualizados
              </li>
              <li>
                Variantes: {stats.variants_created} nuevas,{" "}
                {stats.variants_updated} actualizadas
              </li>
              <li>Categorías nuevas: {stats.categories_created}</li>
              <li>Cambios de stock registrados: {stats.stock_changes}</li>
            </ul>
            <Link
              href="/admin/productos"
              className="text-primary font-medium hover:underline"
            >
              Ver productos →
            </Link>
          </div>
        ) : null}
      </section>
    </div>
  );
}
