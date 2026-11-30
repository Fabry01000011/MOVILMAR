import type { Metadata } from "next";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { signOut } from "@/features/auth/actions";
import { FormMessage } from "@/features/auth/components/form-field";
import { requireUser } from "@/features/auth/session";

export const metadata: Metadata = { title: "Mi cuenta" };

async function AccountContent({ searchParams }: PageProps<"/mi-cuenta">) {
  const [user, params] = await Promise.all([
    requireUser("/mi-cuenta"),
    searchParams,
  ]);
  const passwordUpdated = params.contrasena === "actualizada";

  return (
    <div className="grid gap-6">
      <FormMessage
        status={passwordUpdated ? "success" : "idle"}
        message={
          passwordUpdated
            ? "Tu contraseña se actualizó correctamente."
            : undefined
        }
      />
      <p className="text-muted-foreground">
        Ingresaste como{" "}
        <span className="text-foreground font-medium">{user.email}</span>.
      </p>
      <p className="text-muted-foreground text-sm">
        Pronto vas a poder ver acá tus pedidos, datos y direcciones.
      </p>
      <form action={signOut}>
        <Button type="submit" variant="outline">
          Cerrar sesión
        </Button>
      </form>
    </div>
  );
}

export default function AccountPage(props: PageProps<"/mi-cuenta">) {
  return (
    <section className="mx-auto grid max-w-3xl gap-6 px-4 py-12">
      <h1 className="text-3xl font-bold">Mi cuenta</h1>
      <Suspense fallback={<p className="text-muted-foreground">Cargando…</p>}>
        <AccountContent {...props} />
      </Suspense>
    </section>
  );
}
