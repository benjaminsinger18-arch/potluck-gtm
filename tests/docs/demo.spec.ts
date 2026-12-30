import { test } from "@playwright/test";

// The README's pictures of the sample: `npm run shots`.
test.use({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, reducedMotion: "reduce" });

test("sample shots", async ({ page }) => {
  test.setTimeout(90_000);
  const snap = async (name: string) => { await page.waitForTimeout(900); await page.screenshot({ path: `docs/img/demo-${name}.png` }); };
  await page.goto("/");
  await page.getByRole("button", { name: "Look around first" }).click();
  await page.locator("main h1").waitFor();
  await snap("dashboard");
  await page.goto("/#/signals"); await snap("changes");
  await page.goto("/#/drafts"); await page.getByRole("button", { name: /^Prairie Junction State Bank/ }).first().click(); await snap("email");
  await page.goto("/#/prospects"); await page.getByRole("row", { name: /^Prairie Junction/ }).click({ position: { x: 20, y: 20 } }); await snap("company");
});
