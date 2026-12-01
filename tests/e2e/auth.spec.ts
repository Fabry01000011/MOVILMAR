import { expect, test } from "@playwright/test";
import { expectNoHorizontalOverflow } from "./helpers";

for (const path of [
  "/admin",
  "/admin/productos",
  "/admin/productos/nuevo",
  "/admin/categorias",
  "/admin/inventario",
  "/admin/pedidos",
  "/admin/clientes",
  "/admin/importar",
  "/admin/configuracion",
  "/admin/reportes",
  "/mi-cuenta",
]) {
  test(`anonymous visitors to ${path} are sent to sign in`, async ({
    page,
  }) => {
    await page.goto(path);
    await expect(page).toHaveURL(`/ingresar?next=${encodeURIComponent(path)}`);
    await expect(
      page.getByRole("heading", { name: "Ingresá a tu cuenta" }),
    ).toBeVisible();
  });
}

test("sign-in validates input before contacting the server", async ({
  page,
}) => {
  await page.goto("/ingresar");
  await expectNoHorizontalOverflow(page);

  await page.getByLabel("Correo electrónico").fill("no-es-un-correo");
  await page.getByRole("button", { name: "Ingresar", exact: true }).click();

  await expect(page.getByText("Ingresá un correo válido")).toBeVisible();
  await expect(page.getByText("Ingresá tu contraseña")).toBeVisible();
  // The typed email survives the failed submit; it is not wiped.
  await expect(page.getByLabel("Correo electrónico")).toHaveValue(
    "no-es-un-correo",
  );
});

test("sign-up rejects mismatched passwords and never echoes them", async ({
  page,
}) => {
  await page.goto("/registro");
  await expectNoHorizontalOverflow(page);

  await page.getByLabel("Nombre").fill("Ana");
  await page.getByLabel("Apellido").fill("Prueba");
  await page.getByLabel("Correo electrónico").fill("ana@example.com");
  await page.getByLabel("Contraseña (mínimo 8 caracteres)").fill("una-clave-1");
  await page.getByLabel("Repetí la contraseña").fill("otra-clave-2");
  await page.getByRole("button", { name: "Crear cuenta" }).click();

  await expect(page.getByText("Las contraseñas no coinciden")).toBeVisible();
  await expect(page.getByLabel("Nombre")).toHaveValue("Ana");
  await expect(page.getByLabel("Contraseña (mínimo 8 caracteres)")).toHaveValue(
    "",
  );
});

test("sign-in and sign-up link to each other", async ({ page }) => {
  await page.goto("/ingresar");
  await page.getByRole("link", { name: "Registrate" }).click();
  await expect(
    page.getByRole("heading", { name: "Creá tu cuenta" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Ingresá" }).click();
  await expect(
    page.getByRole("heading", { name: "Ingresá a tu cuenta" }),
  ).toBeVisible();
});
