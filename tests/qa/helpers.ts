import { fileURLToPath } from "node:url";
import { expect, type Page } from "@playwright/test";
import { addSample, TEST_PASSPHRASE } from "../e2e/fixtures";

export const FIX = fileURLToPath(new URL("./fixtures/", import.meta.url));

/** Collects page errors, console errors and any request that leaves the app's origin. */
export function guard(page: Page, origin: string) {
  const errors: string[] = [], consoleErrors: string[] = [], outside: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
  page.on("request", (r) => {
    const u = r.url();
    if (!u.startsWith(origin) && !u.startsWith("data:") && !u.startsWith("blob:")) outside.push(u);
  });
  return { errors, consoleErrors, outside };
}

/** Fresh vault + finished setup + tour closed, landing on the dashboard. */
export async function freshVault(page: Page, password = TEST_PASSPHRASE) {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Set a password" })).toBeVisible();
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Repeat password").fill(password);
  await page.getByRole("button", { name: "Create" }).click();
  const next = page.getByRole("button", { name: /^Next/ });
  const start = page.getByRole("button", { name: /^Start/ });
  await expect(next).toBeVisible();
  for (let i = 0; i < 10 && !(await start.isVisible()); i++) await next.click();
  await start.click();
  await page.getByRole("button", { name: "Close tour" }).click();
  await expect(page.getByRole("button", { name: /^Start/ })).toHaveCount(0);
}

/** freshVault plus twelve sample companies, back on the dashboard. */
export async function fullVault(page: Page, password = TEST_PASSPHRASE) {
  await freshVault(page, password);
  await addSample(page);
  await page.evaluate(() => { location.hash = "/dashboard"; });
}
