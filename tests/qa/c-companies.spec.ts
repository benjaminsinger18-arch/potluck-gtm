/**
 * QA worker C: Companies screen + import (Accounts.tsx, core csv.ts, match.ts).
 * Tests assert CORRECT behaviour. Known bugs are marked test.fail() with a comment,
 * so a green run means "every known bug still reproduces, everything else works".
 */
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { TEST_PASSPHRASE } from "../e2e/fixtures";
import { FIX, freshVault, guard } from "./helpers";

const SHOT = "qa-out/c/";
const FIXTURES = ["basic.csv", "bad-numbers.csv", "bom-semicolon.csv", "duplicates.csv", "headers-only.csv", "huge-field.csv", "missing-columns.csv", "name-only.csv", "quotes-newlines.csv", "ragged.csv", "unicode-injection.csv", "weird-domains.csv", "big-5000.csv"];

const dlg = (page: Page) => page.getByRole("dialog", { name: "Add companies" });
const status = (page: Page) => dlg(page).locator("p[aria-live=polite]");
const rows = (page: Page) => page.locator("tbody tr");
const fx = (f: string) => readFileSync(FIX + f, "utf8");

async function toCompanies(page: Page) {
  await page.evaluate(() => { location.hash = "/accounts"; });
  await expect(page.getByText(/No companies yet|total,/).first()).toBeVisible();
}
async function openImport(page: Page) {
  await page.getByRole("button", { name: /^(Add companies|Add)$/ }).first().click();
  await expect(dlg(page)).toBeVisible();
}
async function paste(page: Page, text: string) {
  await dlg(page).getByLabel(/CSV text|Domains/).evaluate((el: HTMLTextAreaElement, t) => {
    if (t.length < 20_000) { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(el, t); el.dispatchEvent(new Event("input", { bubbles: true })); return; }
    // A real paste: browsers take minutes to type in thousands of lines, so the app takes the clipboard itself.
    el.select(); const c = new DataTransfer(); c.setData("text/plain", t); el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: c, bubbles: true, cancelable: true }));
  }, text);
  await expect(status(page)).not.toHaveText("Reading");
}
async function addBtn(page: Page) { return dlg(page).getByRole("button", { name: /^(Add|Update)( \d+)?$/ }); }
async function importText(page: Page, text: string) {
  await openImport(page);
  await paste(page, text);
  await (await addBtn(page)).click();
  await expect(dlg(page)).toHaveCount(0);
}
async function setup(page: Page, baseURL?: string) {
  const g = guard(page, new URL(baseURL!).origin);
  await freshVault(page);
  await toCompanies(page);
  await expect(page.getByText("No companies yet")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add companies" })).toHaveCount(1);
  return g;
}
async function fieldsOf(page: Page, name: string | RegExp) {
  const d = page.getByRole("dialog", { name });
  await expect(d).toBeVisible();
  const out: Record<string, string> = {};
  const dts = d.locator("dt"), dds = d.locator("dd");
  for (let i = 0; i < (await dts.count()); i++) out[(await dts.nth(i).innerText()).trim().toLowerCase()] = (await dds.nth(i).innerText()).trim();
  return out;
}
const clean = (g: ReturnType<typeof guard>) => { expect(g.errors).toEqual([]); expect(g.outside).toEqual([]); };

// ---------- preview counts: paste vs file input must agree, and import count must equal preview ----------
for (const f of FIXTURES) {
  test(`fixture ${f}: paste and file input give the same preview, import adds "N new"`, async ({ page, baseURL }) => {
    const g = await setup(page, baseURL);
    await openImport(page);
    await paste(page, fx(f));
    const pasted = await status(page).innerText();
    await paste(page, "");
    await dlg(page).locator("input[type=file]").setInputFiles(FIX + f);
    await expect(dlg(page).getByText(f, { exact: true })).toBeVisible();
    await expect(status(page)).toHaveText(pasted);
    const m = pasted.match(/^([\d,]+) found, ([\d,]+) new/);
    const btn = await addBtn(page);
    if (!m) { await expect(btn).toBeDisabled(); await page.keyboard.press("Escape"); clean(g); return; }
    const found = Number(m[1]!.replace(/,/g, "")), fresh = Number(m[2]!.replace(/,/g, ""));
    const t0 = Date.now();
    await btn.click();
    await expect(page.getByText(new RegExp(`^${fresh.toLocaleString("en-US")} total`))).toBeVisible();
    const ms = Date.now() - t0;
    if (f === "big-5000.csv") console.log(`5000-row import -> table: ${ms} ms`);
    expect(found).toBeGreaterThan(0);
    await expect(page.getByText(`All ${fresh}`)).toBeVisible();
    clean(g);
  });
}

// ---------- clear messages ----------
test("empty file via file input says the file is empty (not 'needs a column')", async ({ page, baseURL }) => {
  const g = await setup(page, baseURL);
  await openImport(page);
  await dlg(page).locator("input[type=file]").setInputFiles(FIX + "empty.csv");
  await page.screenshot({ path: SHOT + "empty-file.png" });
  await expect(status(page)).toHaveText("Empty file");
  clean(g);
});

test("headers-only and missing columns: clear message, Add disabled", async ({ page, baseURL }) => {
  const g = await setup(page, baseURL);
  await openImport(page);
  await expect(status(page)).toHaveText(""); // no idle explanation
  await paste(page, fx("headers-only.csv"));
  await expect(status(page)).toHaveText("No rows.");
  await expect(await addBtn(page)).toBeDisabled();
  await paste(page, fx("missing-columns.csv"));
  await expect(status(page)).toHaveText("Need a company or domain column.");
  await expect(await addBtn(page)).toBeDisabled();
  clean(g);
});

test("Add button count matches what will actually be added (duplicates)", async ({ page, baseURL }) => {
  await setup(page, baseURL);
  await openImport(page);
  await paste(page, fx("duplicates.csv"));
  await expect(status(page)).toContainText("2 new");
  await page.screenshot({ path: SHOT + "add-5-but-2-new.png" });
  await expect(await addBtn(page)).toHaveText("Add 2");
});

// ---------- dedupe ----------
test("duplicates merge: same domain written differently, same name without domain", async ({ page, baseURL }) => {
  const g = await setup(page, baseURL);
  await importText(page, fx("duplicates.csv"));
  await expect(page.getByRole("status").filter({ hasText: "added" })).toContainText("2 added, 3 merged");
  await expect(rows(page)).toHaveCount(2);
  await rows(page).filter({ hasText: "kite.example" }).click();
  expect((await fieldsOf(page, "Kite Co")).employees).toBe("100"); // first non-empty value wins
  await page.keyboard.press("Escape");
  // re-import: nothing new
  await openImport(page);
  await paste(page, fx("duplicates.csv"));
  await expect(status(page)).toContainText("0 new");
  clean(g);
});

test("same name with and without a domain merges into one company", async ({ page, baseURL }) => {
  await setup(page, baseURL);
  await importText(page, "company,domain\nSolo Co,solo.example\nSolo Co,\n");
  await expect(rows(page)).toHaveCount(1);
});

// ---------- non-Latin names / ids ----------
test("non-Latin names without domain get distinct ids: clicking each opens itself", async ({ page, baseURL }) => {
  const g = await setup(page, baseURL);
  await importText(page, fx("unicode-injection.csv"));
  await expect(rows(page)).toHaveCount(10);
  for (const n of ["한국회사", "漢字公司"]) {
    await rows(page).filter({ hasText: n }).click();
    await page.waitForTimeout(500);
    if (await page.getByRole("dialog", { name: n }).count() === 0) await page.screenshot({ path: SHOT + "nonlatin-wrong-detail.png" });
    await expect(page.getByRole("dialog", { name: n })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
  clean(g);
});

test("unicode/script names render as text, no XSS, no dialogs", async ({ page, baseURL }) => {
  const g = await setup(page, baseURL);
  let dialogs = 0;
  page.on("dialog", (d) => { dialogs++; void d.dismiss(); });
  await importText(page, fx("unicode-injection.csv"));
  for (const n of ["🍀 Lucky Co", "شركة الاختبار", "株式会社テスト", "<script>alert(1)</script>", "<img src=x onerror=alert(2)>", "{{first_name}} Corp", '=HYPERLINK("http://evil.example")', "Spacey Co"])
    await expect(rows(page).filter({ hasText: n }).first()).toBeVisible();
  expect(await page.locator("tbody img").count()).toBe(0);
  await rows(page).filter({ hasText: "<img" }).click();
  await expect(page.getByRole("dialog", { name: "<img src=x onerror=alert(2)>" })).toBeVisible();
  await page.waitForTimeout(300);
  expect(dialogs).toBe(0);
  await page.screenshot({ path: SHOT + "unicode-table.png" });
  clean(g);
});

// ---------- numbers ----------
test("semicolon CSV with BOM: '1.200' (European thousands) reads as 1200", async ({ page, baseURL }) => {
  await setup(page, baseURL);
  await importText(page, fx("bom-semicolon.csv"));
  await rows(page).filter({ hasText: "Gale & Sons" }).click();
  expect((await fieldsOf(page, "Gale & Sons")).employees).toBe("1200");
  await page.keyboard.press("Escape");
  await rows(page).filter({ hasText: "Fjord Systems" }).click();
  const f = await fieldsOf(page, "Fjord Systems");
  await page.screenshot({ path: SHOT + "eu-number.png" });
  expect(f.company).toBeUndefined(); // BOM stripped: header 'company' detected as name col
  expect(f.employees).toBe("1200");
});

test("bad numbers keep their text, nothing crashes", async ({ page, baseURL }) => {
  const g = await setup(page, baseURL);
  await importText(page, fx("bad-numbers.csv"));
  await expect(rows(page)).toHaveCount(7);
  const check: Record<string, string> = { Lark: "-50", Moss: "999999999999999", Nimbus: "about 200", Orbit: "1e5", Quill: "12.5" };
  for (const [n, v] of Object.entries(check)) {
    await rows(page).filter({ hasText: n }).click();
    expect((await fieldsOf(page, n)).employees).toBe(v);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: n })).toHaveCount(0);
  }
  clean(g);
});

// ---------- quotes, ragged, layout ----------
test("quoted commas, escaped quotes, embedded newlines", async ({ page, baseURL }) => {
  const g = await setup(page, baseURL);
  await importText(page, fx("quotes-newlines.csv"));
  await expect(rows(page)).toHaveCount(3);
  await expect(page.getByRole("row", { name: /^Harbor, Inc\./ })).toHaveCount(1);
  await expect(rows(page).filter({ hasText: 'Iris "The Best" Labs' })).toHaveCount(1);
  await page.getByRole("row", { name: /^Harbor, Inc\./ }).click();
  expect((await fieldsOf(page, "Harbor, Inc.")).industry).toBe("software, cloud");
  clean(g);
});

test("ragged rows: short row kept, extra columns ignored", async ({ page, baseURL }) => {
  const g = await setup(page, baseURL);
  await importText(page, fx("ragged.csv"));
  await expect(rows(page)).toHaveCount(2);
  await expect(rows(page).filter({ hasText: "short.example" })).toHaveCount(1);
  await rows(page).filter({ hasText: "Extra Cols" }).click();
  expect((await fieldsOf(page, "Extra Cols")).employees).toBe("10");
  clean(g);
});

test("10k-char field and 3k-char name don't widen the page", async ({ page, baseURL }) => {
  const g = await setup(page, baseURL);
  await importText(page, fx("huge-field.csv"));
  const over = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(await over()).toBeLessThanOrEqual(0);
  await page.screenshot({ path: SHOT + "huge-table.png" });
  await rows(page).filter({ hasText: "Long Text Co" }).click();
  await expect(page.getByRole("dialog", { name: "Long Text Co" })).toBeVisible();
  expect(await over()).toBeLessThanOrEqual(0);
  await page.keyboard.press("Escape");
  await rows(page).filter({ hasText: "YYYYYYYY" }).click();
  const d = page.getByRole("dialog", { name: /^Y+$/ });
  await expect(d).toBeVisible();
  const box = await d.boundingBox();
  await page.screenshot({ path: SHOT + "huge-name-detail.png" });
  expect(box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  clean(g);
});

test("3,000-char name in the detail panel doesn't push the content off-screen", async ({ page, baseURL }) => {
  await setup(page, baseURL);
  await importText(page, fx("huge-field.csv"));
  await rows(page).filter({ hasText: "YYYYYYYY" }).click();
  const d = page.getByRole("dialog", { name: /^Y+$/ });
  await expect(d).toBeVisible();
  await page.screenshot({ path: SHOT + "huge-name-detail.png" });
  await expect(d.getByText("Why")).toBeInViewport();
});

// ---------- weird domains ----------
test("weird domains: invalid ones are not stored as domains", async ({ page, baseURL }) => {
  await setup(page, baseURL);
  await importText(page, fx("weird-domains.csv"));
  await page.screenshot({ path: SHOT + "weird-domains.png" });
  const text = await page.locator("tbody").innerText();
  expect(text).toContain("upper.example");
  expect(text).toContain("example.co.uk");
  for (const bad of ["not a domain", "localhost", "1.1", "mailto"]) expect(text, bad).not.toMatch(new RegExp(`^${bad.replace(".", "\\.")}$`, "m"));
});

test("weird domains: sub.deep.example.co.uk keeps its registrable part", async ({ page, baseURL }) => {
  const g = await setup(page, baseURL);
  await importText(page, fx("weird-domains.csv"));
  await expect(rows(page).filter({ hasText: "example.co.uk" })).toHaveCount(1);
  await expect(rows(page).filter({ hasText: "upper.example" })).toHaveCount(1);
  await expect(rows(page).filter({ hasText: "files.example" })).toHaveCount(1);
  clean(g);
});

test("Domains tab: domains-list.txt -> acme, beta (once), gamma.co.uk; junk dropped", async ({ page, baseURL }) => {
  const g = await setup(page, baseURL);
  await openImport(page);
  await dlg(page).getByRole("tab", { name: /Domains/ }).or(dlg(page).getByRole("button", { name: /Domains/ })).first().click();
  await paste(page, fx("domains-list.txt"));
  await expect(status(page)).toContainText("3 found, 3 new");
  await (await addBtn(page)).click();
  await expect(rows(page)).toHaveCount(3);
  const t = await page.locator("tbody").innerText();
  for (const d of ["acme.example", "beta.example", "gamma.co.uk"]) expect(t).toContain(d);
  clean(g);
});

test("Domains tab: blank shows a hint, invalid-only shows 'No domains.'", async ({ page, baseURL }) => {
  await setup(page, baseURL);
  await openImport(page);
  await dlg(page).getByRole("tab", { name: /Domains/ }).or(dlg(page).getByRole("button", { name: /Domains/ })).first().click();
  await paste(page, "localhost\n,,;;\nnot-a-domain");
  await expect(status(page)).toHaveText("No domains.");
  await expect(await addBtn(page)).toBeDisabled();
});

// ---------- table: search, tabs, keyboard, sort ----------
test("search by name and domain, Escape clears, no-match shows Clear filters", async ({ page, baseURL }) => {
  const g = await setup(page, baseURL);
  await importText(page, fx("basic.csv"));
  const s = page.getByLabel("Search companies");
  await s.fill("fern");
  await expect(rows(page)).toHaveCount(1);
  await s.fill("copperkettle.example");
  await expect(rows(page)).toHaveCount(1);
  await s.fill("zzz-nothing");
  await expect(rows(page)).toHaveCount(0);
  await expect(page.getByText("No matches.")).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(rows(page)).toHaveCount(5);
  await s.fill("acme");
  await s.press("Escape");
  await expect(s).toHaveValue("");
  await expect(page.getByText("5 of 5")).toBeVisible();
  clean(g);
});

test("group tabs: counts add up and filter the table", async ({ page, baseURL }) => {
  const g = await setup(page, baseURL);
  await importText(page, fx("big-5000.csv"));
  const labels = ["A", "B", "C", "Other"];
  let sum = 0;
  for (const l of labels) {
    const tab = page.getByRole("tab", { name: new RegExp(`^${l} \\d+$`) }).or(page.getByRole("button", { name: new RegExp(`^${l} \\d+$`) })).first();
    const n = Number((await tab.innerText()).split(" ")[1]);
    sum += n;
    await tab.click();
    await expect(page.getByText(new RegExp(`of ${n.toLocaleString("en-US")}$`))).toBeVisible();
  }
  expect(sum).toBe(5000);
  clean(g);
});

test("table rows: keyboard Enter opens detail, Escape closes", async ({ page, baseURL }) => {
  const g = await setup(page, baseURL);
  await importText(page, fx("basic.csv"));
  await rows(page).first().focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  clean(g);
});

test("table can be sorted by a column", async ({ page, baseURL }) => {
  const g = await setup(page, baseURL);
  await importText(page, fx("basic.csv"));
  const names = () => rows(page).locator("td:nth-child(2) .font-medium").allTextContents();
  const head = page.getByRole("button", { name: "Company" });
  await head.click();
  await expect(page.locator("th[aria-sort=ascending]")).toHaveCount(1);
  const asc = await names();
  expect(asc).toEqual([...asc].sort((x, y) => x.localeCompare(y)));
  await head.click();
  await expect(page.locator("th[aria-sort=descending]")).toHaveCount(1);
  expect(await names()).toEqual([...asc].reverse());
  await head.click(); // third click: back to default order
  await expect(page.locator("th[aria-sort=ascending], th[aria-sort=descending]")).toHaveCount(0);
  await page.getByRole("button", { name: "Score" }).click();
  const scores = await rows(page).locator("td:nth-child(3) .font-mono").allTextContents();
  const nums = scores.map((t) => parseFloat(t));
  expect(nums).toEqual([...nums].sort((x, y) => y - x));
  clean(g);
});

test("a single company can be edited and deleted from its detail panel", async ({ page, baseURL }) => {
  const g = await setup(page, baseURL);
  await importText(page, fx("basic.csv"));
  await page.getByRole("searchbox", { name: "Search companies" }).fill("Delta Orchard");
  await rows(page).first().click();
  const d = page.getByRole("dialog");
  await d.getByRole("button", { name: "Edit" }).click();
  await d.getByLabel("Domain").fill("not a domain");
  await expect(d.getByRole("button", { name: "Save" })).toBeDisabled();
  await d.getByLabel("Domain").fill("deltaorchard.example");
  await d.getByLabel("Name").fill("Delta Orchard Renamed");
  await d.getByLabel("employees").fill("abc");
  await expect(d.getByRole("alert")).toHaveText("Type a number, like 1200");
  await expect(d.getByRole("button", { name: "Save" })).toBeDisabled();
  await d.getByLabel("employees").fill("900");
  await page.keyboard.press("Escape"); // leaves the field, keeps the edit
  await expect(d.getByLabel("employees")).toHaveValue("900");
  await d.getByRole("button", { name: "Save" }).click();
  await expect(d.getByRole("heading", { name: "Delta Orchard Renamed" })).toBeVisible();
  await expect(d.getByText("900")).toBeVisible();
  // Saves start 50 ms after an edit; 300 ms is still faster than a person can reload. (Browsers don't
  // guarantee async writes finish during unload, so a machine-speed reload within ~50 ms can still lose an edit.)
  await page.waitForTimeout(300);
  await page.reload();
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
  await page.getByRole("button", { name: "Unlock" }).click();
  await toCompanies(page);
  await page.getByRole("searchbox", { name: "Search companies" }).fill("Renamed");
  await expect(rows(page)).toHaveCount(1);
  await rows(page).first().click();
  const del = page.getByRole("dialog").getByRole("button", { name: /^Delete/ });
  await del.click();
  await expect(del).toHaveText(/Delete\? Click again/);
  await del.click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(rows(page)).toHaveCount(0);
  clean(g);
});

test("Exclude moves a company out and Include brings it back", async ({ page, baseURL }) => {
  const g = await setup(page, baseURL);
  await importText(page, fx("basic.csv"));
  await rows(page).filter({ hasText: "Delta Orchard" }).click();
  await page.getByRole("dialog", { name: "Delta Orchard" }).getByRole("button", { name: "Exclude" }).click();
  await expect(page.getByRole("dialog", { name: "Delta Orchard" })).toHaveCount(0);
  await rows(page).filter({ hasText: "Delta Orchard" }).click();
  await page.getByRole("dialog", { name: "Delta Orchard" }).getByRole("button", { name: "Include" }).click();
  await expect(page.getByRole("dialog", { name: "Delta Orchard" }).getByRole("button", { name: "Exclude" })).toBeVisible();
  clean(g);
});

test("Remove all needs two clicks and empties the list", async ({ page, baseURL }) => {
  const g = await setup(page, baseURL);
  await importText(page, fx("basic.csv"));
  await page.getByRole("button", { name: "Remove all" }).click();
  await expect(rows(page)).toHaveCount(5);
  await page.getByRole("button", { name: /Remove all 5\? Click again/ }).click();
  await expect(page.getByText("No companies yet")).toBeVisible();
  clean(g);
});

// ---------- persistence ----------
test("imported companies survive reload + unlock", async ({ page, baseURL }) => {
  const g = await setup(page, baseURL);
  await importText(page, fx("unicode-injection.csv"));
  await page.waitForTimeout(1500);
  await page.reload();
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
  await page.getByRole("button", { name: "Unlock" }).click();
  await toCompanies(page);
  await expect(page.getByText(/^10 total/)).toBeVisible();
  clean(g);
});

// ---------- export ----------
async function exportCsv(page: Page) {
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export CSV" }).click()]);
  return readFileSync((await dl.path())!, "utf8");
}

test("export escapes formula cells and quotes commas/newlines", async ({ page, baseURL }) => {
  const g = await setup(page, baseURL);
  await importText(page, fx("unicode-injection.csv") + fx("quotes-newlines.csv").split("\n").slice(1).join("\n"));
  const csv = await exportCsv(page);
  expect(csv).toContain(`"'=HYPERLINK(""http://evil.example"")"`);
  expect(csv).toContain('"Harbor, Inc."');
  expect(csv).toContain('"Juniper\nTwo Lines"');
  clean(g);
});

test("export -> re-import into a fresh vault gives the same companies and fields", async ({ page, baseURL }) => {
  await setup(page, baseURL);
  await importText(page, fx("basic.csv"));
  await rows(page).filter({ hasText: "Ember Freight" }).click();
  const before = await fieldsOf(page, "Ember Freight");
  const jobsBefore = await page.getByRole("dialog", { name: "Ember Freight" }).getByText("Dispatcher").count();
  await page.keyboard.press("Escape");
  const csv = await exportCsv(page);
  await page.getByRole("button", { name: "Remove all" }).click();
  await page.getByRole("button", { name: /Click again/ }).click();
  await importText(page, csv);
  await expect(rows(page)).toHaveCount(5);
  await rows(page).filter({ hasText: "Ember Freight" }).click();
  const after = await fieldsOf(page, "Ember Freight");
  await page.screenshot({ path: SHOT + "reimport-detail.png" });
  expect(jobsBefore).toBe(1);
  await expect(page.getByRole("dialog", { name: "Ember Freight" }).getByText("Dispatcher")).toHaveCount(1);
  expect(after).toEqual(before);
});

test("export -> re-import keeps formula-looking names identical (with domain)", async ({ page, baseURL }) => {
  await setup(page, baseURL);
  await importText(page, fx("unicode-injection.csv"));
  const csv = await exportCsv(page);
  await openImport(page);
  await paste(page, csv);
  await expect(status(page)).toContainText("0 new");
});

test("export -> re-import keeps formula-looking names identical (no domain)", async ({ page, baseURL }) => {
  await setup(page, baseURL);
  await importText(page, "company,employees\n=SUM(1) Co,5\n-Minus Co,6\n");
  const csv = await exportCsv(page);
  await openImport(page);
  await paste(page, csv);
  await expect(status(page)).toContainText("0 new");
});

// ---------- performance ----------
test("5,000 rows: paste preview, import, show more and scroll are fast", async ({ page, baseURL }) => {
  const g = await setup(page, baseURL);
  await openImport(page);
  // Playwright's fill() of a 290 KB string alone takes ~20 s (harness cost, not the app), so load via the file input.
  let t = Date.now();
  await dlg(page).locator("input[type=file]").setInputFiles(FIX + "big-5000.csv");
  await expect(status(page)).toContainText("5000 found, 5000 new");
  const tPreview = Date.now() - t;
  t = Date.now();
  await (await addBtn(page)).click();
  await expect(page.getByText(/^5,000 total/)).toBeVisible();
  const tImport = Date.now() - t;
  t = Date.now();
  for (let i = 0; i < 5; i++) await page.getByRole("button", { name: /^Show more/ }).click();
  await expect(page.getByText("1,100 of 5,000")).toBeVisible();
  const tMore = Date.now() - t;
  t = Date.now();
  await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 800) { window.scrollTo(0, y); await new Promise(requestAnimationFrame); } });
  const tScroll = Date.now() - t;
  t = Date.now();
  await page.getByLabel("Search companies").fill("Fake Co 4999");
  await expect(rows(page)).toHaveCount(1);
  const tSearch = Date.now() - t;
  console.log(`perf ms: preview=${tPreview} import=${tImport} showMore x5=${tMore} scroll=${tScroll} search=${tSearch}`);
  expect(tPreview).toBeLessThan(2000);
  expect(tImport).toBeLessThan(2000);
  expect(tScroll).toBeLessThan(2000);
  expect(tSearch).toBeLessThan(2000);
  clean(g);
});

test("import modal: Escape closes and clears text; labelled controls", async ({ page, baseURL }) => {
  const g = await setup(page, baseURL);
  await openImport(page);
  await paste(page, fx("basic.csv"));
  await page.keyboard.press("Escape");
  await expect(dlg(page)).toHaveCount(0);
  await openImport(page);
  await expect(dlg(page).getByLabel("CSV text")).toHaveValue("");
  await expect(dlg(page).getByRole("button", { name: "browse" })).toBeVisible();
  clean(g);
});


test("order export: says all rows are one company, and another column can be picked", async ({ page }) => {
  await freshVault(page);
  await toCompanies(page);
  await openImport(page);
  await dlg(page).getByLabel("CSV text").fill('Order #,Ship-to Name,Company\n1,North Shop,Acme\n2,South Shop,Acme\n3,North Shop,Acme');
  await expect(status(page)).toContainText("3 found, 1 new. All rows are Acme");
  await dlg(page).getByLabel("Company column").selectOption("Ship-to Name");
  await expect(status(page)).toContainText("3 found, 2 new. First: North Shop");
  await dlg(page).getByLabel("CSV text").fill("Order #,Buyer\n1,Acme\n2,Beta");
  await expect(status(page)).toContainText("Need a company or domain column.");
  await dlg(page).getByLabel("Company column").selectOption("Buyer");
  await expect(status(page)).toContainText("2 found, 2 new");
  await dlg(page).getByRole("button", { name: "Add 2" }).click();
  await expect(page.getByText(/^2 total/)).toBeVisible();
});

const pick = (page: Page, name: string, buffer: Buffer) => dlg(page).locator("input[type=file]").setInputFiles({ name, mimeType: "application/octet-stream", buffer });

test("Excel: visible sheet, title row, gaps, dates and formulas", async ({ page }) => {
  await freshVault(page);
  await toCompanies(page);
  await openImport(page);
  await pick(page, "book.xlsx", readFileSync(FIX + "book.xlsx"));
  await expect(status(page)).toContainText("2 found, 2 new");
  await expect(dlg(page).getByLabel("CSV text")).toHaveValue('Company,Domain,Employees,Signed\n"Acme, Inc.",acme.com,250,2026-01-01\nZoë & Söhne,,10\n');
  await dlg(page).getByRole("button", { name: "Add 2" }).click();
  await expect(page.getByText("Zoë & Söhne").first()).toBeVisible();
});

test("PDF: a table over two pages, a plain list, a scan, and files that aren't what they say", async ({ page, context, baseURL }) => {
  const g = guard(page, new URL(baseURL!).origin);
  const print = await context.newPage();
  const pdf = async (html: string) => { await print.setContent(html); return print.pdf({ format: "A4" }); };
  const body = Array.from({ length: 60 }, (_, i) => `<tr><td>Company No ${i + 1}</td><td>company${i + 1}.com</td><td style="text-align:right">${(i + 1) * 1000}</td></tr>`).join("");
  const big = await pdf(`<h1>Customer list</h1><table style="width:100%;border-collapse:collapse"><thead><tr><th align=left>Company Name</th><th align=left>Website</th><th align=right>Employees</th></tr></thead><tbody>${body}</tbody></table>`);
  const list = await pdf("<div>Acme Tools</div><div>Beta Works</div><div>Gamma Ltd</div>"), scan = await pdf('<div style="width:200px;height:200px;background:red"></div>');
  await print.close();
  await freshVault(page);
  await toCompanies(page);
  await openImport(page);
  await pick(page, "customers.pdf", big);
  await expect(status(page)).toContainText("60 found, 60 new. First: Company No 1", { timeout: 15_000 });
  expect((await dlg(page).getByLabel("CSV text").inputValue()).split("\n").slice(0, 2)).toEqual(["Company Name,Website,Employees", "Company No 1,company1.com,1000"]);
  await pick(page, "list.pdf", list);
  await expect(status(page)).toContainText("3 found, 3 new. First: Acme Tools");
  await pick(page, "scan.pdf", scan);
  await expect(status(page)).toHaveText("No text in this PDF");
  await pick(page, "broken.pdf", Buffer.from("%PDF-1.7 nope"));
  await expect(status(page)).toHaveText("Can't read this file");
  await pick(page, "old.xls", Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]));
  await expect(status(page)).toHaveText("Save it as .xlsx first");
  await pick(page, "fake.xlsx", Buffer.from("PK\u0003\u0004 not a zip"));
  await expect(status(page)).toHaveText("Can't read this file");
  await pick(page, "export.xml", Buffer.from('<?xml version="1.0"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="a"><Table><Row><Cell><Data ss:Type="String">Company Name</Data></Cell><Cell><Data ss:Type="String">City</Data></Cell><Cell><Data ss:Type="String">Zip</Data></Cell></Row><Row><Cell><Data ss:Type="String">Acme &amp; Co</Data></Cell><Cell ss:Index="3"><Data ss:Type="Number">12345</Data></Cell></Row></Table></Worksheet></Workbook>'));
  await expect(dlg(page).getByLabel("CSV text")).toHaveValue("Company Name,City,Zip\nAcme & Co,,12345\n");
  await pick(page, "other.xml", Buffer.from("<?xml version='1.0'?><a/>"));
  await expect(status(page)).toHaveText("Can't read this file");
  await pick(page, "ok.csv", Buffer.from("company\nAcme"));
  await expect(status(page)).toContainText("1 found, 1 new");
  expect(g.errors).toEqual([]);
  expect(g.outside).toEqual([]);
});
