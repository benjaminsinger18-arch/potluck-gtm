import { expect, test } from "@playwright/test";
import { TEST_PASSPHRASE } from "./fixtures";

test("create vault, finish setup, reach dashboard with zero outside requests", async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  const outside: string[] = [];
  page.on("request", (r) => {
    const u = r.url();
    if (!u.startsWith(origin) && !u.startsWith("data:") && !u.startsWith("blob:")) outside.push(u);
  });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Set a password" })).toBeVisible();
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
  await page.getByLabel("Repeat password").fill(TEST_PASSPHRASE);
  await page.getByRole("button", { name: "Create" }).click();

  const next = page.getByRole("button", { name: /^Next/ });
  const start = page.getByRole("button", { name: /^Start/ });
  await expect(next).toBeVisible();
  for (let i = 0; i < 10 && !(await start.isVisible()); i++) await next.click();
  await start.click();
  await expect(page.getByRole("dialog", { name: "Tour" })).toBeVisible();
  await page.getByRole("button", { name: "Close tour" }).click();
  await expect(page.getByRole("button", { name: /^Start/ })).toHaveCount(0);

  await expect(page.getByRole("heading", { name: "Set a password" })).toHaveCount(0);
  await page.waitForLoadState("networkidle");

  await page.screenshot({ path: "test-results/dashboard.png" });
  expect(errors).toEqual([]);
  expect(outside).toEqual([]);
});

test("reload asks for the password and unlocks", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
  await page.getByLabel("Repeat password").fill(TEST_PASSPHRASE);
  await page.getByRole("button", { name: "Create" }).click();
  await expect(page.getByRole("heading", { name: "Set a password" })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await page.getByLabel("Password", { exact: true }).fill("wrong-password-123");
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(page.getByRole("alert")).not.toBeEmpty();
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back" })).toHaveCount(0);
});
