import { z } from "zod";

const phone = z
  .string()
  .trim()
  .min(6, "Ingresá un teléfono con código de área")
  .max(30)
  .regex(/^[0-9+()\-\s]+$/, "Usá solo números");

export const profileInputSchema = z.object({
  firstName: z.string().trim().min(1, "Ingresá tu nombre").max(80),
  lastName: z.string().trim().min(1, "Ingresá tu apellido").max(80),
  phone: z.union([z.literal(""), phone]),
});
export type ProfileInput = z.input<typeof profileInputSchema>;

/** Mirrors the CHECK constraints of public.addresses. */
export const addressInputSchema = z.object({
  id: z.uuid().optional(),
  label: z.string().trim().max(40, "Máximo 40 caracteres"),
  recipientName: z.string().trim().min(1, "Ingresá quién recibe").max(120),
  phone,
  street: z.string().trim().min(1, "Ingresá la calle").max(120),
  streetNumber: z.string().trim().min(1, "Ingresá la altura").max(20),
  floorApartment: z.string().trim().max(40),
  city: z.string().trim().min(1, "Ingresá la localidad").max(80),
  province: z.string().trim().min(1, "Ingresá la provincia").max(80),
  postalCode: z
    .string()
    .trim()
    .min(4, "Ingresá el código postal")
    .max(10)
    .regex(/^[A-Za-z0-9]+$/, "Solo letras y números"),
  notes: z.string().trim().max(300, "Máximo 300 caracteres"),
});
export type AddressInput = z.input<typeof addressInputSchema>;
