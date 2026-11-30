import { z } from "zod";

/** Every movement type stored in inventory_movements, with its UI label. */
export const MOVEMENT_LABELS = {
  initial: "Carga inicial",
  restock: "Reposición",
  adjustment: "Ajuste",
  loss: "Baja / pérdida",
  in_store_sale: "Venta en el local",
  online_sale: "Venta online",
  order_return: "Devolución de pedido",
} as const;
export type MovementType = keyof typeof MOVEMENT_LABELS;

/** What the admin can record by hand. "count" becomes an adjustment in the database. */
export const MANUAL_ACTIONS = [
  { value: "restock", label: "Reposición", hint: "Entró mercadería: suma." },
  {
    value: "in_store_sale",
    label: "Venta en el local",
    hint: "Se vendió en el mostrador: resta.",
  },
  {
    value: "count",
    label: "Conteo",
    hint: "Escribí cuántas hay realmente; se ajusta la diferencia.",
  },
  {
    value: "loss",
    label: "Baja / pérdida",
    hint: "Roto, fallado o faltante: resta.",
  },
] as const;
export type ManualAction = (typeof MANUAL_ACTIONS)[number]["value"];

const wholeNumber = /^\d+$/;

export const movementInputSchema = z
  .object({
    variantId: z.uuid(),
    action: z.enum(["restock", "in_store_sale", "count", "loss"]),
    quantity: z.string().trim(),
    reason: z.string().trim().max(300, "Máximo 300 caracteres"),
  })
  .superRefine((m, ctx) => {
    const valid = wholeNumber.test(m.quantity) && Number(m.quantity) <= 100_000;
    if (!valid) {
      ctx.addIssue({
        code: "custom",
        path: ["quantity"],
        message: "Ingresá un número entero",
      });
    } else if (m.action !== "count" && Number(m.quantity) === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["quantity"],
        message: "Tiene que ser mayor a 0",
      });
    }
    if (m.action === "loss" && m.reason === "") {
      ctx.addIssue({
        code: "custom",
        path: ["reason"],
        message: "Contá qué pasó (ej.: llegó fallado)",
      });
    }
  });

export type MovementInput = z.input<typeof movementInputSchema>;
