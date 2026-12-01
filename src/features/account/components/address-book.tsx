"use client";

import { Loader2, MapPin, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { fieldErrors } from "@/features/catalog/admin/product-schema";
import { deleteAddress, saveAddress, setDefaultAddress } from "../actions";
import type { MyAddress } from "../queries";
import { addressInputSchema, type AddressInput } from "../schema";
import { TextField } from "./fields";

const EMPTY: AddressInput = {
  label: "",
  recipientName: "",
  phone: "",
  street: "",
  streetNumber: "",
  floorApartment: "",
  city: "CABA",
  province: "Ciudad Autónoma de Buenos Aires",
  postalCode: "",
  notes: "",
};

export function AddressBook({
  addresses,
  defaults,
}: {
  addresses: MyAddress[];
  defaults: Pick<AddressInput, "recipientName" | "phone">;
}) {
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const run = (action: () => Promise<{ ok: boolean; message?: string }>) =>
    startTransition(async () => {
      const r = await action();
      setMessage(r.ok ? null : (r.message ?? "No se pudo completar."));
    });

  return (
    <div className="grid gap-3">
      {addresses.length === 0 && editing !== "new" ? (
        <p className="text-muted-foreground text-sm">
          Guardá una dirección para completar el envío más rápido.
        </p>
      ) : null}
      <ul className="grid gap-3">
        {addresses.map((a) => (
          <li
            key={a.id}
            className="bg-background grid gap-3 rounded-lg border p-3"
          >
            {editing === a.id ? (
              <AddressForm
                initial={{ ...a, id: a.id }}
                onDone={() => setEditing(null)}
              />
            ) : (
              <div className="flex gap-3">
                <MapPin
                  className="text-primary mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <div className="grid min-w-0 flex-1 gap-0.5 text-sm">
                  <p className="font-medium">
                    {a.label || `${a.street} ${a.streetNumber}`}
                    {a.isDefault ? (
                      <span className="bg-primary/10 text-primary ml-2 rounded px-1.5 py-0.5 text-xs font-semibold">
                        Principal
                      </span>
                    ) : null}
                  </p>
                  <p className="text-muted-foreground">
                    {a.street} {a.streetNumber}
                    {a.floorApartment ? `, ${a.floorApartment}` : ""} · {a.city}{" "}
                    ({a.postalCode})
                  </p>
                  <p className="text-muted-foreground">
                    {a.recipientName} · {a.phone}
                  </p>
                </div>
                <div className="flex shrink-0 items-start">
                  {!a.isDefault ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Usar como principal"
                      disabled={pending}
                      onClick={() => run(() => setDefaultAddress(a.id))}
                    >
                      <Star aria-hidden="true" />
                    </Button>
                  ) : null}
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Editar dirección"
                    onClick={() => setEditing(a.id)}
                  >
                    <Pencil aria-hidden="true" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-destructive"
                    aria-label="Borrar dirección"
                    disabled={pending}
                    onClick={() => {
                      if (window.confirm("¿Borrar esta dirección?"))
                        run(() => deleteAddress(a.id));
                    }}
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
      {editing === "new" ? (
        <div className="bg-background rounded-lg border p-3">
          <AddressForm
            initial={{ ...EMPTY, ...defaults }}
            onDone={() => setEditing(null)}
          />
        </div>
      ) : (
        <Button
          variant="outline"
          className="w-fit"
          onClick={() => setEditing("new")}
        >
          <Plus aria-hidden="true" /> Agregar dirección
        </Button>
      )}
      {pending ? (
        <Loader2
          className="text-muted-foreground size-4 animate-spin"
          aria-label="Guardando"
        />
      ) : null}
      {message ? (
        <p role="alert" className="text-destructive text-sm">
          {message}
        </p>
      ) : null}
    </div>
  );
}

function AddressForm({
  initial,
  onDone,
}: {
  initial: AddressInput;
  onDone: () => void;
}) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const set = (k: keyof AddressInput) => (v: string) =>
    setValues((s) => ({ ...s, [k]: v }));
  const f = (
    k: keyof AddressInput,
    label: string,
    props: Record<string, unknown> = {},
  ) => (
    <TextField
      label={label}
      value={String(values[k] ?? "")}
      onChange={set(k)}
      error={errors[k]}
      {...props}
    />
  );

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const local = addressInputSchema.safeParse(values);
        if (!local.success) return setErrors(fieldErrors(local.error));
        setErrors({});
        startTransition(async () => {
          const r = await saveAddress(values);
          if (r.ok) onDone();
          else {
            setErrors(r.fieldErrors ?? {});
            setMessage(r.message);
          }
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-6">
        <div className="sm:col-span-4">
          {f("street", "Calle", { autoComplete: "address-line1" })}
        </div>
        <div className="sm:col-span-2">
          {f("streetNumber", "Altura", { inputMode: "numeric" })}
        </div>
        <div className="sm:col-span-2">
          {f("floorApartment", "Piso / depto")}
        </div>
        <div className="sm:col-span-2">
          {f("city", "Localidad", { autoComplete: "address-level2" })}
        </div>
        <div className="sm:col-span-2">
          {f("postalCode", "Código postal", { autoComplete: "postal-code" })}
        </div>
        <div className="sm:col-span-3">
          {f("province", "Provincia", { autoComplete: "address-level1" })}
        </div>
        <div className="sm:col-span-3">
          {f("label", "Nombre (opcional)", { placeholder: "Casa, trabajo…" })}
        </div>
        <div className="sm:col-span-3">
          {f("recipientName", "Recibe", { autoComplete: "name" })}
        </div>
        <div className="sm:col-span-3">
          {f("phone", "Teléfono", { type: "tel", inputMode: "tel" })}
        </div>
        <div className="sm:col-span-6">
          {f("notes", "Indicaciones (opcional)", {
            placeholder: "Entre calles, timbre…",
          })}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? (
            <Loader2 className="animate-spin" aria-hidden="true" />
          ) : null}
          Guardar dirección
        </Button>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancelar
        </Button>
        {message ? <p className="text-destructive text-sm">{message}</p> : null}
      </div>
    </form>
  );
}
