import { describe, expect, it } from "vitest";
import { fetchAllRows } from "@/lib/supabase/fetch-all";

/** A fake table behind a server that caps each response at `cap` rows. */
function table(total: number, cap: number) {
  const rows = Array.from({ length: total }, (_, i) => i);
  const calls: [number, number][] = [];
  const page = async (from: number, to: number) => {
    calls.push([from, to]);
    return {
      data: rows.slice(from, Math.min(to + 1, from + cap)),
      error: null,
    };
  };
  return { rows, calls, page };
}

describe("fetchAllRows", () => {
  it("returns every row past the 1000-row cap", async () => {
    const t = table(2503, 1000);
    expect(await fetchAllRows(t.page)).toEqual(t.rows);
  });

  it("stays complete when the server cap is lower than the page size", async () => {
    const t = table(1010, 300);
    const got = await fetchAllRows(t.page, { pageSize: 1000 });
    expect(got).toEqual(t.rows);
    expect(t.calls[1]).toEqual([300, 1299]);
  });

  it("handles empty tables and exact multiples", async () => {
    expect(await fetchAllRows(table(0, 1000).page)).toEqual([]);
    const t = table(2000, 1000);
    expect(await fetchAllRows(t.page)).toHaveLength(2000);
  });

  it("surfaces errors and runaway queries", async () => {
    await expect(
      fetchAllRows(async () => ({ data: null, error: { message: "boom" } })),
    ).rejects.toThrow("boom");
    await expect(
      fetchAllRows(table(5000, 1000).page, { maxRows: 2000 }),
    ).rejects.toThrow("more than 2000");
  });
});
