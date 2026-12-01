import { ShieldCheck } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { signOut } from "@/features/auth/actions";

export const ADMIN_CANNOT_BUY =
  "Estás con la cuenta de administrador, que no puede hacer compras. Para comprar, cerrá sesión y comprá como invitado o con una cuenta de cliente.";

/** Replaces the buy button for admins (the server and database refuse too). */
export function AdminCheckoutNotice() {
  return (
    <div
      role="note"
      className="bg-secondary/60 grid gap-3 rounded-xl border p-4 text-sm"
    >
      <p className="flex items-start gap-2">
        <ShieldCheck
          className="text-primary mt-0.5 size-4 shrink-0"
          aria-hidden="true"
        />
        <span>{ADMIN_CANNOT_BUY}</span>
      </p>
      <div className="flex flex-wrap gap-2">
        <Button asChild size="sm">
          <Link href="/admin">Ir al panel</Link>
        </Button>
        <form action={signOut}>
          <Button type="submit" size="sm" variant="outline">
            Cerrar sesión
          </Button>
        </form>
      </div>
    </div>
  );
}
