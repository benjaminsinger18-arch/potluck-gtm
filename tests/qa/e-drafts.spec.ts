import { expect, test, type Page } from "@playwright/test";
import { readFileSync, mkdirSync } from "node:fs";
import { FIX, freshVault, guard } from "./helpers";
import { TEST_PASSPHRASE } from "../e2e/fixtures";

/** QA worker E: Drafts (studio, templates, merge fields, export) and Changes (Save today, Compare). Fake data only. */

const SHOT = "qa-out/e";
mkdirSync(SHOT, { recursive: true });
const HEAD = "company,domain,employees,industry,country,jobs,tech";
const BAD = /\bundefined\b|\bnull\b|\bNaN\b|\[object Object\]/;

const TITLE: Record<string, string> = { accounts: "Companies", drafts: "Drafts", signals: "Changes", settings: "Settings" };
async function nav(page: Page, r: string) {
  await page.evaluate((x) => { location.hash = `/${x}`; }, r);
  await expect(page.getByRole("heading", { level: 1, name: new RegExp(`^${TITLE[r]}`) }).first()).toBeVisible();
  await page.waitForTimeout(150);
}

async function importCsv(page: Page, csv: string) {
  await nav(page, "accounts");
  await page.getByRole("button", { name: /^(Add companies|Add)$/ }).first().click();
  await page.getByLabel("CSV text").fill(csv);
  await page.getByRole("button", { name: /^Add \d+/ }).click();
  await expect(page.getByLabel("CSV text")).toHaveCount(0);
}

/** Fresh vault ships demo companies; remove them so only our fake rows exist. */
async function cleanStart(page: Page) {
  await freshVault(page);
  await nav(page, "accounts");
  const clear = page.getByRole("button", { name: /Remove all/ });
  await expect(clear.or(page.getByRole("button", { name: "Add companies" })).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Companies" })).toBeVisible();
  await page.waitForTimeout(300);
  if (await clear.count()) { await clear.click(); await page.getByRole("button", { name: /Remove all .*Click again/ }).click(); }
  await expect(page.getByRole("button", { name: "Add companies" })).toBeVisible();
}

async function makeDrafts(page: Page) {
  await nav(page, "drafts");
  await page.getByRole("button", { name: /^Draft \d+/ }).click();
  await expect(page.getByRole("list", { name: "Drafts" })).toBeVisible();
}

async function pickDraft(page: Page, name: string | RegExp) {
  await page.getByRole("list", { name: "Drafts" }).getByRole("button", { name }).first().click();
  await expect(page.locator("article header").getByText(name).first()).toBeVisible();
}

const subjectOf = (page: Page) => page.getByLabel("Subject", { exact: true }).inputValue();
const bodyOf = async (page: Page) => (await page.getByRole("button", { name: "Edit body" }).textContent()) ?? "";

async function setProfile(page: Page, p: Partial<Record<"Company" | "Product" | "What it does" | "Your name" | "Postal address", string>>) {
  await nav(page, "settings");
  for (const [k, v] of Object.entries(p)) await page.getByLabel(new RegExp(`^${k}`)).first().fill(v);
  await page.waitForTimeout(600); // debounced save
}

async function waitSaved(page: Page) { await page.waitForTimeout(900); }

async function unlockAfterReload(page: Page) {
  await page.reload();
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back" })).toHaveCount(0);
}

/* ------------------------------------------------------------------ Drafts */

test("empty profile: drafts show [verify] marks, never blank/undefined/null/NaN", async ({ page, baseURL }) => {
  const g = guard(page, new URL(baseURL!).origin);
  await cleanStart(page);
  await importCsv(page, readFileSync(FIX + "basic.csv", "utf8"));
  await nav(page, "drafts");
  await expect(page.getByText(/Missing product and postal address/)).toBeVisible();
  await makeDrafts(page);
  for (const btn of await page.getByRole("list", { name: "Drafts" }).getByRole("button").all()) {
    await btn.click();
    const subj = await subjectOf(page), body = await bodyOf(page);
    expect(subj.trim()).not.toBe("");
    expect(subj + body).not.toMatch(BAD);
    expect(body).toContain("your name");
    expect(body).toContain("postal address");
    await expect(page.locator("article footer")).toContainText(/to check/);
  }
  await page.screenshot({ path: `${SHOT}/empty-profile-draft.png`, fullPage: true });
  expect(g.errors).toEqual([]);
  expect(g.outside).toEqual([]);
});

test("unicode / script / merge-field company names render as text, no script runs", async ({ page, baseURL }) => {
  const g = guard(page, new URL(baseURL!).origin);
  let dialog = false;
  page.on("dialog", (d) => { dialog = true; void d.dismiss(); });
  await cleanStart(page);
  await importCsv(page, readFileSync(FIX + "unicode-injection.csv", "utf8"));
  await makeDrafts(page);
  await expect(page.getByRole("list", { name: "Drafts" }).getByText("<script>alert(1)</script>").first()).toBeVisible();
  await pickDraft(page, "{{first_name}} Corp");
  expect(await subjectOf(page)).toContain("{{first_name}} Corp");
  for (const btn of await page.getByRole("list", { name: "Drafts" }).getByRole("button").all()) {
    await btn.click();
    expect((await subjectOf(page)) + (await bodyOf(page))).not.toMatch(BAD);
  }
  await page.screenshot({ path: `${SHOT}/unicode-drafts.png`, fullPage: true });
  expect(dialog).toBe(false);
  expect(g.errors).toEqual([]);
  expect(g.outside).toEqual([]);
});

test("malformed merge fields: well-formed ones render, unknown ones are flagged", async ({ page }) => {
  await cleanStart(page);
  await setProfile(page, { Product: "Fakeflow", "What it does": "cuts close time", "Your name": "Pat Tester", Company: "Testco", "Postal address": "1 Fake St" });
  await importCsv(page, `${HEAD}\nNimbus Test Co,nimbus.example,300,software,us,,`);
  await nav(page, "drafts");
  await page.getByRole("tab", { name: "Templates" }).first().click();
  await page.getByLabel("Default subject").fill("Hi {{ name }} {{unknown}}");
  await page.getByLabel("Default body").fill("A {{ name }} B {{unknown}} C {{name|}} D");
  await page.getByRole("tab", { name: /^Drafts \d/ }).first().click();
  await makeDrafts(page);
  const subj = await subjectOf(page), body = await bodyOf(page);
  expect(subj).toBe("Hi Nimbus Test Co [verify: unknown]");
  expect(subj).toContain("Nimbus Test Co");
  expect(body).toContain("A Nimbus Test Co B");
  await expect(page.locator("article footer")).toContainText(/to check/);
});

// Fixed (was a bug): a malformed merge field ({{}}, {{name!}}, a lone {{) is left verbatim in the draft, not flagged,
// and the draft says "Ready to copy". Cause: drafts.ts render() returns `whole` when MERGE_KEY fails.
test("broken merge syntax never reaches a 'Ready to copy' draft", async ({ page }) => {
  await cleanStart(page);
  await setProfile(page, { Product: "Fakeflow", "What it does": "cuts close time", "Your name": "Pat Tester", Company: "Testco", "Postal address": "1 Fake St" });
  await importCsv(page, `${HEAD}\nNimbus Test Co,nimbus.example,300,software,us,,`);
  await nav(page, "drafts");
  await page.getByRole("tab", { name: "Templates" }).first().click();
  await page.getByLabel("Default subject").fill("Idea for {{name!}}");
  await page.getByLabel("Default body").fill("Hi {{}}, about {{name!}} and {{ unclosed.");
  await page.getByRole("tab", { name: /^Drafts \d/ }).first().click();
  await makeDrafts(page);
  await page.screenshot({ path: `${SHOT}/malformed-merge-ready.png`, fullPage: true });
  const all = (await subjectOf(page)) + (await bodyOf(page));
  const leftover = /\{\{/.test(all);
  // Correct: either no leftover braces, or the draft is flagged for checking.
  if (leftover) await expect(page.locator("article footer")).toContainText(/to check/, { timeout: 2000 });
});

test("{{{{x}}}} nested braces: inner field flagged", async ({ page }) => {
  await cleanStart(page);
  await setProfile(page, { Product: "Fakeflow", "What it does": "cuts close time", "Your name": "Pat Tester", Company: "Testco", "Postal address": "1 Fake St" });
  await importCsv(page, `${HEAD}\nNimbus Test Co,nimbus.example,300,software,us,,`);
  await nav(page, "drafts");
  await page.getByRole("tab", { name: "Templates" }).first().click();
  await page.getByLabel("Default body").fill("Hi {{{{x}}}}");
  await page.getByRole("tab", { name: /^Drafts \d/ }).first().click();
  await makeDrafts(page);
  await expect(page.locator("article footer")).toContainText(/to check/);
});

// Fixed (was a bug): an empty template subject gives a draft with a blank subject marked "Ready to copy".
test("blank template subject is flagged, not 'Ready to copy'", async ({ page }) => {
  await cleanStart(page);
  await setProfile(page, { Product: "Fakeflow", "What it does": "cuts close time", "Your name": "Pat Tester", Company: "Testco", "Postal address": "1 Fake St" });
  await importCsv(page, `${HEAD}\nNimbus Test Co,nimbus.example,300,software,us,,`);
  await nav(page, "drafts");
  await page.getByRole("tab", { name: "Templates" }).first().click();
  await page.getByLabel("Default subject").fill("");
  await page.getByLabel("Default body").fill("");
  await page.getByRole("tab", { name: /^Drafts \d/ }).first().click();
  await makeDrafts(page);
  await page.screenshot({ path: `${SHOT}/blank-subject-ready.png`, fullPage: true });
  expect(await subjectOf(page)).toBe("");
  await expect(page.locator("article footer")).not.toContainText("Ready to copy", { timeout: 2000 });
});

// Fixed (was a bug): whitespace-only Product/Your name pass as filled: no "Missing" banner, no [verify], blank gap in the email.
test("whitespace-only profile values count as missing", async ({ page }) => {
  await cleanStart(page);
  await setProfile(page, { Product: "   ", "What it does": "   ", "Postal address": "1 Fake St" });
  await importCsv(page, `${HEAD}\nNimbus Test Co,nimbus.example,300,software,us,,`);
  await makeDrafts(page);
  const body = await bodyOf(page);
  await page.screenshot({ path: `${SHOT}/whitespace-product.png`, fullPage: true });
  expect(body).toContain("your product");
});

test("signature: empty name + company -> [verify: your name]; company only -> company", async ({ page }) => {
  await cleanStart(page);
  await setProfile(page, { Product: "Fakeflow", "What it does": "cuts close time", "Postal address": "1 Fake St" });
  await importCsv(page, `${HEAD}\nNimbus Test Co,nimbus.example,300,software,us,,\nOrbit Test Co,orbit.example,300,software,us,,`);
  await makeDrafts(page);
  await pickDraft(page, "Nimbus Test Co");
  expect(await bodyOf(page)).toContain("your name");
  await setProfile(page, { Company: "Testco" });
  await nav(page, "drafts");
  // existing drafts keep their old footer; new drafts would take the company. Delete and redraft one.
  await pickDraft(page, "Nimbus Test Co");
  await page.getByRole("button", { name: "Delete draft" }).click();
  await page.getByRole("button", { name: "Confirm delete draft" }).click();
  await page.getByRole("button", { name: /^Draft \d+/ }).click();
  await pickDraft(page, "Nimbus Test Co");
  const body = await bodyOf(page);
  expect(body).toMatch(/\nTestco\n1 Fake St/);
  expect(body).not.toMatch(BAD);
  expect(body).not.toMatch(/^, |\n, /m);
});

test("body edit persists after reload", async ({ page }) => {
  await cleanStart(page);
  await importCsv(page, `${HEAD}\nNimbus Test Co,nimbus.example,300,software,us,,`);
  await makeDrafts(page);
  await page.getByRole("button", { name: "Edit body" }).click();
  await page.getByLabel("Body", { exact: true }).fill("Edited body ✓ 日本語");
  await page.getByLabel("Body", { exact: true }).press("Escape");
  await page.getByLabel("Subject", { exact: true }).fill("Edited subject");
  await waitSaved(page);
  await unlockAfterReload(page);
  await nav(page, "drafts");
  expect(await subjectOf(page)).toBe("Edited subject");
  expect(await bodyOf(page)).toContain("Edited body ✓ 日本語");
});

test("3,000-char company name: no horizontal overflow in Drafts", async ({ page }) => {
  await cleanStart(page);
  const long = "Verylongname".repeat(250);
  await importCsv(page, `${HEAD}\n${long},long.example,300,software,us,,`);
  await makeDrafts(page);
  await page.screenshot({ path: `${SHOT}/long-name-drafts.png`, fullPage: true });
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(0);
  await page.setViewportSize({ width: 390, height: 800 });
  await page.waitForTimeout(300);
  const overM = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  await page.screenshot({ path: `${SHOT}/long-name-drafts-390.png`, fullPage: true });
  expect(overM).toBeLessThanOrEqual(0);
});

test("CSV export: header, UTF-8 names, formula cells neutralised, newlines quoted", async ({ page }) => {
  await cleanStart(page);
  await importCsv(page, `${HEAD}\n株式会社テスト,jp.example,300,software,us,,\n"=HYPERLINK(""http://evil.example"")",formula.example,300,software,us,,\n"Juniper\nTwo Lines",juniper.example,300,software,us,,`);
  await makeDrafts(page);
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export CSV" }).click()]);
  expect(dl.suggestedFilename()).toMatch(/^potluck-drafts-\d{4}-\d{2}-\d{2}\.csv$/);
  const raw = readFileSync((await dl.path())!);
  const text = raw.toString("utf8").replace(/^\uFEFF/, "");
  expect(text.split("\n")[0]).toBe("account,step,template,subject,body,flags");
  expect(text).toContain("株式会社テスト");
  expect(text).not.toMatch(/(^|,)"?=HYPERLINK/m);
  expect(text).toContain("'=HYPERLINK");
  expect(text).toContain('"Juniper\nTwo Lines"');
});

// Fixed (was bad design): the drafts CSV has no UTF-8 BOM, so Excel (Windows/Mac) opens non-Latin names as mojibake.
test("CSV export starts with a UTF-8 BOM for Excel", async ({ page }) => {
  await cleanStart(page);
  await importCsv(page, `${HEAD}\n株式会社テスト,jp.example,300,software,us,,`);
  await makeDrafts(page);
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export CSV" }).click()]);
  const raw = readFileSync((await dl.path())!);
  expect([...raw.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
});

test(".eml export: headers safe from newline injection, non-Latin subject encoded", async ({ page }) => {
  await cleanStart(page);
  await importCsv(page, `${HEAD}\n"Juniper\r\nBcc: victim@evil.example",juniper.example,300,software,us,,\nÅngström Lab,ang.example,300,software,us,,`);
  await makeDrafts(page);
  for (const [name, file] of [[/Juniper/, "juniper"], [/Ångström/, "ang"]] as const) {
    await pickDraft(page, name);
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download email file" }).click()]);
    expect(dl.suggestedFilename()).toMatch(/\.eml$/);
    const eml = readFileSync((await dl.path())!, "utf8");
    const [head] = eml.split("\r\n\r\n");
    const lines = head!.replace(/\r\n[ \t]/g, " ").split("\r\n"); // unfold folded header lines (RFC 5322)
    for (const l of lines) expect(l).toMatch(/^(X-Unsent|To|Subject|MIME-Version|Content-Type|Content-Transfer-Encoding):/);
    expect(head).not.toMatch(/Bcc/i);
    for (const l of head!.split("\r\n")) expect(l.length).toBeLessThanOrEqual(78);
    const subj = lines.find((l) => l.startsWith("Subject:"))!;
    expect(subj).toMatch(/^Subject: =\?UTF-8\?B\?[A-Za-z0-9+/=]+\?=( =\?UTF-8\?B\?[A-Za-z0-9+/=]+\?=)*$/);
    const decoded = Buffer.concat([...subj.matchAll(/B\?([A-Za-z0-9+/=]+)\?=/g)].map((m) => Buffer.from(m[1]!, "base64"))).toString("utf8");
    expect(decoded).toContain(file === "ang" ? "Ångström Lab" : "Juniper");
  }
});

// Fixed (was bad design): .eml body uses bare LF line ends (RFC 5322 needs CRLF) and has no line-length limit,
// so a long company name yields a >998-char line under Content-Transfer-Encoding: 8bit.
test(".eml body is RFC 5322 clean (CRLF, lines <= 998)", async ({ page }) => {
  await cleanStart(page);
  const long = "Verylongname".repeat(250);
  await importCsv(page, `${HEAD}\n${long},long.example,300,software,us,,`);
  await makeDrafts(page);
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download email file" }).click()]);
  const eml = readFileSync((await dl.path())!, "utf8");
  const body = eml.split("\r\n\r\n").slice(1).join("\r\n\r\n");
  expect(body.replace(/\r\n/g, "")).not.toContain("\n");
  for (const l of eml.split("\r\n")) expect(l.length).toBeLessThanOrEqual(998);
});

// Fixed (was a bug): privacy shield misses company names that start/end with non-word chars (CJK, emoji, "Inc."),
// so "What the AI sees" (and the copy-paste prompt) contains the real company name. Cause: pii.ts literal() wraps in \b.
test("privacy shield hides odd company names in the AI prompt", async ({ page }) => {
  await cleanStart(page);
  await importCsv(page, `${HEAD}\n株式会社テスト,jp.example,300,software,us,,\n"Harbor, Inc.",harbor.example,300,software,us,,\n🍀 Lucky Co,lucky.example,300,software,us,,\nNimbus Test Co,nimbus.example,300,software,us,,`);
  await makeDrafts(page);
  const leaks: string[] = [];
  for (const name of ["Nimbus Test Co", "株式会社テスト", "Harbor, Inc.", "🍀 Lucky Co"]) {
    await pickDraft(page, name);
    await page.getByRole("button", { name: "What the AI sees" }).click();
    const txt = await page.getByLabel("AI prompt preview").inputValue();
    if (txt.includes(name)) leaks.push(name);
    if (name === "株式会社テスト") await page.screenshot({ path: `${SHOT}/shield-leak-cjk.png` });
    await page.keyboard.press("Escape");
    await expect(page.getByLabel("AI prompt preview")).toHaveCount(0);
  }
  console.log("SHIELD LEAKS", JSON.stringify(leaks));
  expect(leaks).toEqual([]);
});

// Fixed (was bad design): singular count reads "1 drafts" (list header and toast "1 drafts. Nothing sent."). Cause: Drafts.tsx:200, :156.
test("one draft reads '1 draft', not '1 drafts'", async ({ page }) => {
  await cleanStart(page);
  await importCsv(page, `${HEAD}\nNimbus Test Co,nimbus.example,300,software,us,,`);
  await makeDrafts(page);
  await expect(page.getByText(/\b1 drafts\b/).first()).toHaveCount(0, { timeout: 2000 });
});

/* ------------------------------------------------------------------ Changes */

async function saveToday(page: Page) {
  await nav(page, "signals");
  await page.getByRole("button", { name: "Save today" }).click();
  await waitSaved(page);
}
async function compare(page: Page) {
  await nav(page, "signals");
  await page.getByRole("button", { name: "Compare" }).click();
  await page.getByRole("tab", { name: /^All \d+/ }).click();
}
const eventRows = (page: Page) => page.locator("div.glass.flex.items-center.rounded-xl");

test("Save today twice, then Compare: no changes, no duplicates", async ({ page, baseURL }) => {
  const g = guard(page, new URL(baseURL!).origin);
  await cleanStart(page);
  await importCsv(page, readFileSync(FIX + "basic.csv", "utf8"));
  await saveToday(page);
  await saveToday(page);
  await compare(page);
  await expect(page.getByText(/No new changes/)).toBeVisible();
  await expect(eventRows(page)).toHaveCount(0);
  await compare(page);
  await expect(eventRows(page)).toHaveCount(0);
  expect(g.errors).toEqual([]);
});

test("new companies imported after Save show as new, once", async ({ page }) => {
  await cleanStart(page);
  await importCsv(page, readFileSync(FIX + "basic.csv", "utf8"));
  await saveToday(page);
  await importCsv(page, `${HEAD}\nZed Test Co,zed.example,300,software,us,,\nYak Test Co,yak.example,40,retail,us,,`);
  await compare(page);
  await expect(eventRows(page)).toHaveCount(2);
  await expect(eventRows(page).filter({ hasText: "Zed Test Co" })).toHaveCount(1);
  await expect(eventRows(page).filter({ hasText: "Yak Test Co" })).toHaveCount(1);
  const today = new Date().toISOString().slice(0, 10);
  await expect(eventRows(page).first()).toContainText(today);
  await compare(page);
  await expect(eventRows(page)).toHaveCount(2);
  await page.screenshot({ path: `${SHOT}/changes-new.png`, fullPage: true });
});

// BUG: re-importing a company with new employees / new jobs (the only way to edit a company in the UI)
// does not update it: dedupe() keeps the old non-empty values and the old lists, so Compare reports nothing.
// Cause: packages/core/src/scoring.ts:75-76 (prev wins).
test.fail("edit via re-import (employees up, job added) shows in Changes", async ({ page }) => {
  await cleanStart(page);
  await importCsv(page, readFileSync(FIX + "basic.csv", "utf8"));
  await saveToday(page);
  await importCsv(page, `${HEAD}\nAcme Widgets,acme-widgets.example,900,software,us,Engineer;Designer;Recruiter,react|aws`);
  await compare(page);
  await page.screenshot({ path: `${SHOT}/changes-reimport-nothing.png`, fullPage: true });
  await expect(eventRows(page).filter({ hasText: "employees: 250 → 900" })).toHaveCount(1, { timeout: 2000 });
  await expect(eventRows(page).filter({ hasText: /New jobs: Recruiter/ })).toHaveCount(1, { timeout: 2000 });
});

test("removed companies show as removed with plain wording and no fake tier", async ({ page }) => {
  await cleanStart(page);
  await importCsv(page, readFileSync(FIX + "basic.csv", "utf8"));
  await saveToday(page);
  // Only way to delete: remove all, then add back a subset.
  await nav(page, "accounts");
  const clear = page.getByRole("button", { name: /Remove all/ }).first();
  await clear.click();
  await clear.click();
  await importCsv(page, `${HEAD}\nAcme Widgets,acme-widgets.example,250,software,us,Engineer;Designer,react|aws`);
  await compare(page);
  await page.screenshot({ path: `${SHOT}/changes-removed.png`, fullPage: true });
  const removed = eventRows(page).filter({ hasText: /disappeared|Removed|Gone/i });
  await expect(removed).toHaveCount(4);
  await expect(eventRows(page)).toHaveCount(4);
});

// Fixed (was bad design): removed rows read "Account disappeared (acquired? renamed?)" (extra words; rule: labels only)
// and show a "C" tier badge for a company that no longer exists. Cause: diff.ts:39, Signals.tsx:90 (tierOf ?? "C").
test("removed row: short label, no tier badge", async ({ page }) => {
  await cleanStart(page);
  await importCsv(page, `${HEAD}\nNimbus Test Co,nimbus.example,300,software,us,,\nOrbit Test Co,orbit.example,300,software,us,,`);
  await saveToday(page);
  await nav(page, "accounts");
  const clear = page.getByRole("button", { name: /Remove all/ }).first();
  await clear.click(); await clear.click();
  await importCsv(page, `${HEAD}\nNimbus Test Co,nimbus.example,300,software,us,,`);
  await compare(page);
  const row = eventRows(page).filter({ hasText: "Orbit Test Co" });
  await expect(row).toHaveCount(1);
  await expect(row).not.toContainText("?", { timeout: 2000 });
  await expect(row.getByText(/^C$/)).toHaveCount(0, { timeout: 2000 });
});

// Fixed (was a bug): dates are UTC, not local. In Auckland at 08:00 on 15 Dec the save shows "Last 2026-12-14" and events are
// dated the 14th. Cause: Signals.tsx:59 last.at.slice(0,10) and lib/utils.ts:15 today() use toISOString().
test.describe("timezone", () => {
  test.use({ timezoneId: "Pacific/Auckland" });
  test("Save today / Compare use the local date", async ({ page }) => {
    await page.clock.setFixedTime(new Date("2026-12-15T08:00:00+13:00"));
    await cleanStart(page);
    await importCsv(page, readFileSync(FIX + "basic.csv", "utf8"));
    await saveToday(page);
    await page.screenshot({ path: `${SHOT}/tz-last-date.png` });
    await importCsv(page, `${HEAD}\nZed Test Co,zed.example,300,software,us,,`);
    await compare(page);
    await page.screenshot({ path: `${SHOT}/tz-event-date.png`, fullPage: true });
    await expect(eventRows(page).first()).toContainText("2026-12-15", { timeout: 2000 });
    await expect(page.getByText("Last 2026-12-15")).toBeVisible({ timeout: 2000 });
  });
});

test("Changes survives reload: snapshot and events persisted", async ({ page }) => {
  await cleanStart(page);
  await importCsv(page, readFileSync(FIX + "basic.csv", "utf8"));
  await saveToday(page);
  await importCsv(page, `${HEAD}\nZed Test Co,zed.example,300,software,us,,`);
  await compare(page);
  await expect(eventRows(page)).toHaveCount(1);
  await waitSaved(page);
  await unlockAfterReload(page);
  await nav(page, "signals");
  await expect(page.getByText(/^Last \d{4}-\d{2}-\d{2}$/)).toBeVisible();
  await page.getByRole("tab", { name: /^All \d+/ }).click();
  await expect(eventRows(page)).toHaveCount(1);
});
