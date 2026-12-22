import { test, type Page } from "@playwright/test";
import { addSample, TEST_PASSPHRASE } from "../e2e/fixtures";

const OUT = "docs/img";
const ROUTES = ["dashboard", "accounts", "scoring", "lookalike", "signals", "playbook", "settings"] as const;

async function settle(page: Page, ms = 1200) {
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(ms);
}
const shot = (page: Page, name: string, fullPage = false) => page.screenshot({ path: `${OUT}/${name}.png`, fullPage });

async function settings(page: Page, tab: string) {
  await page.goto("/#/settings");
  await page.getByRole("button", { name: tab, exact: true }).first().click();
  await settle(page);
}

test("capture screens", async ({ page }) => {
  test.setTimeout(180_000);
  await page.emulateMedia({ reducedMotion: "reduce" });

  // Landing and setup, one shot per step.
  await page.goto("/");
  await settle(page);
  await shot(page, "gate");
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
  await page.getByLabel("Repeat password").fill(TEST_PASSPHRASE);
  await page.getByRole("button", { name: "Create" }).click();
  const next = page.getByRole("button", { name: /^Next/ });
  const start = page.getByRole("button", { name: /^Start/ });
  await next.waitFor();
  await settle(page);
  await shot(page, "setup");
  for (const name of ["setup-product", "setup-buyer", "setup-ai"]) {
    await next.click();
    await settle(page, 800);
    await shot(page, name);
  }
  await next.click();
  await start.waitFor();
  await settle(page, 800);
  await shot(page, "setup-you");
  await start.click();

  // Tour, then close it.
  await page.getByRole("dialog", { name: "Tour" }).waitFor();
  await settle(page);
  await shot(page, "tour");
  await page.getByRole("button", { name: "Close tour" }).click();

  await addSample(page);

  // Find and Market use live free sources.
  await page.goto("/#/market");
  await page.getByLabel("Customers and place").fill("Pet owners in New England");
  await page.getByRole("button", { name: "Size it" }).click();
  await page.getByRole("button", { name: "Turn on" }).click();
  await page.getByTestId("market-size").waitFor();
  await settle(page);
  await shot(page, "market");
  await page.goto("/#/find");
  await page.getByLabel("Business").fill("Breweries");
  await page.getByLabel("Near").fill("Portland, OR");
  await page.locator("#find-go").click();
  await page.getByRole("button", { name: "Turn on" }).click();
  await page.getByRole("checkbox", { name: /^All [1-9]/ }).waitFor({ timeout: 60_000 });
  await settle(page);
  await shot(page, "find");

  for (const r of ROUTES) {
    await page.goto(`/#/${r}`);
    await settle(page);
    await shot(page, r);
  }

  // One company opened.
  await page.goto("/#/accounts");
  await settle(page);
  await page.getByText("Copperleaf Manufacturing").first().click();
  await settle(page);
  await shot(page, "company");
  await page.keyboard.press("Escape");

  // Similar, with four sample customers.
  await page.goto("/#/lookalike");
  await settle(page);
  await page.getByLabel("Customer domains").fill("copperleaf-co.example\nnorthwind-co.example\norbitline-co.example\npinecrest-co.example");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("button", { name: "Find similar" }).click();
  await settle(page);
  await shot(page, "lookalike-results", true);

  // Settings tabs, and AI with a provider picked.
  for (const tab of ["AI", "Data sources", "Privacy", "Backup & data"]) {
    await settings(page, tab);
    await shot(page, `settings-${tab.toLowerCase().replace(/[^a-z]+/g, "-")}`, true);
  }
  await settings(page, "AI");
  await page.getByRole("radio", { name: /Google Gemini/ }).click();
  await settle(page);
  await shot(page, "settings-ai-gemini");
  await page.getByRole("radio", { name: /No AI/ }).click();

  // Drafts: a letter, then templates.
  await page.goto("/#/drafts");
  await page.getByRole("button", { name: /^Draft \d/ }).click();
  await settle(page, 2500);
  await shot(page, "drafts-letter");
  await page.getByRole("button", { name: "What the AI sees" }).first().click();
  await settle(page);
  await shot(page, "drafts-ai-preview");
  await page.keyboard.press("Escape");
  await page.getByRole("tab", { name: "Templates" }).click();
  await settle(page);
  await shot(page, "drafts-templates");

  // Changes after saving today.
  await page.goto("/#/signals");
  await page.getByRole("button", { name: "Save today" }).click();
  await settle(page);
  await shot(page, "signals-saved");

  // Command palette.
  await page.goto("/#/dashboard");
  await settle(page, 5000);
  await page.getByRole("button", { name: "Search" }).first().click();
  await settle(page, 600);
  await shot(page, "palette");
  await page.keyboard.press("Escape");

  // Dark mode.
  await settings(page, "Appearance");
  await page.getByRole("radio", { name: /Dark/ }).click();
  await page.goto("/#/dashboard");
  await settle(page);
  await shot(page, "dark");
  await settings(page, "Appearance");
  await page.getByRole("radio", { name: /Light/ }).click();

  // Phone.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#/dashboard");
  await settle(page);
  await shot(page, "phone");
});
