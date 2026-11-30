import { expect, type Page } from "@playwright/test";

/** Fails if the page can be scrolled sideways (the most common mobile bug). */
export async function expectNoHorizontalOverflow(page: Page) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth, "page scrolls horizontally").toBeLessThanOrEqual(
    clientWidth,
  );
}

/** Product links in the result grid, in display order. */
export function productLinks(page: Page) {
  return page.locator('main a[href^="/producto/"]');
}
