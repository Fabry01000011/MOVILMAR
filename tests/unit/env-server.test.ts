import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

async function loadEnv(vars: Record<string, string | undefined>) {
  vi.resetModules();
  for (const [k, v] of Object.entries(vars)) vi.stubEnv(k, v as string);
  const { getServerEnv } = await import("@/lib/env.server");
  return getServerEnv();
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("getServerEnv", () => {
  it("treats blank optional secrets as not configured", async () => {
    const env = await loadEnv({
      SUPABASE_SECRET_KEY: "sb_secret_x",
      MERCADOPAGO_ACCESS_TOKEN: "  ",
      CRON_SECRET: "",
    });
    expect(env.MERCADOPAGO_ACCESS_TOKEN).toBeUndefined();
    expect(env.CRON_SECRET).toBeUndefined();
  });

  it("ignores malformed optional secrets instead of crashing the store", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const env = await loadEnv({
      SUPABASE_SECRET_KEY: "sb_secret_x",
      MERCADOPAGO_ACCESS_TOKEN: "pegué-cualquier-cosa",
      CRON_SECRET: "corto",
    });
    expect(env.MERCADOPAGO_ACCESS_TOKEN).toBeUndefined();
    expect(env.CRON_SECRET).toBeUndefined();
    const messages = warn.mock.calls.map((c) => String(c[0]));
    expect(
      messages.some((m) => m.includes("MERCADOPAGO_ACCESS_TOKEN ignored")),
    ).toBe(true);
    // The rejected value itself is never logged.
    expect(messages.join(" ")).not.toContain("pegué-cualquier-cosa");
  });

  it("accepts well-formed values", async () => {
    const env = await loadEnv({
      SUPABASE_SECRET_KEY: "sb_secret_x",
      MERCADOPAGO_ACCESS_TOKEN:
        "APP_USR-1234567890123456-120100-abcdef0123456789abcdef0123456789-123456",
      MERCADOPAGO_WEBHOOK_SECRET: "0123456789abcdef0123",
      CRON_SECRET: "x".repeat(40),
    });
    expect(env.MERCADOPAGO_ACCESS_TOKEN).toMatch(/^APP_USR-/);
    expect(env.CRON_SECRET).toHaveLength(40);
  });

  it("still requires the Supabase secret key", async () => {
    await expect(loadEnv({ SUPABASE_SECRET_KEY: "" })).rejects.toThrow();
  });
});
