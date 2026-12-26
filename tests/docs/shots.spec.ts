import { expect, test, type Page } from "@playwright/test";
import { addSample, TEST_PASSPHRASE } from "../e2e/fixtures";
import { groq, world, type Firms } from "../e2e/world";

const FIRMS: Firms = {
  "alderav.example": { name: "Alder AV", people: "Dana Reyes, Director of Engineering", need: "high", city: "Reno" },
  "birchlight.example": { name: "Birchlight Systems", people: "Sam Okafor, Vice President", need: "high", city: "Elko" },
  "cedarstage.example": { name: "Cedar Stage", need: "medium", city: "Sparks" },
  "dovetailsound.example": { name: "Dovetail Sound", people: "Priya Nair, Owner", need: "high", city: "Henderson" },
  "elmbroadcast.example": { name: "Elm Broadcast", need: "high", city: "Las Vegas" },
  "fernvideo.example": { name: "Fern Video", need: "medium", city: "Carson City" },
};

const PROSPECTS = `name,domain,employees,industry,city,state,jobs
Juniper Vale Freight,junipervale.example,310,logistics,Reno,NV,"Data Engineer; RevOps Manager; Dispatcher"
Marlowe Robotics,marlowe.example,240,manufacturing,Columbus,OH,"Robotics Engineer; Buyer; Plant Lead"
Quillfield Software,quillfield.example,180,software,Austin,TX,"Platform Engineer; SRE; Account Executive"
Sable Ridge Capital,sableridge.example,95,fintech,Denver,CO,"Compliance Analyst; Data Engineer"
Thornbury Labs,thornbury.example,60,software,Madison,WI,Product Designer
Umber Coast Retail,umbercoast.example,1400,retail,Tampa,FL,
Verity Paper Co,verity.example,3200,manufacturing,Dayton,OH,
Wickham Studio,wickham.example,9,media,Portland,OR,`;
const OUT = "docs/img";
const ROUTES = ["dashboard", "accounts", "scoring", "lookalike", "signals", "playbook", "settings"] as const;

async function settle(page: Page, ms = 1200) {
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(ms);
}
const shot = async (page: Page, name: string, fullPage = false) => {
  await expect(page.locator('div[role="status"].fixed > *')).toHaveCount(0, { timeout: 15_000 }); // no old pop-ups in the picture
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage });
};

async function settings(page: Page, tab: string) {
  await page.goto("/#/settings");
  await page.getByRole("button", { name: tab, exact: true }).first().click();
  await settle(page);
}

test("capture screens", async ({ page }) => {
  test.setTimeout(300_000);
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
  await page.getByRole("button", { name: "Count them" }).click();
  await page.getByRole("button", { name: "Turn on" }).click();
  await page.getByTestId("market-size").waitFor();
  await settle(page);
  await shot(page, "market");
  // Find uses made-up companies: no real ones in the guide.
  await world(page, FIRMS);
  await groq(page);
  await page.goto("/#/find");
  for (const t of ["AV integrators", "Data centers"]) { await page.getByLabel("Who are you looking for").fill(t); await page.getByLabel("Who are you looking for").press("Enter"); }
  await page.getByRole("button", { name: "Find prospects" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Turn on" }).click();
  await page.getByRole("row", { name: /^Alder AV/ }).waitFor({ timeout: 60_000 });
  await page.getByRole("status", { name: "Searching" }).or(page.getByLabel("Searching")).first().waitFor({ state: "hidden", timeout: 90_000 });
  await settle(page);
  await shot(page, "find");

  for (const r of ROUTES) {
    await page.goto(`/#/${r}`);
    await settle(page);
    await shot(page, r);
  }

  // Prospects: a dozen more made-up companies.
  await page.goto("/#/prospects");
  await page.getByRole("button", { name: "Add prospects" }).click();
  await page.getByLabel("CSV text").fill(PROSPECTS);
  await page.getByRole("button", { name: /^Add \d+/ }).click();
  await page.getByRole("row", { name: /^Juniper Vale/ }).waitFor();
  await settle(page);
  await shot(page, "prospects");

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
  for (const tab of ["Your style", "AI", "Data sources", "Privacy", "Backup & data"]) {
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
