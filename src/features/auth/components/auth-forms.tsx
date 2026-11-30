"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import {
  requestPasswordReset,
  signInWithPassword,
  signUpWithPassword,
  updatePassword,
} from "../actions";
import { initialFormState } from "../form-state";
import { FormField, FormMessage } from "./form-field";

export function SignInForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(
    signInWithPassword,
    initialFormState,
  );
  return (
    <form action={action} className="grid gap-4" noValidate>
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <FormMessage status={state.status} message={state.message} />
      <FormField
        name="email"
        defaultValue={state.values?.email}
        label="Correo electrónico"
        type="email"
        autoComplete="email"
        required
        error={state.fieldErrors?.email}
      />
      <FormField
        name="password"
        label="Contraseña"
        type="password"
        autoComplete="current-password"
        required
        error={state.fieldErrors?.password}
      />
      <Link
        href="/recuperar-contrasena"
        className="text-primary -my-2 inline-flex min-h-11 items-center justify-self-end text-sm hover:underline"
      >
        Olvidé mi contraseña
      </Link>
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Ingresando…" : "Ingresar"}
      </Button>
    </form>
  );
}

export function SignUpForm() {
  const [state, action, pending] = useActionState(
    signUpWithPassword,
    initialFormState,
  );
  if (state.status === "success") {
    return <FormMessage status="success" message={state.message} />;
  }
  return (
    <form action={action} className="grid gap-4" noValidate>
      <FormMessage status={state.status} message={state.message} />
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          name="firstName"
          defaultValue={state.values?.firstName}
          label="Nombre"
          autoComplete="given-name"
          required
          error={state.fieldErrors?.firstName}
        />
        <FormField
          name="lastName"
          defaultValue={state.values?.lastName}
          label="Apellido"
          autoComplete="family-name"
          required
          error={state.fieldErrors?.lastName}
        />
      </div>
      <FormField
        name="email"
        defaultValue={state.values?.email}
        label="Correo electrónico"
        type="email"
        autoComplete="email"
        required
        error={state.fieldErrors?.email}
      />
      <FormField
        name="password"
        label="Contraseña (mínimo 8 caracteres)"
        type="password"
        autoComplete="new-password"
        required
        error={state.fieldErrors?.password}
      />
      <FormField
        name="confirmPassword"
        label="Repetí la contraseña"
        type="password"
        autoComplete="new-password"
        required
        error={state.fieldErrors?.confirmPassword}
      />
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Creando cuenta…" : "Crear cuenta"}
      </Button>
    </form>
  );
}

export function PasswordResetRequestForm() {
  const [state, action, pending] = useActionState(
    requestPasswordReset,
    initialFormState,
  );
  if (state.status === "success") {
    return <FormMessage status="success" message={state.message} />;
  }
  return (
    <form action={action} className="grid gap-4" noValidate>
      <FormMessage status={state.status} message={state.message} />
      <FormField
        name="email"
        defaultValue={state.values?.email}
        label="Correo electrónico"
        type="email"
        autoComplete="email"
        required
        error={state.fieldErrors?.email}
      />
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Enviando…" : "Enviar enlace"}
      </Button>
    </form>
  );
}

export function NewPasswordForm() {
  const [state, action, pending] = useActionState(
    updatePassword,
    initialFormState,
  );
  return (
    <form action={action} className="grid gap-4" noValidate>
      <FormMessage status={state.status} message={state.message} />
      <FormField
        name="password"
        label="Nueva contraseña (mínimo 8 caracteres)"
        type="password"
        autoComplete="new-password"
        required
        error={state.fieldErrors?.password}
      />
      <FormField
        name="confirmPassword"
        label="Repetí la contraseña"
        type="password"
        autoComplete="new-password"
        required
        error={state.fieldErrors?.confirmPassword}
      />
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Guardando…" : "Guardar contraseña"}
      </Button>
    </form>
  );
}
