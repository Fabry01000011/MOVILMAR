import { expect, test, type Page } from "@playwright/test";
import { expectNoHorizontalOverflow, productLinks } from "./helpers";

// These tests read the live catalog, so they avoid hard-coding products:
// they take whatever the store shows and check behavior around it.
test.describe("catalog @data", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/catalogo");
    const count = await productLinks(page).count();
    test.skip(count === 0, "the catalog has no active products");
  });

  test("lists products without horizontal overflow", async ({ page }) => {
    await expect(page.locator("#results-heading")).toHaveText(/\d+ productos?/);
    await expectNoHorizontalOverflow(page);
  });

  test("search finds a product by a word of its name", async ({ page }) => {
    const name = (await productLinks(page).first().innerText()).trim();
    const word = longestWord(name);

    await openFilters(page);
    await visibleFilters(page).getByLabel("Buscar").fill(word.toUpperCase());
    await visibleFilters(page)
      .getByRole("button", { name: "Aplicar filtros" })
      .click();

    await expect(page).toHaveURL(/[?&]q=/);
    await expect(
      productLinks(page).filter({ hasText: word }).first(),
    ).toBeVisible();
  });

  test("a search with no matches shows the empty state", async ({ page }) => {
    await page.goto("/catalogo?q=zzzz-no-existe-zzzz");
    await expect(productLinks(page)).toHaveCount(0);
    await expect(page.getByText(/no encontramos/i).first()).toBeVisible();
  });

  test("invalid filter values are ignored instead of failing", async ({
    page,
  }) => {
    const response = await page.goto(
      "/catalogo?min=abc&max=-5&orden=hackeo&pagina=0",
    );
    expect(response?.status()).toBe(200);
    await expect(page.locator("#results-heading")).toBeVisible();
  });

  test("category chips filter the catalog", async ({ page }) => {
    const chips = page
      .getByRole("navigation", { name: "Categorías" })
      .getByRole("link");
    test.skip((await chips.count()) < 2, "no categories to filter by");

    const chip = chips.nth(1);
    const label = (await chip.innerText()).trim();
    await chip.click();
    await expect(page).toHaveURL(/\/categoria\//);
    await expect(chip).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(label);
  });

  test("product page shows price and lets the shopper pick a variant", async ({
    page,
  }) => {
    const productPage = await findProductWithChoice(page);
    test.skip(!productPage, "no product has two selectable options");

    await expect(
      page.locator('script[type="application/ld+json"]'),
    ).toHaveCount(1);
    await expectNoHorizontalOverflow(page);

    const options = page.locator("fieldset button:not([disabled])");
    const target = options.and(page.locator('[aria-pressed="false"]')).first();
    const value = (await target.innerText()).trim();
    await target.click();

    await expect(target).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("fieldset legend").first()).toContainText(value);
    // Buying is not enabled until the cart ships (Sprint 3).
    await expect(
      page.getByRole("button", { name: "Agregar al carrito" }),
    ).toBeDisabled();
  });
});

function longestWord(text: string) {
  return text.split(/[^\p{L}\p{N}]+/u).sort((a, b) => b.length - a.length)[0]!;
}

// Desktop renders the filter form in a sidebar; mobile collapses it.
function visibleFilters(page: Page) {
  return page
    .getByRole("complementary", { name: "Filtros" })
    .locator("form")
    .filter({ visible: true });
}

async function openFilters(page: Page) {
  const summary = page.getByText("Filtros y orden");
  if (await summary.isVisible()) await summary.click();
}

async function findProductWithChoice(page: Page) {
  const hrefs = await productLinks(page).evaluateAll((links) =>
    links.map((a) => a.getAttribute("href")!),
  );
  for (const href of [...new Set(hrefs)]) {
    await page.goto(href);
    const enabled = page
      .locator("fieldset")
      .first()
      .locator("button:not([disabled])");
    if ((await enabled.count()) >= 2) return href;
  }
  return null;
}
