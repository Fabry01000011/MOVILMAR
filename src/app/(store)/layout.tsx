import { Search, UserRound } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { CurrentYear } from "@/components/layout/current-year";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { STORE_INFO } from "@/config/store";
import { AdminBar } from "@/features/admin/components/admin-bar";
import { CartLink, CartLinkView } from "@/features/cart/components/cart-link";

export default function StoreLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <Suspense fallback={null}>
        <AdminBar />
      </Suspense>
      <header className="bg-background/85 sticky top-0 z-40 border-b backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
          <Link
            href="/"
            aria-label="Movilmar, ir al inicio"
            className="shrink-0"
          >
            {/* Phones get the wordmark alone so the header icons fit at 360px. */}
            <Logo variant="wordmark" className="h-[18px] sm:hidden" />
            <Logo className="hidden sm:block" />
          </Link>
          {/* Plain GET form: works without JavaScript and lands on a shareable URL. */}
          <form
            action="/catalogo"
            method="get"
            role="search"
            className="hidden flex-1 md:block md:max-w-md"
          >
            <label className="relative block">
              <span className="sr-only">Buscar productos</span>
              <Search
                className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="search"
                name="q"
                maxLength={80}
                placeholder="Buscar productos"
                className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-10 w-full rounded-full border pr-4 pl-9 text-sm outline-none focus-visible:ring-[3px]"
              />
            </label>
          </form>
          <nav className="flex items-center gap-1">
            <Button asChild variant="ghost" className="hidden sm:inline-flex">
              <Link href="/catalogo">Catálogo</Link>
            </Button>
            <Button asChild variant="ghost" size="icon" className="md:hidden">
              <Link href="/catalogo" aria-label="Buscar en el catálogo">
                <Search className="size-5" />
              </Link>
            </Button>
            <ThemeToggle />
            <Suspense fallback={<CartLinkView count={0} />}>
              <CartLink />
            </Suspense>
            <Button asChild variant="ghost" size="icon">
              <Link href="/mi-cuenta" aria-label="Mi cuenta">
                <UserRound className="size-5" />
              </Link>
            </Button>
          </nav>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t">
        <div className="text-muted-foreground mx-auto flex max-w-6xl flex-col gap-2 px-4 py-8 text-sm sm:flex-row sm:justify-between">
          <p>
            {STORE_INFO.address.street}, {STORE_INFO.address.city} (
            {STORE_INFO.address.postalCode})
          </p>
          <p>
            © <CurrentYear /> Movilmar
          </p>
        </div>
      </footer>
    </>
  );
}
