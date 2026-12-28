import { expect, test, type Page } from "@playwright/test";
import { TEST_PASSPHRASE } from "./fixtures";

async function start(page: Page) {
  await page.goto("/");
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
  await page.getByLabel("Repeat password").fill(TEST_PASSPHRASE);
  await page.getByRole("button", { name: "Create" }).click();
  const next = page.getByRole("button", { name: /^Next/ }), done = page.getByRole("button", { name: /^Start/ });
  await expect(next).toBeVisible();
  for (let i = 0; i < 10 && !(await done.isVisible()); i++) await next.click();
  await done.click();
  await page.getByRole("button", { name: "Close tour" }).click();
}

test("One tap finds the right person, their number and their address on the company's own site", async ({ page }) => {
  const html: Record<string, string> = {
    "": `<a href="/about/our-team">Our team</a><p>Lost card</p><a href="tel:8885550100">888-555-0100</a>`,
    "about/our-team": `<p>Pat Moss</p><p>President and CEO</p><p>(401) 555-0101</p><p>Lee Park</p><p>EVP</p><p>Chief Lending Officer</p><p>(401) 555-0102</p><a href="mailto:lee.park@acme.example">Email</a>`,
  };
  await page.route("**/api/site", (r) => { const { path } = r.request().postDataJSON() as { path: string }; return r.fulfill({ contentType: "application/json", body: JSON.stringify({ text: html[path] ?? null }) }); });
  await start(page);
  await page.goto("/#/prospects");
  await page.getByRole("main").getByRole("button", { name: /^Add/ }).first().click();
  await page.getByLabel("CSV text").fill("company,domain\nAcme Bank,acme.example");
  await page.getByRole("button", { name: "Add 1", exact: true }).click();
  await page.getByRole("row", { name: /Acme Bank/ }).click({ position: { x: 20, y: 20 } });
  const who = page.getByRole("dialog", { name: /Acme Bank/ }).getByRole("group", { name: "Who to reach" });
  await expect(who.getByRole("link", { name: "Find the number" })).toBeVisible();
  await who.getByRole("button", { name: /on acme\.example/ }).click();
  await expect(who).toContainText("Pat Moss");
  await expect(who.getByText(/888\D+555/)).toHaveCount(0); // the lost-card line
  await expect(who.getByRole("link", { name: "(401) 555-0101" })).toHaveAttribute("href", "tel:4015550101");
  await expect(who.getByRole("link", { name: /on LinkedIn/ })).toHaveAttribute("href", /search\/results\/people\/\?keywords=Acme%20Bank/);
});

test("The public map is asked only by its own button, and its number is marked as a backup", async ({ page }) => {
  let asked = 0;
  await page.route("**/api/site", (r) => r.fulfill({ contentType: "application/json", body: JSON.stringify({ text: (r.request().postDataJSON() as { path: string }).path ? null : "<p>Welcome to Acme Bank</p>" }) }));
  await page.route("https://nominatim.openstreetmap.org/**", (r) => { asked++; return r.fulfill({ contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify([{ name: "Acme Bank", display_name: "Acme Bank, Main St, Salina, Kansas", extratags: { phone: "+1-785-555-0100" } }]) }); });
  await start(page);
  await page.goto("/#/prospects");
  await page.getByRole("main").getByRole("button", { name: /^Add/ }).first().click();
  await page.getByLabel("CSV text").fill("company,domain,city,state\nAcme Bank,acme.example,Salina,KS");
  await page.getByRole("button", { name: "Add 1", exact: true }).click();
  await page.getByRole("row", { name: /Acme Bank/ }).click({ position: { x: 20, y: 20 } });
  const who = page.getByRole("dialog", { name: /Acme Bank/ }).getByRole("group", { name: "Who to reach" });
  await who.getByRole("button", { name: /on acme\.example/ }).click();
  const map = who.getByRole("button", { name: /OpenStreetMap \(sends their name and town\)/ });
  await expect(map).toBeVisible();
  expect(asked).toBe(0);
  await map.click();
  await expect(who.getByRole("link", { name: "(785) 555-0100" })).toBeVisible();
  await expect(who).toContainText("From the public map, not their website.");
  expect(asked).toBe(1);
});
