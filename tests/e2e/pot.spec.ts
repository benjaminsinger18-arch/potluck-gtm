import { expect, test, type Page } from "@playwright/test";

/** A small PNG in the company's color, drawn in the page. */
const logo = (page: Page, hue: number, letter: string) => page.evaluate(([h, l]) => { const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d")!; g.fillStyle = `hsl(${h} 70% 45%)`; g.fillRect(8, 8, 48, 48); g.fillStyle = "#fff"; g.font = "700 34px sans-serif"; g.textAlign = "center"; g.fillText(l as string, 32, 44); return c.toDataURL("image/png"); }, [hue, letter] as const);

test("The pot opens: a coin for each company, best metal first, and a coin opens its company", async ({ page }) => {
  await page.goto("/#demo");
  await page.getByRole("button", { name: "Open the pot" }).click();
  const pot = page.getByRole("dialog", { name: "Your pot" });
  await expect(pot.getByRole("listitem")).toHaveCount(18);
  await expect(pot.getByRole("heading", { level: 3 }).first()).toContainText("24 karat");
  // Worth more means a higher score, all the way down.
  const scores = (await pot.getByRole("listitem").allInnerTexts()).map((t) => Number(t.trim().split(/\s+/).at(-1)));
  expect(scores).toEqual([...scores].sort((a, b) => b - a));
  await pot.getByRole("button", { name: /Contact next/ }).click();
  await expect(pot.getByRole("listitem")).toHaveCount(4);
  const first = pot.getByRole("listitem").first().getByRole("button"), name = (await first.innerText()).split("\n").map((x) => x.trim()).filter(Boolean)[1]!;
  await first.click();
  await expect(pot).toBeHidden();
  await expect(page.getByRole("dialog", { name: new RegExp(name) })).toBeVisible();
});

test("Coins carry company logos, and a long list stays quick", async ({ page }) => {
  const pw = "pot-test-vault-2026!";
  await page.route("**/api/icon", async (r) => { const { domain } = r.request().postDataJSON() as { domain: string }, n = Number(domain.match(/\d+/)![0]); return r.fulfill({ contentType: "application/json", body: JSON.stringify({ icon: n % 5 ? await logo(page, (n * 47) % 360, String.fromCharCode(65 + (n % 26))) : null }) }); });
  await page.goto("/");
  await page.getByLabel("Password", { exact: true }).fill(pw); await page.getByLabel("Repeat password").fill(pw);
  await page.getByRole("button", { name: "Create" }).click();
  await page.getByRole("button", { name: "Skip setup" }).click(); await page.getByRole("button", { name: "Close tour" }).click();
  await page.goto("/#/prospects");
  await page.getByRole("main").getByRole("button", { name: /^Add/ }).first().click();
  await page.getByLabel("CSV text").fill("company,domain,employees,open roles,industry\n" + Array.from({ length: 150 }, (_, i) => `Firm Number${i + 1},firm${i + 1}.example,${(i * 37) % 900},${i % 9},software`).join("\n"));
  await page.getByRole("button", { name: "Add 150", exact: true }).click();
  await page.goto("/#/dashboard");
  await page.getByRole("button", { name: "Open the pot" }).click();
  const pot = page.getByRole("dialog", { name: "Your pot" });
  await expect(pot.getByRole("listitem").first()).toBeVisible();
  const before = await pot.locator("li img").count();
  expect(before).toBe(0);
  await pot.getByRole("button", { name: "Show logos" }).click();
  await expect(pot.locator("li img").nth(20)).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: "qa-out/b-logos.png" });
  await expect(pot.getByRole("button", { name: /^Show \d+ more/ }).first()).toBeVisible();
});
