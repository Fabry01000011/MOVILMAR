import type { Metadata } from "next";
import Link from "next/link";
import { PasswordResetRequestForm } from "@/features/auth/components/auth-forms";

export const metadata: Metadata = { title: "Recuperar contraseña" };

export default function PasswordResetPage() {
  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="text-2xl font-bold">Recuperá tu contraseña</h1>
        <p className="text-muted-foreground text-sm">
          Te enviamos un enlace para crear una nueva.
        </p>
      </div>
      <PasswordResetRequestForm />
      <Link
        href="/ingresar"
        className="text-primary text-center text-sm hover:underline"
      >
        Volver a ingresar
      </Link>
    </div>
  );
}
