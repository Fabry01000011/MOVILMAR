import { z } from "zod";

const text = (max: number) =>
  z.string().trim().max(max, `Máximo ${max} caracteres`);
const optionalUrl = z
  .string()
  .trim()
  .max(300)
  .refine(
    (v) => v === "" || /^https:\/\/[^\s]+$/.test(v),
    "Pegá el enlace completo (https://…)",
  );

/**
 * Admin settings form. WhatsApp is stored in wa.me format (country code,
 * no + or spaces); the form accepts what people usually type and normalizes.
 */
export const settingsInputSchema = z
  .object({
    pickupHours: text(300),
    contactEmail: z.union([z.literal(""), z.email("Correo inválido").max(254)]),
    whatsapp: z
      .string()
      .trim()
      .max(30)
      .transform((v) => normalizeWhatsapp(v))
      .refine(
        (v) => v === "" || /^[0-9]{8,15}$/.test(v),
        "Ingresá el número con código de área, ej.: 11 5555-6666",
      ),
    instagramUrl: optionalUrl,
    facebookUrl: optionalUrl,
    pickupEnabled: z.boolean(),
    shippingEnabled: z.boolean(),
    mercadopagoEnabled: z.boolean(),
    bankTransferEnabled: z.boolean(),
    cashOnPickupEnabled: z.boolean(),
    bankTransferHolder: text(120),
    bankTransferBank: text(80),
    bankTransferAlias: z
      .string()
      .trim()
      .max(20)
      .refine(
        (v) => v === "" || /^[A-Za-z0-9.-]{6,20}$/.test(v),
        "El alias tiene de 6 a 20 letras, números, puntos o guiones",
      ),
    bankTransferCbu: z
      .string()
      .trim()
      .transform((v) => v.replace(/\D/g, ""))
      .refine(
        (v) => v === "" || v.length === 22,
        "El CBU/CVU tiene 22 números",
      ),
  })
  .superRefine((s, ctx) => {
    if (!s.pickupEnabled && !s.shippingEnabled) {
      ctx.addIssue({
        code: "custom",
        path: ["pickupEnabled"],
        message: "Dejá al menos una forma de entrega",
      });
    }
    if (
      s.bankTransferEnabled &&
      (!s.bankTransferHolder || (!s.bankTransferAlias && !s.bankTransferCbu))
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["bankTransferEnabled"],
        message:
          "Para ofrecer transferencia completá el titular y el alias o el CBU",
      });
    }
  });

export type SettingsInput = z.input<typeof settingsInputSchema>;

/** "+54 9 11 5555-6666", "11 5555 6666" -> "5491155556666". */
export function normalizeWhatsapp(input: string): string {
  let d = input.replace(/\D/g, "");
  if (d === "") return "";
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("54")) {
    d = d.slice(2);
    if (d.startsWith("9")) d = d.slice(1);
  }
  if (d.startsWith("0")) d = d.slice(1);
  return d.length === 10 ? `549${d}` : input.replace(/\D/g, "");
}
