import type { Metadata } from "next";
import Link from "next/link";
import { GoogleButton } from "@/features/auth/components/google-button";
import { SignUpForm } from "@/features/auth/components/auth-forms";

export const metadata: Metadata = { title: "Crear cuenta" };

export default function SignUpPage() {
  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="text-2xl font-bold">Creá tu cuenta</h1>
        <p className="text-muted-foreground text-sm">
          También podés comprar como invitado, sin registrarte.
        </p>
      </div>
      <GoogleButton />
      <div className="text-muted-foreground flex items-center gap-3 text-xs">
        <span className="bg-border h-px flex-1" />o con tu correo
        <span className="bg-border h-px flex-1" />
      </div>
      <SignUpForm />
      <p className="text-muted-foreground text-center text-sm">
        ¿Ya tenés cuenta?{" "}
        <Link
          href="/ingresar"
          className="text-primary font-semibold hover:underline"
        >
          Ingresá
        </Link>
      </p>
    </div>
  );
}
