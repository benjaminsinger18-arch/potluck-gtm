import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { TEST_PASSPHRASE } from "./fixtures";

const PLAYBOOK = readFileSync("tests/fixtures/playbook.md", "utf8");

test("a playbook skips setup and fills the app, and your style shows up in it", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
  await page.getByLabel("Repeat password").fill(TEST_PASSPHRASE);
  await page.getByRole("button", { name: "Create" }).click();
  await page.getByRole("radio", { name: /Banks, credit unions/ }).click();
  await page.getByRole("button", { name: /Have a playbook/ }).click();
  await page.locator('input[type="file"]').setInputFiles({ name: "playbook.md", mimeType: "text/markdown", buffer: Buffer.from(PLAYBOOK) });
  await expect(page.getByLabel("Your playbook")).toHaveValue(/Harborlight/);
  await page.getByRole("button", { name: "Read it" }).click();
  await expect(page.getByRole("heading", { name: "Check your playbook" })).toBeVisible();
  await page.getByRole("switch", { name: "Don't contact" }).click();
  await page.getByRole("button", { name: /^Use \d+/ }).click();
  await page.getByRole("button", { name: "Close tour" }).click();
  await page.goto("/#/playbook");
  await expect(page.getByText("Chief Lending Officer, Head of SBA Lending")).toBeVisible();
  await expect(page.getByText("Call the ten banks that merged this year")).toBeVisible();

  await page.goto("/#/settings");
  await expect(page.getByLabel("Company", { exact: true })).toHaveValue("Harborlight");
  await page.getByRole("button", { name: "Your style" }).click();
  await expect(page.getByLabel("How it should sound")).toHaveValue("Plain and calm. No hype.");
  await page.getByLabel("Words to never use").fill("same day");
  const before = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--rind"));
  await page.getByRole("button", { name: "Color #7c3aed" }).click();
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--rind"))).not.toBe(before);

  await page.getByRole("button", { name: "Data sources" }).click();
  await page.getByRole("button", { name: "Turn all on" }).click();
  await expect(page.getByText(/^(\d+) of \1 on$/)).toBeVisible();
  const switches = page.getByRole("switch");
  for (const s of await switches.all()) await expect(s).toBeChecked(); // company icons too
  await page.getByRole("button", { name: "Turn all off" }).click();
  await expect(page.getByText(/^0 of \d+ on$/)).toBeVisible();

  await page.goto("/#/accounts");
  await page.getByRole("button", { name: "Add companies" }).click();
  await page.getByLabel("CSV text").fill("name,domain,months_since_merger,acquired,total_assets_usd\nLakeside Bank,lakeside.example,3,Bay Savings,900000000");
  await page.getByRole("button", { name: /^Add \d+/ }).click();
  await page.goto("/#/drafts");
  await page.getByRole("main").getByRole("button", { name: /^Draft \d+/ }).click();
  await expect(page.getByLabel("Subject")).toHaveValue("Loan papers at Lakeside Bank");
  await expect(page.getByLabel("Edit body")).toContainText("Saw Lakeside Bank merged with Bay Savings.");
  await expect(page.getByText("Words you avoid: same day")).toBeVisible();
  expect(errors).toEqual([]);
});

for (const kind of ["pdf", "docx"]) test(`a ${kind} playbook reads the same as the text one`, async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
  await page.getByLabel("Repeat password").fill(TEST_PASSPHRASE);
  await page.getByRole("button", { name: "Create" }).click();
  await page.getByRole("button", { name: /Have a playbook/ }).click();
  await page.locator('input[type="file"]').setInputFiles(`tests/fixtures/playbook.${kind}`);
  await expect(page.getByLabel("Your playbook")).toHaveValue(/Harborlight/);
  await page.getByRole("button", { name: "Read it" }).click();
  await expect(page.getByRole("heading", { name: "Check your playbook" })).toBeVisible();
  for (const part of ["Don't contact", "Email", "LinkedIn"]) await expect(page.getByRole("switch", { name: part, exact: true })).toBeVisible();
  await expect(page.getByText("Chief Lending Officer").first()).toBeVisible();
});
