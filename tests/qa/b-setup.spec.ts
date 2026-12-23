import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { freshVault, fullVault, guard } from "./helpers";
import { addSample, TEST_PASSPHRASE } from "../e2e/fixtures";
import { PACKS } from "../../packages/core/src/packs";

/** QA worker B: first-run setup wizard + Settings → Profile. Fake data only. */

const OUT = "qa-out/b";
mkdirSync(OUT, { recursive: true });
const shot = (page: Page, name: string) => page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });

const XSS = `<script>alert(1)</script><img src=x onerror=alert(2)>`;
const LONG = "Zq".repeat(5000); // 10,000 chars, no spaces
const ODD = { company: `Fakeco ${XSS}`, product: "{{first_name}} Widget 🍉", valueProp: "يوفر الوقت 時間を節約 🚀", senderName: "テスト 太郎", postalAddress: "١٢٣ شارع وهمي, Testville" };

/** Create a vault and stop at the first setup step. */
async function newVault(page: Page) {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Set a password" })).toBeVisible();
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
  await page.getByLabel("Repeat password").fill(TEST_PASSPHRASE);
  await page.getByRole("button", { name: "Create" }).click();
  await expect(page.getByRole("heading", { name: "Pick your field" })).toBeVisible();
}

async function unlock(page: Page) {
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
  await page.getByRole("button", { name: "Unlock" }).click();
}

const next = (page: Page) => page.getByRole("button", { name: /^Next/ }).click();
const back = (page: Page) => page.getByRole("button", { name: /^Back/ }).click();
const route = async (page: Page, r: string) => { await page.evaluate((x) => { location.hash = `/${x}`; }, r); await page.waitForTimeout(300); };
/** The vault saves 400 ms after the last change. */
const settle = (page: Page) => page.waitForTimeout(900);

async function noHorizontalOverflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
}

test.describe("setup wizard", () => {
  test("Next through every step with everything empty lands on the dashboard, no errors, no outside calls", async ({ page, baseURL }) => {
    const g = guard(page, new URL(baseURL!).origin);
    await newVault(page);
    for (const h of ["What do you sell?", "Who buys?", "Pick an AI", "Last bit"]) {
      await next(page);
      await expect(page.getByRole("heading", { name: h })).toBeVisible();
    }
    await page.getByRole("button", { name: /^Start/ }).click();
    await page.getByRole("button", { name: "Close tour" }).click();
    await expect(page.getByRole("heading", { name: "Pick your field" })).toHaveCount(0);
    await page.waitForLoadState("networkidle");
    expect(g.errors).toEqual([]);
    expect(g.outside).toEqual([]);
  });

  test("Back/Next keeps typed values, including folded More fields", async ({ page }) => {
    await newVault(page);
    await next(page);
    await page.getByLabel("Company").fill("Fakeco Test Ltd");
    await page.getByLabel("Product").fill("Fakeflow");
    await page.getByRole("button", { name: "More" }).click();
    await page.getByLabel("Problem it solves").fill("Slow fake reports");
    await next(page);
    await page.getByLabel("Buyer").fill("Head of Testing");
    for (let i = 0; i < 3; i++) { await back(page); await next(page); }
    await expect(page.getByLabel("Buyer")).toHaveValue("Head of Testing");
    await back(page);
    await expect(page.getByLabel("Company")).toHaveValue("Fakeco Test Ltd");
    await expect(page.getByLabel("Product")).toHaveValue("Fakeflow");
    await page.getByRole("button", { name: "More" }).click();
    await expect(page.getByLabel("Problem it solves")).toHaveValue("Slow fake reports");
  });

  test("reload mid-setup keeps typed values after unlock", async ({ page }) => {
    await newVault(page);
    await next(page);
    await page.getByLabel("Company").fill("Reloadco Fake");
    await settle(page);
    await page.reload();
    await unlock(page);
    await expect(page.getByRole("heading", { name: "What do you sell?" })).toBeVisible(); // same step
    await expect(page.getByLabel("Company")).toHaveValue("Reloadco Fake");
  });

  // Fixed (was a bug): the debounced save now flushes on pagehide/beforeunload.
  test("reload right after typing keeps the edit (no debounce data loss)", async ({ page }) => {
    await newVault(page);
    await next(page);
    await page.getByLabel("Company").fill("Quickco Fake");
    await page.reload();
    await unlock(page);
    await next(page);
    await expect(page.getByLabel("Company")).toHaveValue("Quickco Fake", { timeout: 3000 });
  });

  test("odd input (XSS, merge tags, emoji, RTL/CJK, 10k chars) causes no dialogs, errors or page overflow", async ({ page, baseURL }) => {
    const g = guard(page, new URL(baseURL!).origin);
    let dialogs = 0;
    page.on("dialog", (d) => { dialogs++; void d.dismiss(); });
    await newVault(page);
    await next(page);
    await page.getByLabel("Company").fill(ODD.company);
    await page.getByLabel("Product").fill(ODD.product);
    await page.getByLabel("What it does").fill(LONG);
    await next(page);
    await page.getByLabel("Buyer").fill(LONG);
    await page.getByLabel("Company size").fill(ODD.valueProp);
    await page.getByLabel("Buys now when").fill(XSS);
    await next(page); await next(page);
    await page.getByLabel("Your name").fill(ODD.senderName);
    await expect(page.getByLabel("Postal address")).toHaveCount(0); // only in Settings
    expect(await noHorizontalOverflow(page)).toBe(true);
    await page.getByRole("button", { name: /^Start/ }).click();
    await page.getByRole("button", { name: "Close tour" }).click();
    await route(page, "playbook");
    await expect(page.getByText("Head of", { exact: false })).toHaveCount(0);
    expect(await noHorizontalOverflow(page)).toBe(true);
    await shot(page, "odd-input-playbook");
    expect(dialogs).toBe(0);
    expect(g.errors).toEqual([]);
    expect(g.outside).toEqual([]);
  });

  // Fixed: step buttons carry aria-label, so they have names below 640px too.
  test("mobile (390px): setup step bar buttons have accessible names", async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await newVault(page);
    const steps = page.getByRole("list", { name: "Setup steps" }).getByRole("button");
    await expect(steps).toHaveCount(5);
    const names = await steps.evaluateAll((els) => els.map((e) => (e as HTMLElement).innerText.trim() || e.getAttribute("aria-label") || ""));
    await shot(page, "mobile-step-bar");
    expect(names.every((n) => n.length > 0), `step buttons: ${JSON.stringify(names)}`).toBe(true);
    await ctx.close();
  });

  // Fixed: radiogroups use arrow keys and a roving tabindex (one tab stop per group).
  test("pack picker: arrow keys move between options in the radiogroup", async ({ page }) => {
    await newVault(page);
    const first = page.getByRole("radio", { name: PACKS[0]!.name, exact: true });
    await first.focus();
    await page.keyboard.press("ArrowRight");
    const focused = await page.evaluate(() => document.activeElement?.textContent ?? "");
    expect(focused).toContain(PACKS[1]!.name);
    const group = page.getByRole("radiogroup").first();
    expect(await group.getByRole("radio").evaluateAll((els) => els.filter((e) => (e as HTMLElement).tabIndex === 0).length)).toBe(1);
    // Space picks the focused one
    await page.keyboard.press("Space");
    await expect(page.getByRole("radio", { name: PACKS[1]!.name, exact: true })).toHaveAttribute("aria-checked", "true");
    // AI step too
    for (let i = 0; i < 3; i++) await next(page);
    const ai = page.getByRole("radiogroup", { name: "AI" });
    await ai.getByRole("radio").first().focus();
    await page.keyboard.press("ArrowDown");
    await expect(ai.getByRole("radio").nth(1)).toBeFocused();
  });

  test("reload mid-setup resumes at the same step", async ({ page }) => {
    await newVault(page);
    await next(page); await next(page);
    await expect(page.getByRole("heading", { name: "Who buys?" })).toBeVisible();
    await page.reload();
    await unlock(page);
    await expect(page.getByRole("heading", { name: "Who buys?" })).toBeVisible();
  });

  test("setup and Settings use the same field names; finish log has no explanations", async ({ page }) => {
    await newVault(page);
    await next(page);
    await expect(page.getByLabel("What it does")).toBeVisible();
    for (let i = 0; i < 3; i++) await next(page);
    await page.getByRole("button", { name: "More" }).click();
    await expect(page.getByRole("switch", { name: "I email the EU or UK" })).toBeVisible();
    await page.getByRole("button", { name: /^Start/ }).click();
    await page.getByRole("button", { name: "Close tour" }).click();
    await route(page, "playbook");
    await expect(page.getByText(/^Workspace set up with/).first()).toBeVisible();
    await expect(page.getByText(/demo/i)).toHaveCount(0);
    await route(page, "accounts");
    await expect(page.getByText("No companies yet")).toBeVisible();
    await route(page, "playbook");
    await expect(page.getByText(/\.example domains/)).toHaveCount(0);
  });
});

test.describe("packs", () => {
  test("19 pickable packs (telecom playbook lives in infra-network) with unique ids and names", async () => {
    expect(PACKS).toHaveLength(19);
    expect(new Set(PACKS.map((p) => p.id)).size).toBe(19);
    expect(new Set(PACKS.map((p) => p.name)).size).toBe(19);
  });

  // BUG (design): "Engineering or dev tools" and "Energy, utilities & solar" both use ⚡ in the picker and Playbook.
  test("every pack has its own emoji", async () => {
    const dupes = PACKS.map((p) => p.emoji).filter((e, i, a) => a.indexOf(e) !== i);
    expect(dupes, `emoji used twice: ${dupes.join(" ")} (${PACKS.filter((p) => dupes.includes(p.emoji)).map((p) => p.name).join(", ")})`).toEqual([]);
  });

  test("each of the 19 packs: Ranking rules, Playbook card and Drafts templates follow the picked pack", async ({ page, baseURL }) => {
    test.setTimeout(300_000);
    const g = guard(page, new URL(baseURL!).origin);
    await fullVault(page);
    for (const p of PACKS) {
      await route(page, "onboarding");
      await page.getByRole("radio", { name: p.name, exact: true }).click();
      await expect(page.getByRole("radio", { name: p.name, exact: true })).toHaveAttribute("aria-checked", "true");
      await route(page, "scoring");
      await expect(page.getByRole("heading", { name: "Rules", exact: true })).toBeVisible();
      const labels = await page.getByRole("textbox", { name: "Rule name" }).evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
      expect.soft(labels.sort(), `${p.id} rules`).toEqual(p.scoring.rules.map((r) => r.label).sort());
      await route(page, "playbook");
      await expect.soft(page.getByText(p.name).first(), `${p.id} playbook field`).toBeVisible();
      if (p.channels?.length) await expect.soft(page.getByText(p.channels[0]!, { exact: true }).first(), `${p.id} channel`).toBeVisible();
      await route(page, "drafts");
      await page.getByRole("tab", { name: /Templates/i }).or(page.getByRole("button", { name: /Templates/i })).first().click();
      for (const t of p.templates) await expect.soft(page.getByLabel(`${t.label} subject`).first(), `${p.id} template ${t.label}`).toHaveAttribute("data-raw", t.subject);
    }
    expect(g.errors).toEqual([]);
  });

  // Fixed: switching packs swaps in the new pack's sources unless the user changed them by hand.
  test("switching pack later swaps data sources to the new pack's", async ({ page }) => {
    await freshVault(page);
    await route(page, "onboarding");
    await page.getByRole("radio", { name: "Engineering or dev tools", exact: true }).click(); // dns, jobs, github, hn
    await page.getByRole("radio", { name: "Telecom, ISPs & data centers", exact: true }).click(); // peeringdb, dns
    await settle(page);
    await route(page, "settings");
    await page.getByRole("button", { name: "Data sources" }).click();
    await shot(page, "pack-switch-sources");
    await expect(page.getByRole("switch", { name: /PeeringDB/i })).toHaveAttribute("aria-checked", "true", { timeout: 3000 });
    await expect(page.getByRole("switch", { name: /GitHub/i })).toHaveAttribute("aria-checked", "false", { timeout: 3000 });
  });

  // Fixed: finishing first-run setup on the pre-picked pack turns on that pack's sources.
  test("finishing setup on the default pack turns on that pack's data sources", async ({ page }) => {
    await freshVault(page);
    await route(page, "settings");
    await page.getByRole("button", { name: "Data sources" }).click();
    await shot(page, "default-pack-sources");
    await expect(page.getByText(/^\d+ on$/)).not.toHaveText("0 on", { timeout: 3000 });
  });

  test("hand-picked data sources survive a pack switch", async ({ page }) => {
    await freshVault(page);
    await route(page, "settings");
    await page.getByRole("button", { name: "Data sources" }).click();
    const hn = page.getByRole("switch", { name: "Hacker News mentions" });
    if ((await hn.getAttribute("aria-checked")) !== "true") await hn.click();
    await settle(page);
    await route(page, "onboarding");
    await page.getByRole("radio", { name: "Telecom, ISPs & data centers", exact: true }).click();
    await settle(page);
    await route(page, "settings");
    await page.getByRole("button", { name: "Data sources" }).click();
    await expect(page.getByRole("switch", { name: "Hacker News mentions" })).toHaveAttribute("aria-checked", "true");
    await expect(page.getByRole("switch", { name: /PeeringDB/i })).toHaveAttribute("aria-checked", "false");
  });

  test("switching pack replaces old ranking rules (none linger)", async ({ page }) => {
    await freshVault(page);
    const college = PACKS.find((p) => p.id === "college-club")!;
    await route(page, "onboarding");
    await page.getByRole("radio", { name: college.name, exact: true }).click();
    await route(page, "scoring");
    const labels = await page.getByRole("textbox", { name: "Rule name" }).evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
    expect(labels).not.toContain("Sweet-spot size (50–1000)");
  });

  test("re-picking the same pack keeps tuned rules", async ({ page }) => {
    await fullVault(page);
    await route(page, "scoring");
    const name = page.getByRole("textbox", { name: "Rule name" }).first();
    await name.fill("My tuned rule");
    await page.waitForTimeout(1000);
    await route(page, "onboarding");
    await page.getByRole("radio", { name: PACKS[0]!.name, exact: true }).click();
    await route(page, "scoring");
    await expect(page.getByRole("textbox", { name: "Rule name" }).first()).toHaveValue("My tuned rule");
  });
});

test.describe("Settings → Profile", () => {
  async function openProfile(page: Page) {
    await route(page, "settings");
    await expect(page.getByRole("heading", { name: "Profile" })).toBeVisible();
  }
  const input = (page: Page, label: string) => page.locator("label", { hasText: label }).locator("input").first();

  test("profile edits persist across reload and lock/unlock", async ({ page }) => {
    await freshVault(page);
    await openProfile(page);
    await input(page, "Company").fill("Persistco Fake");
    await input(page, "Product").fill("Persistflow");
    await input(page, "Postal address").fill("1 Fake Lane, Testtown");
    await page.getByRole("switch", { name: "I email the EU or UK" }).click();
    await settle(page);
    await page.reload();
    await unlock(page);
    await openProfile(page);
    await expect(input(page, "Company")).toHaveValue("Persistco Fake");
    await expect(input(page, "Product")).toHaveValue("Persistflow");
    await input(page, "Your name").fill("Lockme Tester");
    await page.getByRole("button", { name: "Lock" }).first().click(); // lock right away: lockNow must flush
    await unlock(page);
    await openProfile(page);
    await expect(input(page, "Your name")).toHaveValue("Lockme Tester");
    await expect(input(page, "Postal address")).toHaveValue("1 Fake Lane, Testtown");
    await expect(page.getByRole("switch", { name: "I email the EU or UK" })).toHaveAttribute("aria-checked", "true");
  });

  // Fixed: the "Needed" badge sits outside the <label>; required fields use aria-required.
  test("Settings profile fields have clean accessible names", async ({ page }) => {
    await freshVault(page);
    await openProfile(page);
    for (const l of ["Company", "Product", "What it does", "Your name", "Postal address", "Opt-out line"])
      await expect(page.getByRole("textbox", { name: l, exact: true })).toBeVisible();
    for (const l of ["Product", "Postal address"]) await expect(page.getByRole("textbox", { name: l, exact: true })).toHaveAttribute("aria-required", "true");
    await expect(page.getByText("Needed").first()).toBeVisible();
  });

  test("10k-char profile values don't overflow Settings or Drafts", async ({ page }) => {
    await fullVault(page);
    await openProfile(page);
    await input(page, "Company").fill(LONG);
    await input(page, "Postal address").fill(LONG);
    expect(await noHorizontalOverflow(page)).toBe(true);
    await route(page, "drafts");
    await page.getByRole("button", { name: /^Draft \d+/ }).click();
    await page.waitForTimeout(800);
    await shot(page, "long-profile-drafts");
    expect(await noHorizontalOverflow(page)).toBe(true);
  });

  test("drafts with empty profile flag every gap with [verify] marks", async ({ page }) => {
    await fullVault(page);
    await route(page, "drafts");
    await page.getByRole("button", { name: /^Draft \d+/ }).click();
    const body = page.getByRole("button", { name: "Edit body" });
    await expect(body).toBeVisible();
    const marks = await body.locator("mark").allInnerTexts();
    await shot(page, "empty-profile-draft");
    for (const m of ["your product", "what it does", "your name", "postal address"]) expect(marks).toContain(m);
  });

  test("odd profile values render literally in drafts (no merge-tag re-expansion, no HTML)", async ({ page }) => {
    let dialogs = 0;
    page.on("dialog", (d) => { dialogs++; void d.dismiss(); });
    await fullVault(page);
    await openProfile(page);
    await input(page, "Company").fill(ODD.company);
    await input(page, "Product").fill(ODD.product);
    await input(page, "What it does").fill(ODD.valueProp);
    await input(page, "Your name").fill(ODD.senderName);
    await input(page, "Postal address").fill(ODD.postalAddress);
    await route(page, "drafts");
    await page.getByRole("button", { name: /^Draft \d+/ }).click();
    const text = await page.getByRole("button", { name: "Edit body" }).innerText();
    await shot(page, "odd-profile-draft");
    expect(text).toContain("{{first_name}} Widget 🍉");
    expect(text).toContain("テスト 太郎");
    expect(text).toContain("<script>alert(1)</script>");
    expect(dialogs).toBe(0);
  });

  // Fixed: setup's "What it does" has a verb-phrase placeholder, so "{{product}} {{valueProp}}." reads as a sentence.
  test("value line typed as setup suggests reads as a sentence in drafts", async ({ page }) => {
    await newVault(page);
    await next(page);
    await page.getByLabel("Product").fill("Fakeflow");
    const ph = await page.getByLabel("What it does").getAttribute("placeholder");
    await page.getByLabel("What it does").fill(ph!);
    await next(page); await next(page); await next(page);
    await page.getByRole("button", { name: /^Start/ }).click();
    await page.getByRole("button", { name: "Close tour" }).click();
    await addSample(page);
    await route(page, "drafts");
    await page.getByRole("button", { name: /^Draft \d+/ }).click();
    const text = await page.getByRole("button", { name: "Edit body" }).innerText();
    await shot(page, "valueprop-sentence");
    expect(text).not.toMatch(/Fakeflow [A-Z]/);
  });

  // Fixed (was a bug): setup's "Problem it solves" (icp.pain) is never passed to draftFor, so the hiring template still shows
  // the [hypothesis: the pain this role exists to fix] placeholder even when the user filled it in.
  test("setup's 'Problem it solves' fills {{pain}} in drafts", async ({ page }) => {
    await newVault(page);
    await next(page);
    await page.getByLabel("Product").fill("Fakeflow");
    await page.getByRole("button", { name: "More" }).click();
    await page.getByLabel("Problem it solves").fill("slow fake month-end reports");
    await next(page); await next(page); await next(page);
    await page.getByRole("button", { name: /^Start/ }).click();
    await page.getByRole("button", { name: "Close tour" }).click();
    await addSample(page);
    await route(page, "drafts");
    await page.getByRole("button", { name: /^Draft \d+/ }).click();
    const text = await page.getByRole("button", { name: "Edit body" }).innerText();
    await shot(page, "pain-not-used");
    expect(text).toContain("slow fake month-end reports");
  });
});
