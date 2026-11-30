import { SearchX, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  type CatalogFilters,
  SORT_OPTIONS,
  catalogQueryString,
  hasActiveFilters,
} from "../filters";
import { type Category, searchCatalog } from "../queries";
import { ProductGrid } from "./product-card";

type CatalogViewProps = {
  filters: CatalogFilters;
  categories: Category[];
  /** Base path for links: "/catalogo" or "/categoria/<slug>". */
  basePath: string;
  /** On category pages the category comes from the path, not the form. */
  lockCategory?: boolean;
};

export async function CatalogResults({
  filters,
  categories,
  basePath,
  lockCategory,
}: CatalogViewProps) {
  const result = await searchCatalog(filters);
  const linkFor = (overrides: Partial<CatalogFilters>) =>
    `${basePath}${catalogQueryString(lockCategory ? { ...filters, category: null } : filters, overrides)}`;

  return (
    <div className="grid gap-6 lg:grid-cols-[16rem_1fr] lg:items-start">
      <FiltersForm
        filters={filters}
        categories={categories}
        basePath={basePath}
        lockCategory={lockCategory}
      />

      <section aria-labelledby="results-heading" className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="results-heading"
            className="text-muted-foreground font-sans text-sm font-medium tracking-normal"
          >
            {result.total === 1 ? "1 producto" : `${result.total} productos`}
            {filters.query ? (
              <>
                {" "}
                para <span className="text-foreground">“{filters.query}”</span>
              </>
            ) : null}
          </h2>
          {hasActiveFilters(filters) ? (
            <Link
              href={lockCategory ? basePath : "/catalogo"}
              className="text-primary text-sm hover:underline"
            >
              Limpiar filtros
            </Link>
          ) : null}
        </div>

        {result.products.length > 0 ? (
          <ProductGrid products={result.products} />
        ) : (
          <EmptyState
            showReset={hasActiveFilters(filters) || filters.category !== null}
          />
        )}

        {result.pageCount > 1 ? (
          <nav
            aria-label="Paginación"
            className="flex items-center justify-center gap-2 pt-4"
          >
            <PageLink
              href={linkFor({ page: result.page - 1 })}
              disabled={result.page <= 1}
            >
              Anterior
            </PageLink>
            <span className="text-muted-foreground px-2 text-sm">
              Página {result.page} de {result.pageCount}
            </span>
            <PageLink
              href={linkFor({ page: result.page + 1 })}
              disabled={result.page >= result.pageCount}
            >
              Siguiente
            </PageLink>
          </nav>
        ) : null}
      </section>
    </div>
  );
}

function FiltersForm({
  filters,
  categories,
  basePath,
  lockCategory,
}: CatalogViewProps) {
  const fields = (
    <form action={basePath} method="get" className="grid gap-4">
      <label className="grid gap-1.5 text-sm font-medium">
        Buscar
        <input
          type="search"
          name="q"
          defaultValue={filters.query ?? ""}
          maxLength={80}
          placeholder="Producto, marca o código"
          className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-10 rounded-md border px-3 text-base font-normal outline-none focus-visible:ring-[3px] sm:text-sm"
        />
      </label>

      {lockCategory ? null : (
        <label className="grid gap-1.5 text-sm font-medium">
          Categoría
          <select
            name="categoria"
            defaultValue={filters.category ?? ""}
            className="border-input bg-background h-10 rounded-md border px-3 text-base font-normal sm:text-sm"
          >
            <option value="">Todas</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>
                {c.parentId ? `— ${c.name}` : c.name}
              </option>
            ))}
          </select>
        </label>
      )}

      <fieldset className="grid gap-1.5">
        <legend className="mb-1.5 text-sm font-medium">Precio (ARS)</legend>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            name="min"
            min={0}
            step={1}
            inputMode="numeric"
            defaultValue={filters.minPesos ?? ""}
            placeholder="Mínimo"
            aria-label="Precio mínimo"
            className="border-input bg-background h-10 min-w-0 rounded-md border px-3 text-base sm:text-sm"
          />
          <input
            type="number"
            name="max"
            min={0}
            step={1}
            inputMode="numeric"
            defaultValue={filters.maxPesos ?? ""}
            placeholder="Máximo"
            aria-label="Precio máximo"
            className="border-input bg-background h-10 min-w-0 rounded-md border px-3 text-base sm:text-sm"
          />
        </div>
      </fieldset>

      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="disponible"
          value="1"
          defaultChecked={filters.onlyAvailable}
          className="accent-primary size-4"
        />
        Solo con stock
      </label>

      <label className="grid gap-1.5 text-sm font-medium">
        Ordenar por
        <select
          name="orden"
          defaultValue={filters.sort}
          className="border-input bg-background h-10 rounded-md border px-3 text-base font-normal sm:text-sm"
        >
          {SORT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>

      <Button type="submit">Aplicar filtros</Button>
    </form>
  );

  return (
    <aside aria-label="Filtros" className="lg:sticky lg:top-20">
      {/* Collapsed on mobile so products are visible first; always open on desktop. */}
      <details className="group bg-card rounded-xl border p-4 lg:hidden">
        <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold">
          <SlidersHorizontal className="size-4" aria-hidden="true" />
          Filtros y orden
        </summary>
        <div className="mt-4">{fields}</div>
      </details>
      <div className="bg-card hidden rounded-xl border p-4 lg:block">
        {fields}
      </div>
    </aside>
  );
}

function EmptyState({ showReset }: { showReset: boolean }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-16 text-center">
      <SearchX className="text-muted-foreground size-10" aria-hidden="true" />
      <p className="font-semibold">
        No encontramos productos con esos filtros.
      </p>
      <p className="text-muted-foreground max-w-sm text-sm">
        Probá con otra búsqueda o consultanos: puede que lo tengamos en el
        local.
      </p>
      {showReset ? (
        <Button asChild variant="outline">
          <Link href="/catalogo">Ver todo el catálogo</Link>
        </Button>
      ) : null}
    </div>
  );
}

function PageLink({
  href,
  disabled,
  children,
}: {
  href: string;
  disabled: boolean;
  children: React.ReactNode;
}) {
  if (disabled) {
    return (
      <span
        aria-disabled="true"
        className={cn("rounded-md border px-3 py-2 text-sm opacity-40")}
      >
        {children}
      </span>
    );
  }
  return (
    <Link
      href={href}
      className="hover:bg-accent rounded-md border px-3 py-2 text-sm"
    >
      {children}
    </Link>
  );
}

export function CategoryChips({
  categories,
  activeSlug,
}: {
  categories: Category[];
  activeSlug: string | null;
}) {
  const topLevel = categories.filter((c) => c.parentId === null);
  if (topLevel.length === 0) return null;

  const chip = (href: string, label: string, active: boolean) => (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "inline-flex min-h-10 shrink-0 items-center rounded-full border px-3.5 text-sm font-medium transition-colors",
        active
          ? "border-primary bg-primary text-primary-foreground"
          : "hover:bg-accent",
      )}
    >
      {label}
    </Link>
  );

  return (
    <nav
      aria-label="Categorías"
      className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1"
    >
      {chip("/catalogo", "Todo", activeSlug === null)}
      {topLevel.map((c) => (
        <span key={c.id} className="contents">
          {chip(`/categoria/${c.slug}`, c.name, activeSlug === c.slug)}
        </span>
      ))}
    </nav>
  );
}
