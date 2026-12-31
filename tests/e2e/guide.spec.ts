import { expect, test } from "@playwright/test";
import { TEST_PASSPHRASE } from "./fixtures";

test("the Guide plays Potluck by itself: it searches, writes and logs a call, and leaves your page alone", async ({ page, baseURL }) => {
  const outside: string[] = [], opened: string[] = [];
  page.on("request", (r) => { if (!r.url().startsWith(baseURL!) && /^https?:/.test(r.url())) outside.push(r.url()); });
  page.on("popup", (p) => opened.push(p.url()));
  await page.goto("/#demo");
  await page.getByRole("navigation").getByRole("button", { name: "Guide" }).or(page.getByRole("button", { name: "Guide", exact: true })).first().click();
  const demo = page.getByRole("region", { name: "Live demo" }), app = page.frameLocator("iframe"), parts = demo.getByRole("group", { name: "Parts of the demo" });
  await expect(app.locator("main form input").first()).toHaveValue("Community banks", { timeout: 20_000 });
  await expect(app.getByText("5 companies")).toBeVisible({ timeout: 15_000 });
  expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe("IFRAME");
  await parts.getByRole("button", { name: "Track" }).click();
  await expect(app.getByText(/^Call saved/)).toBeVisible({ timeout: 25_000 });
  await demo.getByRole("button", { name: "Pause" }).click();
  await expect(demo.getByRole("button", { name: "Play" })).toBeVisible();
  // What it did stays in its window.
  await page.goto("/#/drafts");
  await expect(page.getByRole("tab", { name: /^Call script 4/ })).toBeVisible();
  expect(outside).toEqual([]); expect(opened).toEqual([]);
});

test("with less motion asked for, the demo waits for Play", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/#demo"); await page.getByRole("note").first().waitFor();
  await page.goto("/#/guide");
  const demo = page.getByRole("region", { name: "Live demo" }), app = page.frameLocator("iframe");
  await expect(app.getByRole("heading").first()).toBeVisible();
  await page.waitForTimeout(2500);
  await expect(app.locator("main form")).toHaveCount(0);
  await demo.getByRole("button", { name: "Play" }).click();
  await expect(app.locator("main form input").first()).toHaveValue(/Comm/, { timeout: 15_000 });
});

test("the demo runs next to your own workspace without touching it", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
  await page.getByLabel("Repeat password").fill(TEST_PASSPHRASE);
  await page.getByRole("button", { name: "Create" }).click();
  const next = page.getByRole("button", { name: /^Next/ }), done = page.getByRole("button", { name: /^Start/ });
  await expect(next).toBeVisible();
  for (let i = 0; i < 10 && !(await done.isVisible()); i++) await next.click();
  await done.click();
  await page.getByRole("button", { name: "Close tour" }).click();
  const before = await page.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()));
  await page.goto("/#/guide");
  const app = page.frameLocator("iframe"), parts = page.getByRole("group", { name: "Parts of the demo" });
  await expect(app.locator("main")).toBeVisible({ timeout: 15_000 });
  await parts.getByRole("button", { name: "Write" }).click();
  await expect(app.getByText(/^Marked sent/)).toBeVisible({ timeout: 25_000 });
  // Still open, still empty, nothing left behind.
  expect(await page.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()))).toBe(before);
  await page.goto("/#/prospects");
  await expect(page.locator("main")).toBeVisible();
  await expect(page.getByText("Prairie Junction State Bank")).toHaveCount(0);
  await page.reload();
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(page.locator("main")).toBeVisible();
  await expect(page.getByText("Prairie Junction State Bank")).toHaveCount(0);
});

test("a link can open the demo without a password", async ({ page }) => {
  await page.goto("/#demo/guide");
  await expect(page.getByRole("region", { name: "Live demo" })).toBeVisible();
  await expect(page).toHaveURL(/#\/guide$/);
});
