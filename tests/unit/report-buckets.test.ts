import { describe, expect, it } from "vitest";
import { niceMax, toBuckets } from "@/features/analytics/buckets";

const day = (d: string, revenue = 100, orders = 1) => ({
  day: d,
  revenue_cents: revenue,
  orders,
});

describe("toBuckets", () => {
  it("keeps short ranges daily with readable labels", () => {
    expect(toBuckets([day("2026-12-01")])).toEqual([
      { key: "2026-12-01", label: "1 dic", revenueCents: 100, orders: 1 },
    ]);
  });

  it("groups long ranges by month and keeps totals", () => {
    const days = Array.from({ length: 100 }, (_, i) => {
      const d = new Date(Date.UTC(2026, 0, 1 + i));
      return day(d.toISOString().slice(0, 10));
    });
    const buckets = toBuckets(days);
    expect(buckets.map((b) => b.label)).toEqual([
      "ene 26",
      "feb 26",
      "mar 26",
      "abr 26",
    ]);
    expect(buckets.reduce((s, b) => s + b.orders, 0)).toBe(100);
  });
});

describe("niceMax", () => {
  it.each([
    [0, 1],
    [7, 10],
    [1_200_000, 2_000_000],
    [2_400_000, 2_500_000],
    [5_000_000, 5_000_000],
  ])("%d -> %d", (v, out) => expect(niceMax(v)).toBe(out));
});
