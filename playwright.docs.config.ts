import { defineConfig, devices } from "@playwright/test";
import base from "./playwright.config";

/** Screenshots for docs/guide.md: `npm run shots`. Not part of the test suite. */
export default defineConfig({ ...base, testDir: "tests/docs", use: { ...base.use, ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, colorScheme: "light",
  // The liquid glass needs a real GPU.
  launchOptions: { args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] } } });
