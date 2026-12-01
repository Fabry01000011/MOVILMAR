import { expect, test } from "@playwright/test";

test("checkout with an empty cart goes back to the cart", async ({ page }) => {
  await page.goto("/checkout");
  await expect(page).toHaveURL(/\/carrito$/);
});

test.describe("payment endpoints", () => {
  // Only one project needs to hit raw HTTP endpoints.
  test.skip(({ isMobile }) => isMobile, "API checks run once");

  test("the Mercado Pago webhook rejects unsigned calls", async ({
    request,
  }) => {
    const response = await request.post(
      "/api/webhooks/mercadopago?type=payment&data.id=123",
      {
        data: { type: "payment", data: { id: "123" } },
      },
    );
    // 503 while credentials are not configured, 401 once they are.
    expect([401, 503]).toContain(response.status());
  });

  test("the reconcile job requires the cron secret", async ({ request }) => {
    const anonymous = await request.get("/api/cron/reconcile");
    expect(anonymous.status()).toBe(401);
    const forged = await request.get("/api/cron/reconcile", {
      headers: { authorization: "Bearer adivinanza" },
    });
    expect(forged.status()).toBe(401);
  });
});

test("orders cannot be opened without their link @data", async ({ page }) => {
  const response = await page.goto(
    "/pedido/00000000-0000-4000-8000-000000000000?t=" + "a".repeat(43),
  );
  expect(response?.status()).toBe(404);
});
