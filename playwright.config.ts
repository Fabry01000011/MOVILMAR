import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests.
 *
 *   pnpm test:e2e                                   # local prod build on :3000
 *   E2E_BASE_URL=https://<deploy>.vercel.app pnpm test:e2e   # any deployment
 *
 * Tests tagged @data need a reachable Supabase project with at least one
 * active product. They only read: no test writes to the database.
 * Set PLAYWRIGHT_CHROME_PATH to use a system Chrome instead of the
 * Playwright-managed browser.
 */
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const executablePath = process.env.PLAYWRIGHT_CHROME_PATH;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    locale: "es-AR",
    timezoneId: "America/Argentina/Buenos_Aires",
    trace: "retain-on-failure",
    launchOptions: executablePath ? { executablePath } : undefined,
  },
  projects: [
    { name: "mobile", use: { ...devices["Pixel 7"] } },
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: "pnpm start",
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 60_000,
      },
});
