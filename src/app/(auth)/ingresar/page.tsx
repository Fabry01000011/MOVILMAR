import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { GoogleButton } from "@/features/auth/components/google-button";
import { SignInForm } from "@/features/auth/components/auth-forms";
import { FormMessage } from "@/features/auth/components/form-field";
import { safeRedirectPath } from "@/features/auth/safe-redirect";

export const metadata: Metadata = { title: "Ingresar" };

const ERROR_MESSAGES: Record<string, string> = {
  enlace: "El enlace no es válido o ya venció. Probá de nuevo.",
  google: "No pudimos iniciar sesión con Google. Probá de nuevo.",
};

async function SignInContent({ searchParams }: PageProps<"/ingresar">) {
  const params = await searchParams;
  const rawNext = typeof params.next === "string" ? params.next : undefined;
  const next = rawNext ? safeRedirectPath(rawNext, "/mi-cuenta") : undefined;
  const errorKey = typeof params.error === "string" ? params.error : undefined;
  const errorMessage = errorKey ? ERROR_MESSAGES[errorKey] : undefined;

  return (
    <div className="grid gap-5">
      <FormMessage status="error" message={errorMessage} />
      <GoogleButton next={next} />
      <div className="text-muted-foreground flex items-center gap-3 text-xs">
        <span className="bg-border h-px flex-1" />o con tu correo
        <span className="bg-border h-px flex-1" />
      </div>
      <SignInForm next={next} />
    </div>
  );
}

export default function SignInPage(props: PageProps<"/ingresar">) {
  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="text-2xl font-bold">Ingresá a tu cuenta</h1>
        <p className="text-muted-foreground text-sm">
          Seguí tus pedidos y guardá tus datos para comprar más rápido.
        </p>
      </div>
      <Suspense>
        <SignInContent {...props} />
      </Suspense>
      <p className="text-muted-foreground text-center text-sm">
        ¿No tenés cuenta?{" "}
        <Link
          href="/registro"
          className="text-primary font-semibold hover:underline"
        >
          Registrate
        </Link>
      </p>
    </div>
  );
}
