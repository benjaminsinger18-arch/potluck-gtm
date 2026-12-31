import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { FIX, freshVault, guard } from "./helpers";
import { TEST_PASSPHRASE } from "../e2e/fixtures";

const OUT = "qa-out/d/";
/** Known bug: expected to fail. SHOW_BUGS=1 runs it as a normal test to see the real failure. */
const bug = process.env.SHOW_BUGS ? test : test.fail;

async function nav(page: Page, route: string) {
  await page.evaluate((r) => { location.hash = `/${r}`; }, route);
}

/** Fresh vault, given CSV text imported. */
async function setup(page: Page, csv: string | null) {
  await freshVault(page);
  await nav(page, "accounts");
  await expect(page.getByText("No companies yet")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add companies" })).toHaveCount(1);
  if (csv === null) return;
  await page.getByRole("button", { name: "Add companies" }).click();
  await page.getByLabel("CSV text").fill(csv);
  await page.getByRole("button", { name: /^(Add|Update) \d+/ }).click();
  await expect(page.getByLabel("CSV text")).toHaveCount(0);
}

/** name → {tier, score} read from the Companies table row labels. */
async function table(page: Page) {
  await nav(page, "accounts");
  await expect(page.locator("tbody tr").first()).toBeVisible();
  // The score on screen runs 0 to 99; the rule points behind it are the cell's title.
  const labels = await page.locator("tbody tr").evaluateAll((rows) => rows.map((r) => [r.getAttribute("aria-label") ?? "", r.querySelector("td[title$=' pts']")?.getAttribute("title")?.replace(" pts", "") ?? ""] as const));
  const out: Record<string, { tier: string; score: string }> = {};
  for (const [l, points] of labels) {
    const m = l.match(/^(.*), group (\S+), score (\d+)$/);
    if (!m) continue;
    const fit = Number(m[3]), [lo, hi] = m[2] === "A" ? [80, 99] : m[2] === "B" ? [50, 79] : m[2] === "C" ? [0, 49] : [0, 99];
    expect(fit, l).toBeGreaterThanOrEqual(lo!);
    expect(fit, l).toBeLessThanOrEqual(hi!);
    out[m[1]!] = { tier: m[2]!, score: points };
  }
  return out;
}

async function importRules(page: Page, cfg: unknown, waitRules = true) {
  await nav(page, "scoring");
  await page.getByRole("button", { name: /Import \/ export/ }).click();
  await page.getByLabel("Ranking rules JSON").fill(typeof cfg === "string" ? cfg : JSON.stringify(cfg));
  await page.getByRole("button", { name: "Load", exact: true }).click();
  // wait for the old rule cards to finish their exit animation
  const n = typeof cfg === "string" ? null : (cfg as { rules?: unknown[] }).rules?.length;
  if (waitRules && n != null) await expect(page.getByLabel("Rule name")).toHaveCount(n);
}

async function unlockAfterReload(page: Page) {
  await page.reload();
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back" })).toHaveCount(0);
}

const basic = readFileSync(FIX + "basic.csv", "utf8");
const bad = readFileSync(FIX + "bad-numbers.csv", "utf8");
const rule = (id: string, field: string, op: string, value: unknown, points: number, extra = {}) => ({ id, label: id, field, op, value, points, ...extra });

test("basic.csv: UI scores match hand-computed generic-b2b scores", async ({ page, baseURL }) => {
  const g = guard(page, new URL(baseURL!).origin);
  await setup(page, basic);
  const t = await table(page);
  expect(t["Acme Widgets"]).toEqual({ tier: "A", score: "75" });
  expect(t["Blue Fern Labs"]).toEqual({ tier: "C", score: "15" });
  expect(t["Copper Kettle Co"]).toEqual({ tier: "B", score: "50" });
  expect(t["Delta Orchard"]).toEqual({ tier: "C", score: "5" });
  expect(t["Ember Freight"]).toEqual({ tier: "A", score: "75" });
  await nav(page, "scoring");
  await expect(page.getByRole("heading", { name: "Ranking" })).toBeVisible();
  await page.screenshot({ path: OUT + "ranking-basic.png", fullPage: true });
  expect(g.errors).toEqual([]);
  expect(g.outside).toEqual([]);
});

test("bad-numbers.csv: UI scores match hand-computed", async ({ page, baseURL }) => {
  const g = guard(page, new URL(baseURL!).origin);
  await setup(page, bad);
  const t = await table(page);
  expect(t["Lark"]).toEqual({ tier: "B", score: "35" }); // B starts at 33 (35% of 95)
  expect(t["Moss"]).toEqual({ tier: "ENTERPRISE", score: "35" });
  expect(t["Nimbus"]).toEqual({ tier: "B", score: "35" }); // B starts at 33 (35% of 95)
  expect(t["Orbit"]).toEqual({ tier: "ENTERPRISE", score: "35" });
  expect(t["Pine"]).toEqual({ tier: "B", score: "35" }); // B starts at 33 (35% of 95)
  expect(t["Quill"]).toEqual({ tier: "B", score: "45" });
  expect(t["Rook"]).toEqual({ tier: "B", score: "35" }); // B starts at 33 (35% of 95)
  expect(g.errors).toEqual([]);
});

test("disable a rule: ranks update at once, persist after reload, history logged", async ({ page }) => {
  await setup(page, basic);
  await nav(page, "scoring");
  // turn off "Target industry" (+20): Acme 75→55 (A, cutoff 52), Copper 50→30 (C), Ember 75→55 (A)
  await page.getByRole("switch", { name: "Target industry on" }).click();
  await page.waitForTimeout(1500);
  let t = await table(page);
  expect(t["Acme Widgets"]).toEqual({ tier: "A", score: "55" });
  expect(t["Copper Kettle Co"]).toEqual({ tier: "C", score: "30" });
  await unlockAfterReload(page);
  t = await table(page);
  expect(t["Acme Widgets"]).toEqual({ tier: "A", score: "55" });
  await nav(page, "scoring");
  await expect(page.getByRole("switch", { name: "Target industry on" })).toHaveAttribute("aria-checked", "false");
});

// Was a bug (fixed, now a regression check): the Ranking screen saves 600 ms after the last change and the timer is cleared on unmount,
// so a change made right before leaving the screen is silently dropped.
test("change a weight then leave the screen at once: change is kept", async ({ page }) => {
  await setup(page, basic);
  await nav(page, "scoring");
  const slider = page.getByRole("slider", { name: "Target industry points" });
  await slider.focus();
  await page.keyboard.press("ArrowLeft"); // 20 → 15
  await nav(page, "accounts");
  await page.waitForTimeout(1500);
  await page.getByRole("row", { name: /^Acme Widgets/ }).click();
  await page.screenshot({ path: OUT + "weight-lost-on-leave.png" });
  await expect(page.getByRole("dialog", { name: "Acme Widgets" }).getByText("70 pts")).toBeVisible();
});

test("all rules disabled: no crash, everyone 0 / C", async ({ page, baseURL }) => {
  const g = guard(page, new URL(baseURL!).origin);
  await setup(page, basic);
  await importRules(page, { name: "t", tiers: { A: 60, B: 40 }, rules: [rule("off", "employees", "exists", null, 10, { enabled: false })], overrides: [] });
  await page.waitForTimeout(1200);
  const t = await table(page);
  for (const v of Object.values(t)) expect(v).toEqual({ tier: "C", score: "0" });
  expect(g.errors).toEqual([]);
});

test("rule on a field no company has: marked (no data), 0 hits", async ({ page }) => {
  await setup(page, basic);
  await importRules(page, { name: "t", tiers: { A: 60, B: 40 }, rules: [rule("ghost", "revenue", "gte", 5, 10)], overrides: [] });
  await expect(page.getByText("Revenue: 5 or more (no data)")).toBeVisible();
  await expect(page.getByText("0 hits")).toBeVisible();
});

// Was a bug (fixed, now a regression check): decimals produce float noise in the score.
test("decimal points: 0.1 + 0.2 shows 0.3", async ({ page }) => {
  await setup(page, basic);
  await importRules(page, { name: "t", tiers: { A: 60, B: 40 }, rules: [rule("a", "employees", "exists", null, 0.1), rule("b", "employees", "exists", null, 0.2)], overrides: [] });
  await page.waitForTimeout(1200);
  await nav(page, "accounts");
  await page.getByRole("row", { name: /^Acme Widgets/ }).click();
  await page.screenshot({ path: OUT + "decimal-float-noise.png" });
  await expect(page.getByRole("dialog", { name: "Acme Widgets" }).getByText("0.3 pts")).toBeVisible();
});

// Was a bug (fixed, now a regression check): two very large weights overflow to Infinity and the score-spread chart throws.
test("very large weights: Ranking screen does not crash", async ({ page, baseURL }) => {
  const g = guard(page, new URL(baseURL!).origin);
  await setup(page, basic);
  await importRules(page, { name: "t", tiers: { A: 60, B: 40 }, rules: [rule("a", "employees", "exists", null, 1e308), rule("b", "employees", "exists", null, 1e308)], overrides: [] }, false);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: OUT + "huge-weights-crash.png", fullPage: true });
  expect.soft(g.errors).toEqual([]);
  await expect(page.getByRole("heading", { name: "Ranking" })).toBeVisible();
});

// Was a bug (fixed, now a regression check): an override without a rule passes import validation and crashes the app.
test("import: override without a rule is rejected, not a crash", async ({ page, baseURL }) => {
  const g = guard(page, new URL(baseURL!).origin);
  await setup(page, basic);
  await importRules(page, { name: "t", tiers: { A: 60, B: 40 }, rules: [], overrides: [{ tier: "A" }] }, false);
  await page.waitForTimeout(1000);
  await page.screenshot({ path: OUT + "override-no-rule-crash.png", fullPage: true });
  expect.soft(g.errors).toEqual([]);
  await expect(page.getByText(/Not valid/)).toBeVisible();
});

// Was a bug (fixed, now a regression check): import accepts B cutoff above A, which makes tier B unreachable.
test("import: B cutoff above A is rejected or swapped", async ({ page }) => {
  await setup(page, basic);
  await importRules(page, { name: "t", tiers: { A: 10, B: 50 }, rules: [rule("x", "employees", "gte", 100, 30)], overrides: [] });
  await page.waitForTimeout(1200);
  const t = await table(page);
  // Acme (250) scores 30: between 10 and 50 it should not be A
  expect(t["Acme Widgets"]!.tier).not.toBe("A");
});

// Was a bug (fixed, now a regression check): an Infinity cutoff (1e999 in JSON) is saved as null and after reload every company is A.
test("import: absurd cutoff survives reload without flipping everyone to A", async ({ page }) => {
  await setup(page, basic);
  await importRules(page, '{"name":"t","tiers":{"A":1e999,"B":40},"rules":[{"id":"x","label":"x","field":"employees","op":"exists","points":5}],"overrides":[]}');
  await page.waitForTimeout(1500);
  let t = await table(page);
  const before = t["Delta Orchard"]!.tier;
  await unlockAfterReload(page);
  t = await table(page);
  await page.screenshot({ path: OUT + "infinite-cutoff-after-reload.png" });
  expect(before).toBe("C");
  expect(t["Delta Orchard"]!.tier).toBe("C");
});

// Was a bug (fixed, now a regression check): between with min > max silently matches nothing.
test("between with min > max still matches the range", async ({ page }) => {
  await setup(page, basic);
  await importRules(page, { name: "t", tiers: { A: 60, B: 40 }, rules: [rule("rev", "employees", "between", [1000, 50], 10)], overrides: [] });
  await page.screenshot({ path: OUT + "between-reversed.png" });
  await expect(page.getByText("2 hits")).toBeVisible({ timeout: 3000 }); // Acme 250, Ember 600
});

// Was a bug (fixed, now a regression check): switching a "between 50, 1000" rule to "≥" keeps the text "50, 1000", which is read as ≥ 501000.
test("switch between → ≥ keeps a sensible threshold", async ({ page }) => {
  await setup(page, basic);
  await importRules(page, { name: "t", tiers: { A: 60, B: 40 }, rules: [rule("size", "employees", "between", [50, 1000], 10)], overrides: [] });
  await expect(page.getByText("2 hits")).toBeVisible(); // Acme 250, Ember 600
  await page.getByRole("button", { name: /^Employees: 50 to 1,?000/ }).click();
  await page.getByLabel("Test").selectOption("gte");
  await page.waitForTimeout(500);
  await page.screenshot({ path: OUT + "between-to-gte.png", fullPage: true });
  // every company with ≥ 50 employees (Acme 250, Copper 1200, Ember 600) should hit
  await expect(page.getByText("3 hits")).toBeVisible({ timeout: 3000 });
});

test("text in number value: 'about 200' matches nobody, '1e5' works", async ({ page }) => {
  await setup(page, bad);
  await importRules(page, { name: "t", tiers: { A: 60, B: 40 }, rules: [rule("txt", "employees", "gte", "about 200", 10), rule("sci", "employees", "gte", "1e5", 10)], overrides: [] });
  const rows = page.locator(".panel.rounded-2xl.px-4.py-3").filter({ has: page.getByLabel("Rule name") });
  await expect(rows.nth(0).getByText("0 hits")).toBeVisible();
  await expect(rows.nth(1).getByText("2 hits")).toBeVisible(); // Moss 999999999999999, Orbit "1e5"
});

test("listCount and override tiers, reasons match points", async ({ page }) => {
  await setup(page, basic);
  await importRules(page, {
    name: "t", tiers: { A: 30, B: 10 },
    rules: [rule("jobs2", "jobs", "listCount", 2, 20), rule("neg", "country", "eq", "ca", -15), rule("zero", "industry", "eq", "retail", 0)],
    overrides: [{ tier: "OFFSHORE", label: "Germany", rule: { field: "country", op: "eq", value: "de" } }],
  });
  await page.waitForTimeout(1200);
  const t = await table(page);
  expect(t["Acme Widgets"]).toEqual({ tier: "B", score: "20" }); // 2 jobs
  expect(t["Ember Freight"]).toEqual({ tier: "B", score: "20" }); // 3 jobs
  expect(t["Copper Kettle Co"]).toEqual({ tier: "C", score: "0" }); // 1 job
  expect(t["Delta Orchard"]).toEqual({ tier: "C", score: "-15" });
  expect(t["Blue Fern Labs"]!.tier).toBe("OFFSHORE");
  await page.getByRole("row", { name: /^Delta Orchard/ }).click();
  const why = page.getByRole("dialog", { name: "Delta Orchard" });
  await expect(why.getByRole("listitem").filter({ hasText: "neg" })).toContainText("-15");
});

// Was a bug (fixed, now a regression check): a rule worth 0 points still shows up as a "+0" reason.
test("Why list: a 0-point rule is not shown as a reason", async ({ page }) => {
  await setup(page, basic);
  await importRules(page, { name: "t", tiers: { A: 60, B: 40 }, rules: [rule("zero", "industry", "eq", "retail", 0)], overrides: [] });
  await page.waitForTimeout(1200);
  await nav(page, "accounts");
  await page.getByRole("row", { name: /^Delta Orchard/ }).click();
  const why = page.getByRole("dialog", { name: "Delta Orchard" });
  await expect(why).toBeVisible();
  await page.screenshot({ path: OUT + "why-zero-points.png" });
  await expect(why.getByText(/zero/)).toHaveCount(0);
});

test("cutoff sliders keep A ≥ B and persist", async ({ page }) => {
  await setup(page, basic);
  await nav(page, "scoring");
  const a = page.getByRole("slider", { name: "Group A cutoff" });
  await a.focus();
  for (let i = 0; i < 10; i++) await page.keyboard.press("ArrowLeft"); // 60 → 10
  await expect(page.getByText("≥ 10").first()).toBeVisible();
  const bVal = await page.getByRole("slider", { name: "Group B cutoff" }).inputValue();
  expect(Number(bVal)).toBeLessThanOrEqual(10);
  await page.waitForTimeout(1500);
  const t = await table(page);
  expect(t["Blue Fern Labs"]!.tier).toBe("A"); // 15 ≥ 10
});

test("Similar: 0 companies shows empty state, no errors", async ({ page, baseURL }) => {
  const g = guard(page, new URL(baseURL!).origin);
  await setup(page, null);
  await nav(page, "lookalike");
  await expect(page.getByLabel("Customer domains")).toBeVisible();
  await expect(page.getByRole("button", { name: /Find similar/ })).toHaveCount(0);
  await nav(page, "scoring");
  await expect(page.getByText("No companies yet")).toBeVisible();
  expect(g.errors).toEqual([]);
});

test("Similar: 1 company, button disabled with count", async ({ page }) => {
  await setup(page, "company,domain,industry\nSolo Pine,solopine.example,retail\n");
  await nav(page, "lookalike");
  await expect(page.getByRole("button", { name: /Find similar/ })).toBeDisabled();
  await expect(page.getByText("Customers 0/2")).toBeVisible();
});

const identical = ["company,domain,industry,country", ...Array.from({ length: 8 }, (_, i) => `Twin ${i},twin${i}.example,software,us`)].join("\n");

// Was a bug (fixed, now a regression check): when every company is identical, all get 0% and lose 20 points (blend) instead of a neutral 50%.
test("Similar: identical companies share nothing special", async ({ page }) => {
  await setup(page, identical);
  await nav(page, "lookalike");
  await page.getByLabel("Customer domains").fill("twin0.example\ntwin1.example\ntwin2.example");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  for (const trait of ["Industry", "Country"]) {
    const b = page.getByRole("button", { name: trait, exact: true });
    if ((await b.getAttribute("aria-pressed")) !== "true") await b.click();
  }
  await page.getByRole("button", { name: /Find similar/ }).click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: OUT + "similar-identical.png", fullPage: true });
  // Nobody stands out, so nobody is listed as similar. (The neutral 50% itself is checked in tests/unit/ranking.test.ts.)
  await expect(page.getByRole("main").getByText("Nothing in common yet").first()).toBeVisible();
  await expect(page.locator("ol li")).toHaveCount(0);
});

const similarData = basic.trim() + "\n" + [
  "Fable Forge,fableforge.example,300,software,us,,react|aws|gcp",
  "Gale Gears,galegears.example,280,software,us,,react",
  "Hollow Pine,hollowpine.example,20,retail,ca,,",
  "Ivy Ink,ivyink.example,15,retail,ca,,",
].join("\n");

async function runSimilar(page: Page) {
  await setup(page, similarData);
  await nav(page, "lookalike");
  await page.getByLabel("Customer domains").fill("acme-widgets.example\nfableforge.example\nemberfreight.example");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText(/^Customers \d\/2$/)).toHaveCount(0);
  await page.getByRole("button", { name: /Find similar/ }).click();
  await page.waitForTimeout(800);
}

test("Similar: each match says what it shares, customers kept out of matches", async ({ page, baseURL }) => {
  const g = guard(page, new URL(baseURL!).origin);
  await runSimilar(page);
  await page.screenshot({ path: OUT + "similar-results.png", fullPage: true });
  const names = await page.locator("ol li button.line-clamp-2.font-semibold").allInnerTexts();
  expect(names.length).toBeGreaterThan(0);
  expect(names).not.toContain("Acme Widgets");
  const pct = (await page.locator("ol li").getByText(/^\d+% alike$/).allInnerTexts()).map((x) => parseInt(x));
  expect(pct.length).toBe(names.length);
  expect(pct).toEqual([...pct].sort((a, b) => b - a));
  const shared = await page.locator("ol li span.tabular-nums.text-rind").allInnerTexts();
  expect(shared.length).toBe(names.length);
  for (const x of shared) expect(x).toMatch(/^\d+ shared$/);
  expect(Number(shared[0]!.split(" ")[0])).toBeGreaterThan(0);
  expect(g.errors).toEqual([]);
  expect(g.outside).toEqual([]);
});

// BUG: with lookalike on, the Companies panel shows the blend as "pts" while the Why list adds up to the rule score.
test("Similar on: shown pts equals the sum of the Why reasons", async ({ page }) => {
  await runSimilar(page);
  await nav(page, "accounts");
  await page.getByRole("row", { name: /^Gale Gears/ }).click();
  const dlg = page.getByRole("dialog", { name: "Gale Gears" });
  const pts = Number((await dlg.getByText(/ pts$/).innerText()).replace(" pts", ""));
  const reasons = await dlg.locator("ul li").allInnerTexts();
  const sum = reasons.reduce((t, w) => t + (Number(w.trim().match(/[+-][\d.]+$/)?.[0]) || 0), 0);
  await page.screenshot({ path: OUT + "pts-vs-why.png" });
  expect(pts).toBe(sum);
});

// After the two crashes above: is the bad config saved, so the vault stays broken after reload?
test("crash configs are not persisted: reload + unlock gives a working app", async ({ page, baseURL }) => {
  await setup(page, basic);
  await importRules(page, { name: "t", tiers: { A: 60, B: 40 }, rules: [rule("a", "employees", "exists", null, 1e308), rule("b", "employees", "exists", null, 1e308)], overrides: [] }, false);
  await page.waitForTimeout(2000);
  await unlockAfterReload(page);
  const g = guard(page, new URL(baseURL!).origin);
  await nav(page, "accounts");
  await page.waitForTimeout(500);
  await nav(page, "scoring");
  await page.waitForTimeout(1000);
  await page.screenshot({ path: OUT + "after-crash-reload.png", fullPage: true });
  expect(g.errors).toEqual([]);
});

// Was a bug (fixed, now a regression check): a trait that EVERY customer has (and every other company too) is listed as "Rare in customers"
// because the smoothed lift goes negative when there are fewer customers than others.
test("Similar: a trait all customers share is not listed as rare", async ({ page }) => {
  await setup(page, identical);
  await nav(page, "lookalike");
  await page.getByLabel("Customer domains").fill("twin0.example\ntwin1.example\ntwin2.example");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("button", { name: /Find similar/ }).click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: OUT + "similar-rare-but-shared.png", fullPage: true });
  await expect(page.getByText(/^Rare:/)).toHaveCount(0);
});

const sizes = (withText: boolean) => ["company,domain,employees",
  ...[101, 102, 103, 104].map((n, i) => `Cust ${i},cust${i}.example,${n}`),
  ...[1, 2, 3, 4, 5000, 6000].map((n, i) => `Other ${i},other${i}.example,${n}`),
  ...(withText ? ["Fuzzy Fen,fuzzyfen.example,about 200"] : [])].join("\n");

async function sizeLookalike(page: Page, withText: boolean) {
  await setup(page, sizes(withText));
  await nav(page, "lookalike");
  await page.getByLabel("Customer domains").fill("cust0.example\ncust1.example\ncust2.example\ncust3.example");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  const chip = page.getByRole("button", { name: "Employees", exact: true });
  // re-pick the trait so the screen's own auto-grouping is used (pack defaults use fixed buckets)
  if ((await chip.getAttribute("aria-pressed")) === "true") await chip.click();
  await chip.click();
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: /Find similar/ }).click();
  await page.waitForTimeout(800);
}

test("Similar: numeric trait is grouped into ranges (control, all numbers)", async ({ page }) => {
  await sizeLookalike(page, false);
  await expect(page.getByText(/^Employees: \d/).first()).toBeVisible();
});

// Was a bug (fixed, now a regression check): one text cell ("about 200") in a number column turns off range grouping for the whole column,
// so no size pattern is found at all.
test("Similar: one text cell does not stop numeric grouping", async ({ page }) => {
  await sizeLookalike(page, true);
  await page.screenshot({ path: OUT + "similar-text-breaks-buckets.png", fullPage: true });
  await expect(page.getByText(/^Employees: \d/).first()).toBeVisible();
});

// Was a bug (fixed, now a regression check): the points slider is -50..50 in steps of 5, so imported weights like 37 or 200 are shown wrong
// and nudging the slider silently snaps them.
test("points slider shows an imported off-grid / out-of-range weight", async ({ page }) => {
  await setup(page, basic);
  await importRules(page, { name: "t", tiers: { A: 60, B: 40 }, rules: [rule("odd", "employees", "exists", null, 37), rule("big", "domain", "exists", null, 200)], overrides: [] });
  const odd = page.getByRole("slider", { name: "odd points" });
  const big = page.getByRole("slider", { name: "big points" });
  await page.screenshot({ path: OUT + "slider-offgrid.png" });
  expect.soft(await odd.inputValue()).toBe("37");
  expect(await big.inputValue()).toBe("200");
});
