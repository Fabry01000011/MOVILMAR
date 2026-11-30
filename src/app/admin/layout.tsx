import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { requireAdmin } from "@/features/auth/session";

export const metadata: Metadata = {
  title: { default: "Panel", template: "%s | Panel Movilmar" },
  robots: { index: false, follow: false },
};

/** Renders children only after the server confirms the admin role. */
async function AdminGate({ children }: { children: ReactNode }) {
  await requireAdmin();
  return <>{children}</>;
}

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4">
          <Link href="/admin" className="flex items-center gap-3">
            <Logo className="[&_span]:text-xl" />
            <span className="bg-secondary text-secondary-foreground rounded-md px-2 py-0.5 text-xs font-semibold">
              Panel
            </span>
          </Link>
          <nav
            aria-label="Secciones del panel"
            className="flex items-center gap-1"
          >
            <Link
              href="/admin"
              className="hover:bg-accent rounded-md px-3 py-2 text-sm font-medium"
            >
              Inicio
            </Link>
            <Link
              href="/admin/productos"
              className="hover:bg-accent rounded-md px-3 py-2 text-sm font-medium"
            >
              Productos
            </Link>
            <Link
              href="/"
              className="hover:bg-accent hidden rounded-md px-3 py-2 text-sm font-medium sm:block"
            >
              Ver tienda
            </Link>
            <ThemeToggle />
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8">
        <Suspense
          fallback={
            <p className="text-muted-foreground">Verificando acceso…</p>
          }
        >
          <AdminGate>{children}</AdminGate>
        </Suspense>
      </main>
    </div>
  );
}
