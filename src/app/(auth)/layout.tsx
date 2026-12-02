import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import type { Metadata } from "next";
import { NOINDEX } from "@/lib/metadata";

export const metadata: Metadata = { robots: NOINDEX };

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="relative flex flex-1 flex-col">
      <div
        aria-hidden="true"
        className="bg-primary/15 pointer-events-none absolute inset-x-0 -top-32 mx-auto h-80 max-w-3xl rounded-full blur-3xl"
      />
      <header className="relative mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-4">
        <Link href="/" aria-label="Movilmar, ir al inicio">
          <Logo />
        </Link>
        <ThemeToggle />
      </header>
      <main className="relative flex flex-1 items-start justify-center px-4 py-8 sm:items-center">
        <div className="bg-card text-card-foreground w-full max-w-md rounded-2xl border p-6 shadow-sm sm:p-8">
          {children}
        </div>
      </main>
    </div>
  );
}
