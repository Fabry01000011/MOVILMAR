import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { clientIp, rateLimitKey } = await import("@/lib/rate-limit");

describe("clientIp", () => {
  it("takes the first X-Forwarded-For entry", () => {
    const h = new Headers({ "x-forwarded-for": " 181.1.2.3 , 10.0.0.1" });
    expect(clientIp(h)).toBe("181.1.2.3");
  });

  it("falls back to X-Real-IP, then null", () => {
    expect(clientIp(new Headers({ "x-real-ip": "2800:810::1" }))).toBe(
      "2800:810::1",
    );
    expect(clientIp(new Headers())).toBeNull();
    expect(clientIp(new Headers({ "x-forwarded-for": " " }))).toBeNull();
  });
});

describe("rateLimitKey", () => {
  it("is stable per IP and secret, and does not contain the IP", () => {
    const a = rateLimitKey("181.1.2.3", "secret-1");
    expect(rateLimitKey("181.1.2.3", "secret-1")).toBe(a);
    expect(a).not.toContain("181");
    expect(a.length).toBeLessThanOrEqual(128);
  });

  it("differs across IPs and secrets", () => {
    const a = rateLimitKey("181.1.2.3", "secret-1");
    expect(rateLimitKey("181.1.2.4", "secret-1")).not.toBe(a);
    expect(rateLimitKey("181.1.2.3", "secret-2")).not.toBe(a);
    expect(rateLimitKey(null, "secret-1")).toBe(rateLimitKey(null, "secret-1"));
  });
});
