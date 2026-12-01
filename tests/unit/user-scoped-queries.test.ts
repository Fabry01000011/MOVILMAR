import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Regression guard. RLS lets admins read every customer's profile, addresses
 * and orders (the panel needs it), so "my" queries that relied on RLS alone
 * showed another customer's data in an admin's account page. Every "my" query
 * must take the user id and filter by it explicitly.
 */
const ROOT = join(__dirname, "../..");

function exportedFunctions(source: string) {
  const re = /^export async function (\w+)\(([^)]*)\)/gm;
  const out: { name: string; params: string; body: string }[] = [];
  const matches = [...source.matchAll(re)];
  matches.forEach((m, i) => {
    const end = matches[i + 1]?.index ?? source.length;
    out.push({
      name: m[1] ?? "",
      params: m[2] ?? "",
      body: source.slice(m.index, end),
    });
  });
  return out;
}

describe("account queries are scoped to the signed-in user", () => {
  const source = readFileSync(
    join(ROOT, "src/features/account/queries.ts"),
    "utf8",
  );
  const fns = exportedFunctions(source);

  it("finds the account queries", () => {
    expect(fns.map((f) => f.name).sort()).toEqual(
      ["getMyProfile", "listMyAddresses", "listMyOrders"].sort(),
    );
  });

  for (const fn of fns) {
    it(`${fn.name} takes the user id and filters by it`, () => {
      expect(fn.params).toMatch(/^userId: string$/);
      expect(fn.body).toMatch(/\.eq\("(?:id|user_id)", userId\)/);
    });
  }

  it("checkout pre-fills only the buyer's own default address", () => {
    const page = readFileSync(
      join(ROOT, "src/app/(store)/checkout/page.tsx"),
      "utf8",
    );
    const query = page.slice(page.indexOf('.from("addresses")'));
    expect(query.slice(0, 400)).toContain('.eq("user_id", user.id)');
  });

  it("the address limit counts only the user's own addresses", () => {
    const actions = readFileSync(
      join(ROOT, "src/features/account/actions.ts"),
      "utf8",
    );
    const count = actions.slice(actions.indexOf('count: "exact"'));
    expect(count.slice(0, 120)).toContain('.eq("user_id", user.id)');
  });
});
