import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { hashToken, newOrderToken, tokenMatches } =
  await import("@/features/checkout/order-access");

describe("guest order tokens", () => {
  it("are random, URL-safe and stored only as a SHA-256 hash", () => {
    const a = newOrderToken();
    const b = newOrderToken();
    expect(a.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(a.token).not.toBe(b.token);
    expect(a.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(a.hash).toBe(hashToken(a.token));
    expect(a.hash).not.toContain(a.token);
  });

  it("open only their own order", () => {
    const a = newOrderToken();
    const b = newOrderToken();
    expect(tokenMatches(a.token, a.hash)).toBe(true);
    expect(tokenMatches(b.token, a.hash)).toBe(false);
  });

  it.each([
    ["missing", undefined],
    ["null", null],
    ["empty", ""],
    ["too short", "abc"],
    ["one char off", "A".repeat(42)],
    ["invalid characters", `${"A".repeat(42)}=`],
    ["the hash itself", "0".repeat(64)],
  ])("reject a %s token without throwing", (_label, token) => {
    const { hash } = newOrderToken();
    expect(tokenMatches(token, hash)).toBe(false);
  });

  it("does not throw on a malformed stored hash", () => {
    const { token } = newOrderToken();
    expect(tokenMatches(token, "")).toBe(false);
    expect(tokenMatches(token, "abc")).toBe(false);
  });
});
