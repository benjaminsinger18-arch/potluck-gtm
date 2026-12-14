import { test, type Page } from "@playwright/test";
import { TEST_PASSPHRASE } from "../e2e/fixtures";

const OUT = "docs/img";
const ROUTES = ["dashboard", "accounts", "scoring", "lookalike", "signals", "playbook", "settings"] as const;

async function settle(page: Page) {
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1200);
}

test("capture screens", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await settle(page);
  await page.screenshot({ path: `${OUT}/gate.png` });
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
  await page.getByLabel("Repeat password").fill(TEST_PASSPHRASE);
  await page.getByRole("button", { name: "Create" }).click();
  await page.getByRole("button", { name: /^Next/ }).waitFor();
  await settle(page);
  await page.screenshot({ path: `${OUT}/setup.png` });
  const start = page.getByRole("button", { name: /^Start/ });
  for (let i = 0; i < 10 && !(await start.isVisible()); i++) await page.getByRole("button", { name: /^Next/ }).click();
  await start.click();
  await page.getByRole("button", { name: "Close tour" }).click();
  for (const r of ROUTES) {
    await page.goto(`/#/${r}`);
    await settle(page);
    await page.screenshot({ path: `${OUT}/${r}.png` });
  }
  for (const tab of ["AI", "Data sources", "Privacy", "Backup & data"]) {
    await page.goto("/#/settings");
    await page.getByRole("button", { name: tab, exact: true }).first().click();
    await settle(page);
    await page.screenshot({ path: `${OUT}/settings-${tab.toLowerCase().replace(/[^a-z]+/g, "-")}.png`, fullPage: true });
  }
  await page.goto("/#/drafts");
  await page.getByRole("button", { name: /^Draft \d/ }).click();
  await settle(page);
  await page.screenshot({ path: `${OUT}/drafts-letter.png` });
});
