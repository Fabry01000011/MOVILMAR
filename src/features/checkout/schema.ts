import { z } from "zod";

/** Checkout form. Items never come from here: the server reads the cart. */
export const checkoutInputSchema = z
  .object({
    firstName: z.string().trim().min(1, "Ingresá tu nombre").max(80),
    lastName: z.string().trim().min(1, "Ingresá tu apellido").max(80),
    email: z.email("Ingresá un correo válido").trim().toLowerCase().max(254),
    phone: z
      .string()
      .trim()
      .min(6, "Ingresá un teléfono con código de área")
      .max(30)
      .regex(/^[0-9+()\-\s]+$/, "Usá solo números"),
    delivery: z.enum(["pickup", "shipping"], {
      message: "Elegí cómo recibir tu pedido",
    }),
    payment: z.enum(["mercadopago", "bank_transfer", "cash_on_pickup"], {
      message: "Elegí cómo pagar",
    }),
    street: z.string().trim().max(120),
    streetNumber: z.string().trim().max(10),
    apartment: z.string().trim().max(30),
    city: z.string().trim().max(80),
    postalCode: z.string().trim().max(10),
    addressNotes: z.string().trim().max(200),
    notes: z.string().trim().max(500, "Máximo 500 caracteres"),
  })
  .superRefine((c, ctx) => {
    if (c.payment === "cash_on_pickup" && c.delivery !== "pickup") {
      ctx.addIssue({
        code: "custom",
        path: ["payment"],
        message: "El efectivo es solo para retiro en el local",
      });
    }
    if (c.delivery === "shipping") {
      if (!c.street)
        ctx.addIssue({
          code: "custom",
          path: ["street"],
          message: "Ingresá la calle",
        });
      if (!c.streetNumber)
        ctx.addIssue({
          code: "custom",
          path: ["streetNumber"],
          message: "Ingresá la altura",
        });
      if (!c.city)
        ctx.addIssue({
          code: "custom",
          path: ["city"],
          message: "Ingresá la localidad",
        });
    }
  });

export type CheckoutInput = z.input<typeof checkoutInputSchema>;

export function shippingAddress(c: z.output<typeof checkoutInputSchema>) {
  if (c.delivery !== "shipping") return null;
  return {
    street: c.street,
    number: c.streetNumber,
    apartment: c.apartment || null,
    city: c.city,
    postal_code: c.postalCode || null,
    notes: c.addressNotes || null,
  };
}
