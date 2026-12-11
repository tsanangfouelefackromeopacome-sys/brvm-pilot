import { defineConfig, devices } from "@playwright/test";

/**
 * Tests de bout en bout (navigateur réel) contre l'application et la base
 * Supabase LOCALE, avec les comptes de démonstration du seed.
 *
 *   npm run db:start && npm run db:reset   # base locale + données de démonstration
 *   npm run test:e2e                       # démarre `next dev` si besoin
 *
 * PLAYWRIGHT_BASE_URL : cible déjà démarrée (ex. build de production locale).
 * PLAYWRIGHT_CHROMIUM_EXECUTABLE : binaire Chromium à utiliser (environnements sans navigateurs Playwright installés).
 */
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL,
    locale: "fr-FR",
    timezoneId: "Africa/Abidjan",
    screenshot: "only-on-failure",
    launchOptions: { executablePath },
  },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    { name: "public", testMatch: /public\.spec\.ts/, use: { ...devices["Desktop Chrome"], launchOptions: { executablePath } } },
    {
      name: "membre",
      testMatch: /membre\.spec\.ts/,
      dependencies: ["setup"],
      use: { ...devices["Desktop Chrome"], launchOptions: { executablePath }, storageState: "tests/e2e/.auth/membre.json" },
    },
    {
      name: "administrateur",
      testMatch: /admin\.spec\.ts/,
      dependencies: ["setup"],
      use: { ...devices["Desktop Chrome"], launchOptions: { executablePath }, storageState: "tests/e2e/.auth/admin.json" },
    },
    {
      name: "mobile",
      testMatch: /mobile\.spec\.ts/,
      dependencies: ["setup"],
      use: { ...devices["Pixel 7"], launchOptions: { executablePath }, storageState: "tests/e2e/.auth/membre.json" },
    },
  ],
  webServer: process.env.PLAYWRIGHT_BASE_URL
    ? undefined
    : { command: "npm run dev", url: baseURL, reuseExistingServer: true, timeout: 120_000 },
});
