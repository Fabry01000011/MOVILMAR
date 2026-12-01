import { expect, test } from "@playwright/test";

test("pages are sent with the baseline security headers", async ({
  request,
}) => {
  for (const path of ["/", "/catalogo", "/ingresar"]) {
    const response = await request.get(path);
    const headers = response.headers();
    expect(headers["x-frame-options"], path).toBe("DENY");
    expect(headers["x-content-type-options"], path).toBe("nosniff");
    expect(headers["referrer-policy"], path).toBe(
      "strict-origin-when-cross-origin",
    );
    expect(headers["content-security-policy"], path).toContain(
      "frame-ancestors 'none'",
    );
    expect(headers["permissions-policy"], path).toContain("camera=()");
  }
});

test("the reconcile endpoint refuses calls without the cron secret", async ({
  request,
}) => {
  const anonymous = await request.get("/api/cron/reconcile");
  expect(anonymous.status()).toBe(401);
  const forged = await request.get("/api/cron/reconcile", {
    headers: { authorization: "Bearer not-the-secret" },
  });
  expect(forged.status()).toBe(401);
});
