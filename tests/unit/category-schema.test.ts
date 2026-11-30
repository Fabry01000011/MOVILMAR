import { describe, expect, it } from "vitest";
import { categoryInputSchema } from "@/features/catalog/admin/category-schema";

const base = {
  name: "Fundas",
  slug: "fundas",
  parentId: "",
  description: "",
  isActive: true,
};

describe("categoryInputSchema", () => {
  it("accepts a top-level category", () => {
    expect(categoryInputSchema.safeParse(base).success).toBe(true);
  });

  it("rejects a category placed inside itself", () => {
    const id = "ca000000-0000-4000-8000-000000000001";
    const r = categoryInputSchema.safeParse({ ...base, id, parentId: id });
    expect(r.success).toBe(false);
  });

  it("rejects slugs with spaces or capitals", () => {
    expect(
      categoryInputSchema.safeParse({ ...base, slug: "Fundas iPhone" }).success,
    ).toBe(false);
  });
});
