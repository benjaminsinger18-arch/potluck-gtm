import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  use: { baseURL: "http://127.0.0.1:4199", ...devices["Desktop Chrome"] },
  webServer: {
    command: "npm run build -w @potluck/web && npx -w @potluck/web vite preview --host 127.0.0.1 --port 4199 --strictPort --bypass-lock",
    env: { POTLUCK_RESET: "1", POTLUCK_RELAY: "1" }, // the reset and Apollo screens; tests answer for the server
    url: "http://127.0.0.1:4199",
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
