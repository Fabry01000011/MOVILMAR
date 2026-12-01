import { ExternalLink, LogOut } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Logo, LogoMark } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Button } from "@/components/ui/button";
import { AdminNav } from "@/features/admin/components/admin-nav";
import { signOut } from "@/features/auth/actions";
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
      <header className="bg-background/95 sticky top-0 z-20 border-b backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4">
          <Link
            href="/admin"
            aria-label="Movilmar, inicio del panel"
            className="flex items-center gap-3"
          >
            <LogoMark className="size-7 sm:hidden" />
            <Logo className="hidden h-7 sm:block" />
            <span className="bg-secondary text-secondary-foreground rounded-md px-2 py-0.5 text-xs font-semibold">
              Panel
            </span>
          </Link>
          <div className="flex items-center gap-1">
            <Button asChild variant="ghost" size="sm" className="h-10">
              <Link href="/" target="_blank">
                <ExternalLink aria-hidden="true" />
                <span className="hidden sm:inline">Ver tienda</span>
                <span className="sr-only sm:hidden">Ver tienda</span>
              </Link>
            </Button>
            <ThemeToggle />
            <form action={signOut}>
              <Button
                type="submit"
                variant="ghost"
                size="icon"
                aria-label="Cerrar sesión"
              >
                <LogOut aria-hidden="true" />
              </Button>
            </form>
          </div>
        </div>
        <div className="mx-auto max-w-7xl px-4 pb-2 lg:hidden">
          <Suspense fallback={<div className="h-10" />}>
            <AdminNav layout="bar" />
          </Suspense>
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-7xl flex-1 gap-8 px-4 py-6 lg:grid-cols-[13rem_1fr] lg:py-8">
        <aside className="hidden lg:block">
          <div className="sticky top-20">
            <Suspense fallback={null}>
              <AdminNav layout="sidebar" />
            </Suspense>
          </div>
        </aside>
        <main className="min-w-0">
          <Suspense
            fallback={
              <p className="text-muted-foreground">Verificando acceso…</p>
            }
          >
            <AdminGate>{children}</AdminGate>
          </Suspense>
        </main>
      </div>
    </div>
  );
}
