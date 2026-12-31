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
  // Nothing can be taken off the list here. A name opens the company, and that is where it stops being a customer.
  await expect(mine.getByRole("button")).toHaveCount(1);
  await mine.getByRole("button", { name: "Lakeside" }).click();
  const panel = page.getByRole("dialog", { name: /Lakeside/ });
  await panel.getByRole("button", { name: "Not a customer" }).click();
  await expect(panel.getByRole("button", { name: "Not a customer" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("row", { name: /Lakeside Bank, group (?!CUSTOMER)/ })).toBeVisible();
});

test("follow-ups keep your first email, typed blanks count, and deleting a company takes its drafts", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
  await page.getByLabel("Repeat password").fill(TEST_PASSPHRASE);
  await page.getByRole("button", { name: "Create" }).click();
  await page.getByRole("button", { name: /Have a playbook/ }).click();
  await page.locator('input[type="file"]').setInputFiles("tests/fixtures/playbook.md");
  await page.getByRole("button", { name: "Read it" }).click();
  await page.getByRole("button", { name: /^Use / }).click();
  await page.getByRole("button", { name: "Close tour" }).click();
  await page.goto("/#/accounts");
  await page.getByRole("button", { name: "Add companies", exact: true }).click();
  await page.getByLabel("CSV text").fill("company,domain,state,total_assets_usd,months_since_merger,acquired\nLakeside Bank,lakeside.example,NV,900000000,3,Bay Savings");
  await page.getByRole("button", { name: "Add 1" }).click();

  await page.goto("/#/drafts");
  await page.getByRole("switch", { name: /step sequence/ }).click();
  await page.getByRole("button", { name: "Draft 1" }).click();
  await expect(page.getByLabel("Subject")).toHaveValue("Loan papers at Lakeside Bank"); // the playbook's first email, not its follow-up
  await expect(page.getByRole("tab", { name: /^Drafts/ })).toContainText("3");
  await page.getByRole("button", { name: "Edit body" }).click();
  await page.getByLabel("Body").fill("Hi [first name], hello.");
  await page.getByLabel("Body").press("Escape");
  await expect(page.getByRole("article").locator("mark", { hasText: "first name" })).toBeVisible();

  await page.goto("/#/accounts");
  await page.getByRole("row", { name: /^Lakeside Bank/ }).click();
  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("button", { name: /Delete|Sure/ }).last().click();
  await page.goto("/#/drafts");
  await expect(page.getByText("No drafts yet")).toBeVisible();
});

test("Enter adds a kind of company, and no AI says so instead of searching for nothing", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
  await page.getByLabel("Repeat password").fill(TEST_PASSPHRASE);
  await page.getByRole("button", { name: "Create" }).click();
  const next = page.getByRole("button", { name: /^Next/ }), done = page.getByRole("button", { name: /^Start/ });
  await expect(next).toBeVisible();
  for (let i = 0; i < 10 && !(await done.isVisible()); i++) await next.click();
  await done.click();
  await page.getByRole("button", { name: "Close tour" }).click();
  await page.goto("/#/find");
  await page.getByLabel("Who are you looking for").fill("community banks");
  await page.getByLabel("Who are you looking for").press("Enter");
  await expect(page.getByRole("button", { name: "Remove community banks" })).toBeVisible();
  await page.getByRole("button", { name: "Find prospects" }).last().click();
  await expect(page.getByRole("alert")).toContainText("Search needs an AI");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("changes: Draft writes about the change, Clear sticks, and the keyboard follows you to a page", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
  await page.getByLabel("Repeat password").fill(TEST_PASSPHRASE);
  await page.getByRole("button", { name: "Create" }).click();
  await page.getByRole("button", { name: /Have a playbook/ }).click();
  await page.locator('input[type="file"]').setInputFiles("tests/fixtures/playbook.md");
  await page.getByRole("button", { name: "Read it" }).click();
  await page.getByRole("button", { name: /^Use / }).click();
  await page.getByRole("button", { name: "Close tour" }).click();
  const head = "company,domain,employees,total_assets_usd,months_since_merger,acquired\n";
  const add = async (row: string) => {
    await page.goto("/#/accounts");
    await page.getByRole("button", { name: /^Add( companies)?$/ }).first().click();
    await page.getByLabel("CSV text").fill(head + row);
    await page.getByRole("dialog").getByRole("button", { name: /^(Add|Update) 1/ }).click();
  };
  await add("Lakeside Bank,lakeside.example,310,900000000,3,Bay Savings");
  await page.goto("/#/signals");
  await page.getByRole("button", { name: "Save today" }).click();
  await add("Lakeside Bank,lakeside.example,340,900000000,3,Bay Savings");
  await page.goto("/#/signals");
  await page.getByRole("button", { name: "Compare" }).click();
  await expect(page.getByText("Employees: 310 → 340")).toBeVisible();
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await page.getByRole("button", { name: "Compare" }).click();
  await expect(page.getByText("Employees: 310 → 340")).toHaveCount(0);
  await page.getByRole("button", { name: "Save today" }).click();
  await add("Lakeside Bank,lakeside.example,360,900000000,3,Bay Savings");
  await page.goto("/#/signals");
  await page.getByRole("button", { name: "Compare" }).click();
  await page.getByRole("button", { name: "Draft for Lakeside Bank" }).click();
  await expect(page.getByLabel("Edit body")).toContainText("Saw Lakeside Bank grew from 340 to 360 people.");

  await page.goto("/#/find");
  const tab = page.getByRole("navigation", { name: "Find pages" }).getByRole("button", { name: "Similar" });
  await tab.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("main h1")).toHaveText("Similar");
  await expect(tab).toBeFocused();
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("combobox").or(page.getByRole("dialog").getByRole("textbox")).first()).toBeFocused();
  await page.keyboard.type("Ranking");
  await page.keyboard.press("Enter");
  await expect(page.locator("main h1")).toHaveText("Ranking");
  await expect(page.locator("main")).toBeFocused();
});

test("setup can be skipped, and Reset on Ranking can be undone after leaving the page", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
  await page.getByLabel("Repeat password").fill(TEST_PASSPHRASE);
  await page.getByRole("button", { name: "Create" }).click();
  await page.getByRole("button", { name: "Skip setup" }).click();
  await page.getByRole("button", { name: "Close tour" }).click();
  await expect(page.getByText("Your pot is empty.")).toBeVisible();
  await page.goto("/#/accounts");
  await page.getByRole("button", { name: /^Add( companies)?$/ }).first().click();
  await page.getByLabel("CSV text").fill("name,domain,employees\nQuiet Shop,quiet.example,2");
  await page.getByRole("dialog").getByRole("button", { name: /^Add 1/ }).click();

  await page.goto("/#/scoring");
  const names = page.getByRole("switch");
  await expect(page.getByText("How they score")).toBeVisible();
  const count = await names.count();
  await page.getByRole("button", { name: "Add rule" }).click();
  await expect(names).toHaveCount(count + 1);
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(names).toHaveCount(count);
  await page.goto("/#/dashboard");
  await expect(page.locator("main h1")).toHaveText("Dashboard");
  await page.goto("/#/scoring");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(names).toHaveCount(count + 1);
  await expect(page.getByRole("button", { name: "Undo" })).toHaveCount(0);
});

test("setup: Next and Skip are on screen from the start, on a laptop and a phone", async ({ page }) => {
  for (const size of [{ width: 1280, height: 720 }, { width: 390, height: 780 }]) {
    await page.setViewportSize(size);
    if (size.width === 1280) {
      await page.goto("/");
      await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
      await page.getByLabel("Repeat password").fill(TEST_PASSPHRASE);
      await page.getByRole("button", { name: "Create" }).click();
    }
    await expect(page.getByRole("button", { name: /^Next/ })).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("button", { name: "Skip setup" })).toBeInViewport({ ratio: 1 });
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/setup-${size.width}.png` });
  }
});
