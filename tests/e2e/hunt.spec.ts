import { expect, test, type Page } from "@playwright/test";
import { TEST_PASSPHRASE } from "./fixtures";
import { groq, world } from "./world";

async function start(page: Page, sellTo?: RegExp) {
  await page.goto("/");
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
  await page.getByLabel("Repeat password").fill(TEST_PASSPHRASE);
  await page.getByRole("button", { name: "Create" }).click();
  const next = page.getByRole("button", { name: /^Next/ }), done = page.getByRole("button", { name: /^Start/ });
  await expect(next).toBeVisible();
  if (sellTo) await page.getByRole("radio", { name: sellTo }).click();
  for (let i = 0; i < 10 && !(await done.isVisible()); i++) await next.click();
  await done.click();
  await page.getByRole("button", { name: "Close tour" }).click();
}

test("find prospects: searches, checks each website, leaves out yours and poor fits, ranks and adds", async ({ page }) => {
  await start(page);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const asked = await world(page);
  await page.goto("/#/accounts");
  await page.getByRole("button", { name: "Add companies", exact: true }).click();
  await page.getByLabel("CSV text").fill("company,domain\nMine Already,mine.example");
  await page.getByRole("button", { name: "Add 1" }).click();
  await groq(page);
  await page.goto("/#/find");
  await page.getByLabel("Who", { exact: true }).fill("AV integrators");
  await page.getByRole("button", { name: "Find", exact: true }).last().click();
  const ask = page.getByRole("dialog", { name: /Turn on/ });
  await expect(ask).toContainText("api.gdeltproject.org");
  expect(asked.filter((a) => a.includes("browser_search"))).toHaveLength(0);
  await ask.getByRole("button", { name: "Turn on" }).click();
  const results = page.getByRole("region", { name: "Results" });
  const acme = results.getByRole("row", { name: /^Acme AV/ });
  await expect(acme).toContainText("Dana Reyes", { timeout: 30_000 });
  await expect(acme).toContainText("AV integrators");
  await expect(acme).toContainText("Reno, NV");
  await expect(results.getByRole("row", { name: /^Bolt Sound/ })).toBeVisible();
  await expect(results.getByText(/Party Rent|Mine Already/)).toHaveCount(0);
  expect(asked).not.toContain("mine.example");
  // Leaving the screen doesn't lose the search.
  await page.goto("/#/dashboard");
  await page.goto("/#/find");
  await expect(acme).toBeVisible();
  await page.screenshot({ path: "qa-out/hunt.png" });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await acme.click({ position: { x: 90, y: 10 } });
  await expect(page.getByRole("dialog")).toContainText("Director of Engineering");
  await page.screenshot({ path: "qa-out/hunt-panel.png" });
  await page.getByRole("dialog").getByRole("button", { name: "Add to Prospects" }).click();
  await expect(acme).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({ path: "qa-out/hunt-390.png" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/#/prospects");
  await expect(page.getByRole("row", { name: /^Acme AV/ })).toContainText("Dana Reyes");
  await page.goto("/#/accounts");
  await expect(page.getByRole("row", { name: /^Acme AV/ })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("find without an AI: a chat app's list goes through the same website check", async ({ page }) => {
  await start(page);
  await world(page);
  await page.goto("/#/find");
  await page.getByLabel("Who", { exact: true }).fill("AV integrators");
  await page.getByLabel("Who", { exact: true }).press("Enter");
  await page.getByLabel("Paste companies").fill('{"companies":[{"name":"Acme AV","website":"acmeav.example","type":"AV integrators"},{"name":"Made Up Co","website":"madeup.example","type":"AV integrators"}]}');
  const results = page.getByRole("region", { name: "Results" });
  await expect(results.getByRole("row", { name: /^Acme AV/ })).toBeVisible({ timeout: 15_000 });
  await expect(results.getByText("Made Up Co")).toHaveCount(0);
});

test("resellers: school sellers with a contact, one Turn on", async ({ page }) => {
  await start(page, /Telecom, ISPs/);
  await world(page);
  await page.goto("/#/find");
  await page.getByRole("tab", { name: "Resellers" }).click();
  await page.getByRole("button", { name: "Show them" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Turn on" }).click();
  await expect(page.getByRole("row", { name: /^Cable Mart/ })).toContainText("Sam Lee");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.screenshot({ path: "qa-out/resellers.png" });
});
