import { z } from "zod";
import { parseArsToCents } from "@/lib/money";

/**
 * Product editor contract, shared by the form (instant feedback) and the
 * server action (the real check). The database validates again.
 *
 * The form works with strings, as typed; this schema turns them into the
 * database payload: prices in integer cents, empty strings into nulls.
 */

export const MAX_OPTIONS = 3;
export const MAX_VARIANTS = 100;

const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const SKU_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

/** "Funda Silicona 100% — iPhone 15" -> "funda-silicona-100-iphone-15" */
export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120)
    .replace(/-+$/g, "");
}

const optional = (max: number, message: string) =>
  z.string().trim().max(max, message);

const variantInput = z.object({
  id: z.uuid().optional(),
  sku: z
    .string()
    .trim()
    .regex(
      SKU_RE,
      "Usá letras, números, punto, guion o guion bajo (sin espacios)",
    ),
  options: z.tuple([
    optional(60, "Máximo 60 caracteres"),
    optional(60, "Máximo 60 caracteres"),
    optional(60, "Máximo 60 caracteres"),
  ]),
  price: z.string(),
  salePrice: z.string(),
  lowStockThreshold: z.string(),
  initialStock: z.string(),
  isActive: z.boolean(),
});

export const productInputSchema = z
  .object({
    id: z.uuid().optional(),
    name: z
      .string()
      .trim()
      .min(1, "Ingresá el nombre")
      .max(160, "Máximo 160 caracteres"),
    slug: z
      .string()
      .trim()
      .min(1, "Ingresá la dirección web")
      .max(120, "Máximo 120 caracteres")
      .regex(
        SLUG_RE,
        "Solo minúsculas, números y guiones (ej.: funda-iphone-15)",
      ),
    categoryId: z.union([z.uuid(), z.literal("")]),
    brand: optional(80, "Máximo 80 caracteres"),
    description: optional(10_000, "Máximo 10.000 caracteres"),
    optionNames: z.tuple([
      optional(40, "Máximo 40 caracteres"),
      optional(40, "Máximo 40 caracteres"),
      optional(40, "Máximo 40 caracteres"),
    ]),
    isActive: z.boolean(),
    isFeatured: z.boolean(),
    variants: z
      .array(variantInput)
      .min(1, "Agregá al menos una variante")
      .max(MAX_VARIANTS, `Máximo ${MAX_VARIANTS} variantes`),
  })
  .superRefine((p, ctx) => {
    const [n1, n2, n3] = p.optionNames;
    if ((n2 && !n1) || (n3 && !n2)) {
      ctx.addIssue({
        code: "custom",
        path: ["optionNames", n2 && !n1 ? 0 : 1],
        message: "Completá las opciones en orden",
      });
    }
    const names = [n1, n2, n3];
    if (
      new Set(names.filter(Boolean).map((n) => n.toLowerCase())).size !==
      names.filter(Boolean).length
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["optionNames", 1],
        message: "Las opciones no pueden repetirse",
      });
    }

    const skus = new Map<string, number>();
    const combos = new Map<string, number>();
    p.variants.forEach((v, i) => {
      const at = (field: string | number, ...rest: (string | number)[]) => [
        "variants",
        i,
        field,
        ...rest,
      ];

      names.forEach((name, d) => {
        const value = v.options[d];
        if (name && !value) {
          ctx.addIssue({
            code: "custom",
            path: at("options", d),
            message: `Ingresá ${name.toLowerCase()}`,
          });
        }
      });

      const sku = v.sku.toUpperCase();
      if (skus.has(sku))
        ctx.addIssue({
          code: "custom",
          path: at("sku"),
          message: "SKU repetido",
        });
      skus.set(sku, i);

      const combo = names
        .map((n, d) => (n ? (v.options[d] ?? "").toLowerCase() : ""))
        .join("\u0000");
      if (combos.has(combo)) {
        ctx.addIssue({
          code: "custom",
          path: n1 ? at("options", 0) : at("sku"),
          message: n1
            ? "Ya hay otra variante con esas opciones"
            : "Sin opciones, el producto lleva una sola variante",
        });
      }
      combos.set(combo, i);

      const price = parseArsToCents(v.price);
      if (price === null) {
        ctx.addIssue({
          code: "custom",
          path: at("price"),
          message: "Ingresá un precio válido",
        });
      }
      if (v.salePrice.trim() !== "") {
        const sale = parseArsToCents(v.salePrice);
        if (sale === null) {
          ctx.addIssue({
            code: "custom",
            path: at("salePrice"),
            message: "Precio inválido",
          });
        } else if (price !== null && sale >= price) {
          ctx.addIssue({
            code: "custom",
            path: at("salePrice"),
            message: "Debe ser menor al precio",
          });
        }
      }
      if (!isIntInRange(v.lowStockThreshold, 0, 9_999)) {
        ctx.addIssue({
          code: "custom",
          path: at("lowStockThreshold"),
          message: "Número entero, 0 o más",
        });
      }
      if (
        !v.id &&
        v.initialStock.trim() !== "" &&
        !isIntInRange(v.initialStock, 0, 100_000)
      ) {
        ctx.addIssue({
          code: "custom",
          path: at("initialStock"),
          message: "Número entero, 0 o más",
        });
      }
    });
  });

export type ProductInput = z.input<typeof productInputSchema>;
export type VariantInput = ProductInput["variants"][number];

function isIntInRange(text: string, min: number, max: number): boolean {
  if (!/^\d+$/.test(text.trim())) return false;
  const n = Number(text.trim());
  return n >= min && n <= max;
}

/** Validated input -> arguments for public.admin_save_product. */
export function toSavePayload(p: z.output<typeof productInputSchema>) {
  const names = p.optionNames.map((n) => n || null);
  return {
    product: {
      id: p.id ?? null,
      name: p.name,
      slug: p.slug,
      category_id: p.categoryId || null,
      brand: p.brand || null,
      description: p.description || null,
      option1_name: names[0],
      option2_name: names[1],
      option3_name: names[2],
      is_active: p.isActive,
      is_featured: p.isFeatured,
    },
    variants: p.variants.map((v, position) => ({
      id: v.id ?? null,
      sku: v.sku,
      option1_value: names[0] ? v.options[0] : null,
      option2_value: names[1] ? v.options[1] : null,
      option3_value: names[2] ? v.options[2] : null,
      price_ars_cents: parseArsToCents(v.price)!,
      sale_price_ars_cents: v.salePrice.trim()
        ? parseArsToCents(v.salePrice)
        : null,
      low_stock_threshold: Number(v.lowStockThreshold),
      initial_stock: v.id ? 0 : Number(v.initialStock || "0"),
      is_active: v.isActive,
      position,
    })),
  };
}

/** Zod issues -> { "variants.0.price": "message" } (first message per field). */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_form";
    out[key] ??= issue.message;
  }
  return out;
}
