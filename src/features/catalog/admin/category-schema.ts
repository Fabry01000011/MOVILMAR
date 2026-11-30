import { z } from "zod";

/** Category editor contract, shared by the form and the server action. */
export const categoryInputSchema = z
  .object({
    id: z.uuid().optional(),
    name: z
      .string()
      .trim()
      .min(1, "Ingresá el nombre")
      .max(80, "Máximo 80 caracteres"),
    slug: z
      .string()
      .trim()
      .min(1, "Ingresá la dirección web")
      .max(120, "Máximo 120 caracteres")
      .regex(
        /^[a-z0-9]+(-[a-z0-9]+)*$/,
        "Solo minúsculas, números y guiones (ej.: fundas-iphone)",
      ),
    parentId: z.union([z.uuid(), z.literal("")]),
    description: z.string().trim().max(500, "Máximo 500 caracteres"),
    isActive: z.boolean(),
  })
  .refine((c) => !c.id || c.parentId !== c.id, {
    path: ["parentId"],
    message: "Una categoría no puede estar dentro de sí misma",
  });

export type CategoryInput = z.input<typeof categoryInputSchema>;
