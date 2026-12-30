import { expect, test } from "@playwright/test";
import { TEST_PASSPHRASE } from "./fixtures";

// Every optional column filled: reasons, type, place and contact.
const FULL = `name,domain,employees,industry,city,state,contact,contact_title
Copperleaf Manufacturing,copperleaf.example,760,manufacturing,Carson City,NV,Dana Reyes,Director of Engineering
Orbitline Logistics,orbitline.example,420,logistics,Henderson,NV,Sam Okafor,Vice President
Pinecrest Analytics,pinecrest.example,140,software,Las Vegas,NV,Priya Nair,Owner`;
// No contacts: the reasons and the message buttons share the row.
const BARE = FULL.split("\n").map((l) => l.split(",").slice(0, 6).join(",")).join("\n");

for (const [kind, CSV] of [["with contacts", FULL], ["without contacts", BARE]] as const) test(`company names stay readable in every table at every width, ${kind}`, async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
  await page.getByLabel("Repeat password").fill(TEST_PASSPHRASE);
  await page.getByRole("button", { name: "Create" }).click();
  const next = page.getByRole("button", { name: /^Next/ }), start = page.getByRole("button", { name: /^Start/ });
  await expect(next).toBeVisible();
  for (let i = 0; i < 10 && !(await start.isVisible()); i++) await next.click();
  await start.click();
  await page.getByRole("button", { name: "Close tour" }).click();
  await page.goto("/#/accounts");
  const add = page.getByRole("button", { name: "Add companies" });
  await expect(add).toHaveCount(1);
  await add.click();
  await page.getByLabel("CSV text").fill(CSV);
  await page.getByRole("button", { name: /^Add \d+/ }).click();
  for (const route of ["accounts", "dashboard"]) {
    await page.goto(`/#/${route}`);
    for (const width of [390, 768, 1024, 1280, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      const name = page.locator("table").getByTitle("Copperleaf Manufacturing").first();
      await expect(name).toBeVisible();
      await expect.poll(() => name.evaluate((e) => e.parentElement!.clientWidth >= 120), { message: `${route} at ${width}` }).toBe(true);
    }
  }
});
