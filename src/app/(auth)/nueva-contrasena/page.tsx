import type { Metadata } from "next";
import { NewPasswordForm } from "@/features/auth/components/auth-forms";

export const metadata: Metadata = { title: "Nueva contraseña" };

// Reached from the recovery email via /auth/callback, which opens a session.
// The server action re-checks that session before changing the password.
export default function NewPasswordPage() {
  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="text-2xl font-bold">Elegí una nueva contraseña</h1>
      </div>
      <NewPasswordForm />
    </div>
  );
}
