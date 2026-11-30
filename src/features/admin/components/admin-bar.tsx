import { ArrowRight, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { isCurrentUserAdmin } from "@/features/auth/session";

/**
 * Thin strip above the store header, rendered only for admins. It reads the
 * session cookie, so it must sit inside <Suspense>: the rest of the page
 * stays prerendered and visitors never see it.
 */
export async function AdminBar() {
  if (!(await isCurrentUserAdmin())) return null;
  return (
    <div className="bg-foreground text-background">
      <div className="mx-auto flex h-10 max-w-6xl items-center justify-between gap-3 px-4 text-sm">
        <span className="inline-flex items-center gap-1.5 opacity-80">
          <ShieldCheck className="size-4" aria-hidden="true" />
          <span className="hidden sm:inline">Estás como administrador</span>
          <span className="sm:hidden">Admin</span>
        </span>
        <Link
          href="/admin"
          className="inline-flex h-10 items-center gap-1.5 font-semibold hover:underline"
        >
          Administrar tienda
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
