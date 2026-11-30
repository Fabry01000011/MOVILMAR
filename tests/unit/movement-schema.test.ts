import { describe, expect, it } from "vitest";
import { movementInputSchema } from "@/features/inventory/movement-schema";

const base = {
  variantId: "3389ef6b-a1a5-4fba-a1fe-e2e4dd8b0a5f",
  action: "restock" as const,
  quantity: "5",
  reason: "",
};

describe("movementInputSchema", () => {
  it("accepts a restock", () => {
    expect(movementInputSchema.safeParse(base).success).toBe(true);
  });

  it("rejects zero, negatives and decimals for directional movements", () => {
    for (const quantity of ["0", "-3", "2.5", "", "abc"]) {
      expect(movementInputSchema.safeParse({ ...base, quantity }).success).toBe(
        false,
      );
    }
  });

  it("allows counting zero units (the shelf is empty)", () => {
    expect(
      movementInputSchema.safeParse({ ...base, action: "count", quantity: "0" })
        .success,
    ).toBe(true);
  });

  it("requires a reason for losses", () => {
    expect(
      movementInputSchema.safeParse({ ...base, action: "loss" }).success,
    ).toBe(false);
    expect(
      movementInputSchema.safeParse({
        ...base,
        action: "loss",
        reason: "Llegó roto",
      }).success,
    ).toBe(true);
  });

  it("rejects movement types that only the system may record", () => {
    expect(
      movementInputSchema.safeParse({ ...base, action: "online_sale" }).success,
    ).toBe(false);
  });
});
