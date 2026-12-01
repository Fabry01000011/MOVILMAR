import { describe, expect, it } from "vitest";
import { isAuthorizedBearer } from "@/lib/bearer";

const SECRET = "s".repeat(40);

describe("isAuthorizedBearer", () => {
  it("accepts the exact header", () => {
    expect(isAuthorizedBearer(`Bearer ${SECRET}`, SECRET)).toBe(true);
  });

  it("fails closed when the secret is not configured", () => {
    expect(isAuthorizedBearer("Bearer ", undefined)).toBe(false);
    expect(isAuthorizedBearer("Bearer ", "")).toBe(false);
  });

  it.each([
    ["missing header", null],
    ["empty header", ""],
    ["wrong secret, same length", `Bearer ${"x".repeat(40)}`],
    ["prefix of the secret", `Bearer ${SECRET.slice(0, 39)}`],
    ["secret plus extra", `Bearer ${SECRET}x`],
    ["other scheme", `Basic ${SECRET}`],
    ["lowercase scheme", `bearer ${SECRET}`],
    ["raw secret", SECRET],
  ])("rejects %s", (_label, header) => {
    expect(isAuthorizedBearer(header, SECRET)).toBe(false);
  });
});
