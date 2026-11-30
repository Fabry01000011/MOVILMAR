import { UserRound } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { CurrentYear } from "@/components/layout/current-year";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { STORE_INFO } from "@/config/store";

export default function StoreLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <header className="bg-background/85 sticky top-0 z-40 border-b backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
          <Link href="/" aria-label="Movilmar, ir al inicio">
            <Logo />
          </Link>
          <nav className="flex items-center gap-1">
            <ThemeToggle />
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
