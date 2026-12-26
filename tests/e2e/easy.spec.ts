import { expect, test } from "@playwright/test";
import { TEST_PASSPHRASE } from "./fixtures";

test("a playbook picks your field, and a customer can be taken off the list", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
  await page.getByLabel("Repeat password").fill(TEST_PASSPHRASE);
  await page.getByRole("button", { name: "Create" }).click();
  await page.getByRole("button", { name: /Have a playbook/ }).click();
  await expect(page.getByRole("radio")).toHaveCount(0); // the questions step aside
  await page.locator('input[type="file"]').setInputFiles("tests/fixtures/playbook.md");
  await page.getByRole("button", { name: "Read it" }).click();
  await expect(page.getByLabel("You sell to")).toHaveValue("financial-services");
  await page.getByRole("button", { name: /^Use / }).click();
  await page.getByRole("button", { name: "Close tour" }).click();

  await page.goto("/#/accounts");
  await page.getByRole("button", { name: "Add companies", exact: true }).click();
  await page.getByLabel("CSV text").fill("company,domain,state\nLakeside Bank,lakeside.example,NV\nMarlowe Bank,marlowe.example,OH");
  await page.getByRole("button", { name: "Add 2" }).click();
  await page.goto("/#/lookalike");
  await page.getByLabel("Customer domains").fill("lakeside.example");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  const mine = page.getByRole("list", { name: "Your customers" });
  await expect(mine.getByRole("listitem")).toHaveCount(1);
  await mine.getByRole("button", { name: /^Remove/ }).click();
  await expect(mine).toHaveCount(0);
  await page.goto("/#/accounts");
  await expect(page.getByRole("row", { name: /Lakeside Bank, group (?!CUSTOMER)/ })).toBeVisible();
});
