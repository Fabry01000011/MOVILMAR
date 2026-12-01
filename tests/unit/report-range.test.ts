import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { rangeDates, todayInBuenosAires } =
  await import("@/features/analytics/report");

describe("report ranges", () => {
  it("uses the Buenos Aires calendar day, not UTC", () => {
    // 01:30 UTC on Dec 2 is still Dec 1 in Buenos Aires (UTC-3).
    expect(todayInBuenosAires(new Date("2026-12-02T01:30:00Z"))).toBe(
      "2026-12-01",
    );
  });

  it("includes today in the window", () => {
    expect(rangeDates("7", new Date("2026-12-01T15:00:00Z"))).toEqual({
      from: "2026-11-25",
      to: "2026-12-01",
    });
    expect(rangeDates("30", new Date("2026-03-01T15:00:00Z")).from).toBe(
      "2026-01-31",
    );
  });
});
