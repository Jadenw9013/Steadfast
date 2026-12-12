import { defineConfig, devices } from "@playwright/test";

/** Real UI components, synthetic transport only. Never loads environment files,
 * starts Next/Prisma, or points at a production account. */
export default defineConfig({
  testDir: "./tests/mobile",
  testMatch: "**/*.spec.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 30_000,
  reporter: [["list"], ["html", { outputFolder: "mobile-test-report", open: "never" }]],
  outputDir: "mobile-test-results",
  use: {
    baseURL: "http://127.0.0.1:4192",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "mobile-chromium", use: { ...devices["iPhone 13"], browserName: "chromium" } },
    { name: "mobile-webkit", use: { ...devices["iPhone 13"], browserName: "webkit" } },
  ],
  webServer: {
    command: "node tests/mobile/fixture-server.mjs",
    url: "http://127.0.0.1:4192/health",
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
