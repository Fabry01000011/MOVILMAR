import { describe, expect, it } from "vitest";
import { pricesChanged } from "@/features/checkout/price-guard";

describe("pricesChanged", () => {
  it("passes when the buyer saw the current total", () => {
    expect(pricesChanged(250_000, { subtotalCents: 250_000 })).toBe(false);
  });

  it("stops the order when the total moved either way", () => {
    expect(pricesChanged(250_000, { subtotalCents: 260_000 })).toBe(true);
    expect(pricesChanged(250_000, { subtotalCents: 240_000 })).toBe(true);
  });

  it.each([undefined, null, "250000", 2500.5, -1, Number.NaN, Infinity])(
    "treats %s as a mismatch",
    (value) => {
      expect(pricesChanged(value, { subtotalCents: 250_000 })).toBe(true);
    },
  );
});
