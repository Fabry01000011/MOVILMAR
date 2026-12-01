"use client";

import {
  Banknote,
  CreditCard,
  Landmark,
  Loader2,
  Lock,
  Store,
  Truck,
} from "lucide-react";
import { useId, useState, useTransition, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fieldErrors } from "@/features/catalog/admin/product-schema";
import { cn } from "@/lib/utils";
import { placeOrder } from "../actions";
import { checkoutInputSchema, type CheckoutInput } from "../schema";

type Delivery = "pickup" | "shipping";
type Payment = "mercadopago" | "bank_transfer" | "cash_on_pickup";

const PAYMENT_UI: Record<
  Payment,
  { label: string; hint: string; icon: ReactNode }
> = {
  mercadopago: {
    label: "Mercado Pago",
    hint: "Tarjeta de crédito, débito o dinero en cuenta. Se acredita al instante.",
    icon: <CreditCard aria-hidden="true" />,
  },
  bank_transfer: {
    label: "Transferencia bancaria",
    hint: "Te mostramos los datos al confirmar. Lo preparamos cuando se acredita.",
    icon: <Landmark aria-hidden="true" />,
  },
  cash_on_pickup: {
    label: "Efectivo al retirar",
    hint: "Pagás en el local cuando lo buscás.",
    icon: <Banknote aria-hidden="true" />,
  },
};

export function CheckoutForm({
  defaults,
  delivery,
  payment,
  pickupText,
  shippingText,
  expectedTotalCents,
}: {
  /** The total shown next to the form; the server refuses if it changed. */
  expectedTotalCents: number;
  defaults: Pick<CheckoutInput, "firstName" | "lastName" | "email" | "phone"> &
    Partial<
      Pick<
        CheckoutInput,
        | "street"
        | "streetNumber"
        | "apartment"
        | "city"
        | "postalCode"
        | "addressNotes"
      >
    >;
  delivery: Delivery[];
  payment: Payment[];
  pickupText: string;
  shippingText: string;
}) {
  const id = useId();
  const [values, setValues] = useState<CheckoutInput>({
    ...defaults,
    delivery: delivery[0] ?? "pickup",
    payment: payment[0] ?? "bank_transfer",
    street: defaults.street ?? "",
    streetNumber: defaults.streetNumber ?? "",
    apartment: defaults.apartment ?? "",
    city: defaults.city ?? "CABA",
    postalCode: defaults.postalCode ?? "",
    addressNotes: defaults.addressNotes ?? "",
    notes: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const set = (key: keyof CheckoutInput) => (value: string) =>
    setValues((v) => ({ ...v, [key]: value }));
  const visiblePayments = payment.filter(
    (p) => p !== "cash_on_pickup" || values.delivery === "pickup",
  );
  const chosenPayment = visiblePayments.includes(values.payment as Payment)
    ? values.payment
    : visiblePayments[0];

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const input = { ...values, payment: chosenPayment ?? values.payment };
    const local = checkoutInputSchema.safeParse(input);
    if (!local.success) {
      setErrors(fieldErrors(local.error));
      setMessage("Revisá los datos marcados.");
      return;
    }
    setErrors({});
    setMessage(null);
    startTransition(async () => {
      const result = await placeOrder(input, expectedTotalCents);
      // On success the action redirects; we only get here on errors.
      setErrors(result.fieldErrors ?? {});
      setMessage(result.message);
    });
  }

  const field = (
    name: keyof CheckoutInput,
    label: string,
    props: React.ComponentProps<typeof Input> = {},
  ) => (
    <div className="grid content-start gap-1.5">
      <Label htmlFor={`${id}-${name}`}>{label}</Label>
      <Input
        id={`${id}-${name}`}
        name={name}
        value={String(values[name] ?? "")}
        onChange={(e) => set(name)(e.target.value)}
        aria-invalid={errors[name] ? true : undefined}
        aria-describedby={errors[name] ? `${id}-${name}-error` : undefined}
        {...props}
      />
      {errors[name] ? (
        <p id={`${id}-${name}-error`} className="text-destructive text-sm">
          {errors[name]}
        </p>
      ) : null}
    </div>
  );

  return (
    <form onSubmit={submit} noValidate className="grid gap-6">
      <Section title="Tus datos">
        <div className="grid gap-4 sm:grid-cols-2">
          {field("firstName", "Nombre", {
            autoComplete: "given-name",
            maxLength: 80,
          })}
          {field("lastName", "Apellido", {
            autoComplete: "family-name",
            maxLength: 80,
          })}
          {field("email", "Correo electrónico", {
            type: "email",
            autoComplete: "email",
            inputMode: "email",
          })}
          {field("phone", "Teléfono (WhatsApp)", {
            type: "tel",
            autoComplete: "tel",
            inputMode: "tel",
            placeholder: "11 5555-6666",
          })}
        </div>
      </Section>

      <Section title="Entrega">
        <div
          className="grid gap-2 sm:grid-cols-2"
          role="radiogroup"
          aria-label="Forma de entrega"
        >
          {delivery.map((d) => (
            <Choice
              key={d}
              name={`${id}-delivery`}
              checked={values.delivery === d}
              onChange={() => set("delivery")(d)}
              icon={
                d === "pickup" ? (
                  <Store aria-hidden="true" />
                ) : (
                  <Truck aria-hidden="true" />
                )
              }
              label={
                d === "pickup" ? "Retiro en el local" : "Envío a domicilio"
              }
              hint={d === "pickup" ? pickupText : shippingText}
            />
          ))}
        </div>
        {errors.delivery ? (
          <p className="text-destructive text-sm">{errors.delivery}</p>
        ) : null}
        {values.delivery === "shipping" ? (
          <div className="grid gap-4 sm:grid-cols-6">
            <div className="sm:col-span-4">
              {field("street", "Calle", {
                autoComplete: "address-line1",
                maxLength: 120,
              })}
            </div>
            <div className="sm:col-span-2">
              {field("streetNumber", "Altura", {
                inputMode: "numeric",
                maxLength: 10,
              })}
            </div>
            <div className="sm:col-span-2">
              {field("apartment", "Piso / depto (opcional)", { maxLength: 30 })}
            </div>
            <div className="sm:col-span-2">
              {field("city", "Localidad", {
                autoComplete: "address-level2",
                maxLength: 80,
              })}
            </div>
            <div className="sm:col-span-2">
              {field("postalCode", "Código postal (opcional)", {
                autoComplete: "postal-code",
                maxLength: 10,
              })}
            </div>
            <div className="sm:col-span-6">
              {field("addressNotes", "Indicaciones (opcional)", {
                maxLength: 200,
                placeholder: "Entre calles, timbre…",
              })}
            </div>
          </div>
        ) : null}
      </Section>

      <Section title="Pago">
        <div
          className="grid gap-2"
          role="radiogroup"
          aria-label="Medio de pago"
        >
          {visiblePayments.map((p) => (
            <Choice
              key={p}
              name={`${id}-payment`}
              checked={chosenPayment === p}
              onChange={() => set("payment")(p)}
              icon={PAYMENT_UI[p].icon}
              label={PAYMENT_UI[p].label}
              hint={PAYMENT_UI[p].hint}
            />
          ))}
        </div>
        {errors.payment ? (
          <p className="text-destructive text-sm">{errors.payment}</p>
        ) : null}
      </Section>

      <Section title="Comentarios (opcional)">
        <textarea
          aria-label="Comentarios para el local"
          rows={3}
          maxLength={500}
          value={values.notes}
          onChange={(e) => set("notes")(e.target.value)}
          className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 rounded-md border px-3 py-2 text-base outline-none focus-visible:ring-[3px] sm:text-sm"
        />
      </Section>

      <div className="grid gap-3">
        {message ? (
          <p role="alert" className="text-destructive text-sm">
            {message}
          </p>
        ) : null}
        <Button
          type="submit"
          size="lg"
          disabled={pending || visiblePayments.length === 0}
        >
          {pending ? (
            <Loader2 className="animate-spin" aria-hidden="true" />
          ) : (
            <Lock aria-hidden="true" />
          )}
          {chosenPayment === "mercadopago"
            ? "Ir a pagar con Mercado Pago"
            : "Confirmar pedido"}
        </Button>
        <p className="text-muted-foreground text-center text-xs">
          El precio final se confirma al crear el pedido y el stock queda
          reservado para vos.
        </p>
      </div>
    </form>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section
      aria-label={title}
      className="bg-card grid gap-4 rounded-xl border p-4 sm:p-6"
    >
      <h2 className="text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

function Choice({
  name,
  checked,
  onChange,
  icon,
  label,
  hint,
}: {
  name: string;
  checked: boolean;
  onChange: () => void;
  icon: ReactNode;
  label: string;
  hint: string;
}) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors [&_svg]:mt-0.5 [&_svg]:size-5 [&_svg]:shrink-0",
        checked
          ? "border-primary bg-primary/5 ring-primary ring-1"
          : "hover:bg-accent",
      )}
    >
      <input
        type="radio"
        name={name}
        checked={checked}
        onChange={onChange}
        className="sr-only"
      />
      <span className={checked ? "text-primary" : "text-muted-foreground"}>
        {icon}
      </span>
      <span className="grid gap-0.5">
        <span className="text-sm font-semibold">{label}</span>
        <span className="text-muted-foreground text-xs">{hint}</span>
      </span>
    </label>
  );
}
