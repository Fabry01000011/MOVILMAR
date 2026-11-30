import { describe, expect, it } from "vitest";
import { safeRedirectPath } from "@/features/auth/safe-redirect";

describe("safeRedirectPath", () => {
  it.each([
    "/",
    "/mi-cuenta",
    "/admin/pedidos?estado=pending",
    "/producto/a#b",
  ])("accepts same-origin path %s", (path) => {
    expect(safeRedirectPath(path)).toBe(path);
  });

  it.each([
    null,
    undefined,
    "",
    "https://evil.com",
    "//evil.com",
    "/\\evil.com",
    "javascript:alert(1)",
    "mi-cuenta",
    "/\nset-cookie",
  ])("rejects %s", (value) => {
    expect(safeRedirectPath(value, "/fallback")).toBe("/fallback");
  });
});
