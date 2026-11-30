import { Camera, Pencil, Plus, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { ProductImage } from "@/features/catalog/components/product-image";
import {
  listAdminProducts,
  type AdminProductRow,
} from "@/features/catalog/admin/queries";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Productos" };

const STATUS = [
  { value: "", label: "Todos" },
  { value: "publicados", label: "Publicados" },
  { value: "ocultos", label: "Ocultos" },
  { value: "sin-fotos", label: "Sin fotos" },
] as const;
type Status = (typeof STATUS)[number]["value"];

export default function AdminProductsPage({
  searchParams,
}: PageProps<"/admin/productos">) {
  return (
    <section className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-3xl font-bold">Productos</h1>
        <Button asChild>
          <Link href="/admin/productos/nuevo">
            <Plus aria-hidden="true" /> Nuevo producto
          </Link>
        </Button>
      </div>
      <Suspense
        fallback={<div className="bg-muted h-64 animate-pulse rounded-xl" />}
      >
        <ProductList searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

function fold(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

function matchesStatus(p: AdminProductRow, status: Status): boolean {
  if (status === "publicados") return p.isActive;
  if (status === "ocultos") return !p.isActive;
  if (status === "sin-fotos") return p.photoCount === 0;
  return true;
}

async function ProductList({
  searchParams,
}: {
  searchParams: PageProps<"/admin/productos">["searchParams"];
}) {
  const params = await searchParams;
  const q = first(params.q).trim().slice(0, 80);
  const rawStatus = first(params.estado);
  const status: Status = STATUS.some((s) => s.value === rawStatus)
    ? (rawStatus as Status)
    : "";

  // The catalog is a few hundred products: filtering in memory keeps this
  // page simple and is far below any size where it would matter.
  const all = await listAdminProducts();
  const needle = fold(q);
  const products = all.filter(
    (p) =>
      matchesStatus(p, status) &&
      (needle === "" ||
        fold(`${p.name} ${p.categoryName ?? ""} ${p.skus.join(" ")}`).includes(
          needle,
        )),
  );

  const href = (value: Status) => {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (value) sp.set("estado", value);
    const qs = sp.toString();
    return qs ? `/admin/productos?${qs}` : "/admin/productos";
  };

  return (
    <div className="grid gap-4">
      <form method="get" className="flex gap-2" role="search">
        {status ? <input type="hidden" name="estado" value={status} /> : null}
        <label className="relative flex-1">
          <span className="sr-only">Buscar productos</span>
          <Search
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            name="q"
            defaultValue={q}
            maxLength={80}
            placeholder="Nombre, categoría o SKU"
            className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-10 w-full rounded-md border pr-3 pl-9 text-base outline-none focus-visible:ring-[3px] sm:text-sm"
          />
        </label>
        <Button type="submit" variant="outline">
          Buscar
        </Button>
      </form>

      <nav
        aria-label="Filtrar por estado"
        className="-mx-4 flex gap-2 overflow-x-auto px-4"
      >
        {STATUS.map((s) => {
          const count = all.filter((p) => matchesStatus(p, s.value)).length;
          return (
            <Link
              key={s.value}
              href={href(s.value)}
              aria-current={s.value === status ? "page" : undefined}
              className={cn(
                "inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium",
                s.value === status
                  ? "border-primary bg-primary text-primary-foreground"
                  : "hover:bg-accent",
              )}
            >
              {s.label}
              <span className="tabular-nums opacity-70">{count}</span>
            </Link>
          );
        })}
      </nav>

      {products.length === 0 ? (
        <p className="text-muted-foreground rounded-xl border border-dashed p-8 text-center">
          {all.length === 0
            ? "Todavía no hay productos. Creá el primero con «Nuevo producto»."
            : "Ningún producto coincide con la búsqueda."}
        </p>
      ) : (
        <ul className="bg-card grid divide-y rounded-xl border">
          {products.map((product) => (
            <li
              key={product.id}
              className="flex items-center gap-3 p-3 sm:gap-4"
            >
              <ProductImage
                path={product.coverPath}
                alt={product.name}
                sizes="64px"
                className="w-14 shrink-0 rounded-lg sm:w-16"
              />
              <div className="grid min-w-0 flex-1 gap-0.5">
                <Link
                  href={`/admin/productos/${product.id}`}
                  className="truncate font-medium hover:underline"
                >
                  {product.name}
                </Link>
                <p className="text-muted-foreground text-sm">
                  {product.isActive ? null : (
                    <span className="bg-muted text-foreground mr-1.5 rounded px-1.5 py-0.5 text-xs font-medium">
                      Oculto
                    </span>
                  )}
                  {product.categoryName ?? "Sin categoría"} ·{" "}
                  {product.variantCount}{" "}
                  {product.variantCount === 1 ? "variante" : "variantes"} ·{" "}
                  <span
                    className={
                      product.photoCount === 0
                        ? "text-sale font-medium"
                        : undefined
                    }
                  >
                    {product.photoCount}{" "}
                    {product.photoCount === 1 ? "foto" : "fotos"}
                  </span>
                </p>
              </div>
              <div className="flex shrink-0 gap-1">
                <Button
                  asChild
                  variant="outline"
                  size="icon"
                  className="sm:w-auto sm:px-3"
                >
                  <Link
                    href={`/admin/productos/${product.id}`}
                    aria-label={`Editar ${product.name}`}
                  >
                    <Pencil aria-hidden="true" />
                    <span className="hidden sm:inline">Editar</span>
                  </Link>
                </Button>
                <Button
                  asChild
                  variant="outline"
                  size="icon"
                  className="sm:w-auto sm:px-3"
                >
                  <Link
                    href={`/admin/productos/${product.id}/fotos`}
                    aria-label={`Fotos de ${product.name}`}
                  >
                    <Camera aria-hidden="true" />
                    <span className="hidden sm:inline">Fotos</span>
                  </Link>
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="text-muted-foreground text-xs">
        Mostrando {products.length} de {all.length} productos.
      </p>
    </div>
  );
}
