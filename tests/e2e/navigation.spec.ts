import { expect, test } from "@playwright/test";
import { expectNoHorizontalOverflow } from "./helpers";

test("home shows the brand and leads to the catalog", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/Movilmar/);
  await expect(
    page.getByRole("link", { name: "Movilmar, ir al inicio" }),
  ).toBeVisible();
  await expectNoHorizontalOverflow(page);

  await page.getByRole("link", { name: "Ver catálogo" }).click();
  await expect(page).toHaveURL(/\/catalogo$/);
  await expect(page.getByRole("heading", { name: "Catálogo" })).toBeVisible();
});

test("unknown routes render the branded 404", async ({ page }) => {
  const response = await page.goto("/esta-pagina-no-existe");
  expect(response?.status()).toBe(404);
  await expect(
    page.getByRole("heading", { name: "No encontramos esta página" }),
  ).toBeVisible();
});

test("unknown products return 404 @data", async ({ page }) => {
  const response = await page.goto("/producto/no-existe-este-producto");
  expect(response?.status()).toBe(404);
});

test("theme toggle switches to dark mode and remembers it", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/ingresar");
  const html = page.locator("html");
  await expect(html).not.toHaveClass(/\bdark\b/);

  await page
    .getByRole("button", { name: "Cambiar entre modo claro y oscuro" })
    .click();
  await expect(html).toHaveClass(/\bdark\b/);

  await page.reload();
  await expect(html).toHaveClass(/\bdark\b/);
});

test("visitors never see the admin shortcut", async ({ page }) => {
  for (const path of ["/", "/ingresar"]) {
    await page.goto(path);
    await expect(
      page.getByRole("link", { name: "Administrar tienda" }),
    ).toHaveCount(0);
  }
});

test("an empty cart invites to browse the catalog", async ({ page }) => {
  await page.goto("/carrito");
  await expect(page.getByRole("heading", { name: "Tu carrito" })).toBeVisible();
  await expect(page.getByText("Tu carrito está vacío.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Carrito" })).toBeVisible();
});
