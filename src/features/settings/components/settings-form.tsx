"use client";

import { Loader2, Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fieldErrors } from "@/features/catalog/admin/product-schema";
import { saveSettings } from "../actions";
import { settingsInputSchema, type SettingsInput } from "../schema";
import { Checkbox } from "@/components/ui/checkbox";

export function SettingsForm({
  initial,
  mercadoPagoReady,
}: {
  initial: SettingsInput;
  mercadoPagoReady: boolean;
}) {
  const id = useId();
  const router = useRouter();
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const [pending, startTransition] = useTransition();

  const set = <K extends keyof SettingsInput>(
    key: K,
    value: SettingsInput[K],
  ) => {
    setValues((v) => ({ ...v, [key]: value }));
    setStatus(null);
  };

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const local = settingsInputSchema.safeParse(values);
    if (!local.success) {
      setErrors(fieldErrors(local.error));
      setStatus({ ok: false, text: "Revisá los campos marcados." });
      return;
    }
    setErrors({});
    startTransition(async () => {
      const r = await saveSettings(values);
      if (r.ok) {
        setStatus({
          ok: true,
          text: "Configuración guardada. La tienda ya la muestra.",
        });
        router.refresh();
      } else {
        setErrors(r.fieldErrors ?? {});
        setStatus({ ok: false, text: r.message });
      }
    });
  }

  const text = (
    key: keyof SettingsInput,
    label: string,
    props: React.ComponentProps<typeof Input> = {},
    hint?: string,
  ) => (
    <div className="grid content-start gap-1.5">
      <Label htmlFor={`${id}-${key}`}>{label}</Label>
      <Input
        id={`${id}-${key}`}
        value={String(values[key] ?? "")}
        onChange={(e) => set(key, e.target.value as never)}
        aria-invalid={errors[key] ? true : undefined}
        aria-describedby={errors[key] ? `${id}-${key}-error` : undefined}
        {...props}
      />
      {hint ? <p className="text-muted-foreground text-xs">{hint}</p> : null}
      {errors[key] ? (
        <p id={`${id}-${key}-error`} className="text-destructive text-sm">
          {errors[key]}
        </p>
      ) : null}
    </div>
  );

  const check = (
    key: keyof SettingsInput,
    label: string,
    hint?: string,
    extra?: ReactNode,
  ) => (
    <div className="grid gap-1">
      <label className="flex min-h-11 cursor-pointer items-start gap-3 py-1">
        <Checkbox
          checked={Boolean(values[key])}
          onChange={(e) => set(key, e.target.checked as never)}
          wrapperClassName="mt-0.5"
        />
        <span className="grid gap-0.5">
          <span className="text-sm font-medium">{label}</span>
          {hint ? (
            <span className="text-muted-foreground text-xs">{hint}</span>
          ) : null}
          {extra}
        </span>
      </label>
      {errors[key] ? (
        <p className="text-destructive text-sm">{errors[key]}</p>
      ) : null}
    </div>
  );

  return (
    <form onSubmit={submit} noValidate className="grid gap-6">
      <Section
        title="Contacto"
        description="Se muestra en la tienda y en los pedidos."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {text(
            "whatsapp",
            "WhatsApp",
            { type: "tel", inputMode: "tel", placeholder: "11 5555-6666" },
            "Con código de área. Lo usamos para el botón «Escribinos».",
          )}
          {text("contactEmail", "Correo de contacto", {
            type: "email",
            inputMode: "email",
          })}
          {text("instagramUrl", "Instagram", {
            placeholder: "https://instagram.com/…",
          })}
          {text("facebookUrl", "Facebook", {
            placeholder: "https://facebook.com/…",
          })}
        </div>
        {text("pickupHours", "Horarios de retiro", {
          placeholder: "Lunes a viernes de 10 a 19, sábados de 10 a 14",
        })}
      </Section>

      <Section title="Entregas">
        {check("pickupEnabled", "Retiro en el local")}
        {check(
          "shippingEnabled",
          "Envío a domicilio",
          "Coordinado por WhatsApp con Uber Envíos; se paga aparte.",
        )}
      </Section>

      <Section title="Medios de pago">
        {check(
          "mercadopagoEnabled",
          "Mercado Pago",
          undefined,
          <span
            className={
              mercadoPagoReady
                ? "text-success text-xs font-medium"
                : "text-sale text-xs font-medium"
            }
          >
            {mercadoPagoReady
              ? "Credenciales cargadas: se ofrece en la tienda."
              : "Faltan las credenciales en Vercel: no se ofrece hasta cargarlas."}
          </span>,
        )}
        {check(
          "cashOnPickupEnabled",
          "Efectivo al retirar",
          "Solo con retiro en el local.",
        )}
        {check(
          "bankTransferEnabled",
          "Transferencia bancaria",
          "Se muestra a quien elige transferencia, junto con el monto y el número de pedido.",
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          {text("bankTransferHolder", "Titular de la cuenta", {
            maxLength: 120,
          })}
          {text("bankTransferBank", "Banco o billetera", { maxLength: 80 })}
          {text("bankTransferAlias", "Alias", { maxLength: 20 })}
          {text("bankTransferCbu", "CBU / CVU", {
            inputMode: "numeric",
            maxLength: 30,
          })}
        </div>
      </Section>

      <div className="bg-background/95 sticky bottom-0 -mx-4 flex flex-wrap items-center gap-3 border-t px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-xl sm:border">
        <Button type="submit" disabled={pending}>
          {pending ? (
            <Loader2 className="animate-spin" aria-hidden="true" />
          ) : (
            <Save aria-hidden="true" />
          )}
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

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className="bg-card grid gap-4 rounded-xl border p-4 sm:p-6"
    >
      <div className="grid gap-1">
        <h2 className="text-lg font-bold">{title}</h2>
        {description ? (
          <p className="text-muted-foreground text-sm">{description}</p>
        ) : null}
      </div>
      {children}
    </section>
  );
}
