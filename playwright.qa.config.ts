import { defineConfig, devices } from "@playwright/test";

/** Stress tests with fake data. Run: npx playwright test -c playwright.qa.config.ts (QA_URL overrides the target). */
export default defineConfig({
  testDir: "tests/qa",
  testMatch: /.*\.spec\.ts/,
  timeout: 120_000,
  workers: 2,
  reporter: [["list"]],
  outputDir: "qa-out/results",
  use: { baseURL: process.env.QA_URL ?? "http://127.0.0.1:4210", ...devices["Desktop Chrome"], screenshot: "only-on-failure" },
});
