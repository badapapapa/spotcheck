import { defineConfig, devices, type Project } from "@playwright/test";

/** Chromium: `npm run e2e`, and CI's "Playwright smoke tests" job. */
const chromium: Project[] = [
  { name: "mobile", use: { ...devices["Pixel 7"] } },
  { name: "desktop", use: { ...devices["Desktop Chrome"] } },
  // The same pages for a German-language browser in Berlin and an
  // English one in Los Angeles (16 hours behind Singapore): number input,
  // dates and "today" must not depend on either.
  {
    name: "de-DE",
    use: {
      ...devices["Desktop Chrome"],
      locale: "de-DE",
      timezoneId: "Europe/Berlin",
    },
  },
  {
    name: "los-angeles",
    use: {
      ...devices["Desktop Chrome"],
      locale: "en-US",
      timezoneId: "America/Los_Angeles",
    },
  },
];

/**
 * WebKit, the engine every iPhone browser uses: `npm run e2e:webkit`, and its
 * own CI job. Kept out of `npm run e2e` because it needs a separate browser
 * download. It is Playwright's build of WebKit, not Safari itself.
 */
const webkit: Project[] = [
  {
    name: "mobile-safari",
    use: { ...devices["iPhone 17"] },
    // Playwright has no mouse wheel in mobile WebKit, and phones have none.
    grepInvert: /the mouse wheel doesn't change a focused number/,
  },
];

// Smoke tests against the built static site (run `npm run build` first).
export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: "http://localhost:4173",
    // In CI, a test that fails once is retried with a trace (each action,
    // the DOM, network and console), so a flake comes with evidence. The
    // traces are uploaded only when a run fails (.github/workflows/ci.yml).
    trace: process.env.CI ? "on-first-retry" : "off",
  },
  projects: process.env.E2E_ENGINE === "webkit" ? webkit : chromium,
  webServer: {
    command: "node scripts/serve-out.ts",
    url: "http://localhost:4173",
    reuseExistingServer: !process.env.CI,
  },
});
