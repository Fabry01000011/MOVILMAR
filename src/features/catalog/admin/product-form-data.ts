import { centsToInput } from "@/lib/money";
import type { CategoryChoice, VariantStock } from "./product-form";
import type { ProductInput } from "./product-schema";
import type { AdminCategoryOption, AdminProductDetail } from "./queries";

export function categoryChoices(
  options: AdminCategoryOption[],
): CategoryChoice[] {
  return options.map((c) => ({
    id: c.id,
    label: `${c.parentId ? "— " : ""}${c.name}${c.isActive ? "" : " (oculta)"}`,
  }));
}

export const EMPTY_PRODUCT: ProductInput = {
  name: "",
  slug: "",
  categoryId: "",
  brand: "",
  description: "",
  optionNames: ["", "", ""],
  isActive: false,
  isFeatured: false,
  variants: [
    {
      sku: "",
      options: ["", "", ""],
      price: "",
      salePrice: "",
      lowStockThreshold: "2",
      initialStock: "",
      isActive: true,
    },
  ],
};

export function toFormInput(p: AdminProductDetail): ProductInput {
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    categoryId: p.categoryId ?? "",
    brand: p.brand ?? "",
    description: p.description ?? "",
    optionNames: p.optionNames,
    isActive: p.isActive,
    isFeatured: p.isFeatured,
    variants: p.variants.map((v) => ({
      id: v.id,
      sku: v.sku,
      options: v.options,
      price: centsToInput(v.priceCents),
      salePrice:
        v.salePriceCents === null ? "" : centsToInput(v.salePriceCents),
      lowStockThreshold: String(v.lowStockThreshold),
      initialStock: "",
      isActive: v.isActive,
    })),
  };
}

export function stockByVariant(
  p: AdminProductDetail,
): Record<string, VariantStock> {
  return Object.fromEntries(
    p.variants.map((v) => [
      v.id,
      { onHand: v.stockOnHand, reserved: v.stockReserved },
    ]),
  );
}
