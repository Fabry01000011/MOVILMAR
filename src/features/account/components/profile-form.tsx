"use client";

import { Loader2 } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { fieldErrors } from "@/features/catalog/admin/product-schema";
import { updateProfile } from "../actions";
import { profileInputSchema, type ProfileInput } from "../schema";
import { TextField } from "./fields";

export function ProfileForm({
  initial,
  email,
}: {
  initial: ProfileInput;
  email: string;
}) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const [pending, startTransition] = useTransition();
  const set = (k: keyof ProfileInput) => (v: string) => {
    setValues((s) => ({ ...s, [k]: v }));
    setStatus(null);
  };

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const local = profileInputSchema.safeParse(values);
        if (!local.success) return setErrors(fieldErrors(local.error));
        setErrors({});
        startTransition(async () => {
          const r = await updateProfile(values);
          setErrors(r.ok ? {} : (r.fieldErrors ?? {}));
          setStatus(
            r.ok
              ? { ok: true, text: "Datos guardados." }
              : { ok: false, text: r.message },
          );
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Nombre"
          value={values.firstName}
          onChange={set("firstName")}
          error={errors.firstName}
          autoComplete="given-name"
        />
        <TextField
          label="Apellido"
          value={values.lastName}
          onChange={set("lastName")}
          error={errors.lastName}
          autoComplete="family-name"
        />
        <TextField
          label="Teléfono"
          value={values.phone}
          onChange={set("phone")}
          error={errors.phone}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
        />
        <TextField label="Correo" value={email} onChange={() => {}} disabled />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? (
            <Loader2 className="animate-spin" aria-hidden="true" />
          ) : null}
          Guardar
        </Button>
        {status ? (
          <p
            role="status"
            className={
              status.ok ? "text-success text-sm" : "text-destructive text-sm"
            }
          >
            {status.text}
          </p>
        ) : null}
      </div>
    </form>
  );
}
