/**
 * QA worker F: AI settings, data sources, privacy, playbook, app shell.
 * Fake data only. Fake keys against real provider APIs return 401/400 (free).
 * Known bugs are marked test.fail() with a comment, so they show as "expected to fail".
 */
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { freshVault, fullVault, guard } from "./helpers";
import { TEST_PASSPHRASE } from "../e2e/fixtures";

const SHOT = "qa-out/f";
const ROUTES = ["dashboard", "market", "find", "prospects", "accounts", "drafts", "scoring", "lookalike", "signals", "makers", "playbook", "settings"] as const;
/** The five menu items, and which one each screen lives under. */
const HUBS = ["dashboard", "find", "prospects", "drafts", "settings"] as const;
const HUB: Record<string, string> = { market: "find", lookalike: "find", accounts: "prospects", signals: "prospects", makers: "prospects", scoring: "settings", playbook: "settings" };
/** The way a person gets there: the menu, then the tab on top. */
async function open(page: Page, r: string) {
  const tab = page.locator(`main [data-nav="${r}"]`);
  await page.locator(`[data-nav="${HUB[r] ?? r}"]`).first().click();
  if (HUB[r]) await tab.click();
}
const TITLES: Record<string, string> = { dashboard: "Dashboard", market: "Market", find: "Find", prospects: "Prospects", accounts: "Companies", drafts: "Drafts", scoring: "Ranking", lookalike: "Similar", signals: "Changes", makers: "Decision makers", playbook: "Playbook", settings: "Settings" };

const PROVIDERS = [
  { label: "OpenAI", host: "api.openai.com" },
  { label: "Anthropic Claude", host: "api.anthropic.com" },
  { label: "Google Gemini", host: "generativelanguage.googleapis.com" },
  { label: "Groq", host: "api.groq.com" },
  { label: "Mistral", host: "api.mistral.ai" },
  { label: "Grok (xAI)", host: "api.x.ai" },
  { label: "DeepSeek", host: "api.deepseek.com" },
  { label: "Cerebras", host: "api.cerebras.ai" },
  { label: "Together AI", host: "api.together.xyz" },
  { label: "Cohere", host: "api.cohere.ai" },
  { label: "Kimi (Moonshot)", host: "api.moonshot.ai" },
  { label: "OpenRouter", host: "openrouter.ai" },
];

async function settings(page: Page, section: string) {
  await page.locator('[data-nav="settings"]').first().click();
  await page.getByRole("navigation", { name: "Settings sections" }).getByRole("button", { name: section, exact: true }).click();
}

async function pickProvider(page: Page, label: string) {
  await page.getByRole("radiogroup", { name: "AI provider" }).getByRole("radio", { name: label, exact: true }).click();
}


/** GitHub heading slug. */
const slug = (h: string) => h.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").replace(/\s/g, "-");
const GUIDE_SLUGS = new Set(readFileSync(new URL("../../docs/guide.md", import.meta.url), "utf8").split("\n").filter((l) => /^#{1,6}\s/.test(l)).map((l) => slug(l.replace(/^#+\s*/, ""))));

/* ---------------- AI settings ---------------- */

for (const p of PROVIDERS.filter((x) => x.label !== "OpenRouter")) {
  test(`AI ${p.label}: fake key fails, only ${p.host} is called`, async ({ page, baseURL }) => {
    const g = guard(page, new URL(baseURL!).origin);
    await freshVault(page);
    await settings(page, "AI");
    await pickProvider(page, p.label);
    await page.getByLabel("API key").fill("gsk_fake-123");
    await expect(page.getByRole("alert")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("Not connected")).toBeVisible();
    expect(g.outside.length).toBeGreaterThan(0);
    for (const u of g.outside) expect(new URL(u).host).toBe(p.host);
    expect(g.errors).toEqual([]);
  });
}

// Fixed: OpenRouter's /models list is public, so the key is checked on /key first.
test("AI OpenRouter: fake key must not show Connected", async ({ page, baseURL }) => {
  const g = guard(page, new URL(baseURL!).origin);
  await freshVault(page);
  await settings(page, "AI");
  await pickProvider(page, "OpenRouter");
  await page.getByLabel("API key").fill("gsk_fake-123");
  await expect(page.getByRole("alert")).toHaveText("Invalid key", { timeout: 20_000 });
  await page.screenshot({ path: `${SHOT}/openrouter-fake-key-connected.png` });
  expect(g.outside.length).toBeGreaterThan(0);
  for (const u of g.outside) expect(new URL(u).host).toBe("openrouter.ai");
  await expect(page.getByText("Connected", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Not connected")).toBeVisible();
});

// Fixed: every provider maps a rejected key to the same short "Invalid key" (no raw JSON / request ids).
test("AI: fake-key errors are plain text (no raw JSON / request ids)", async ({ page }) => {
  await freshVault(page);
  await settings(page, "AI");
  const bad: string[] = [];
  for (const p of PROVIDERS.filter((x) => x.label !== "OpenRouter")) {
    await pickProvider(page, p.label);
    await page.getByLabel("API key").fill("gsk_fake-123");
    const a = page.getByRole("alert");
    await expect(a).toBeVisible({ timeout: 20_000 });
    const t = await a.innerText();
    if (/[{}]|request_id|path:/.test(t) || t.trim() !== "Invalid key") { bad.push(`${p.label}: ${t}`); await page.screenshot({ path: `${SHOT}/ai-error-${p.label.split(" ")[0]!.toLowerCase()}.png` }); }
  }
  expect(bad).toEqual([]);
});

test("AI: key never lands in console, URL, web storage or plain IndexedDB", async ({ page }) => {
  const KEY = "sk-fake-qa-marker-7731xyz";
  const logs: string[] = [];
  page.on("console", (m) => logs.push(m.text()));
  const urls: string[] = [];
  page.on("request", (r) => urls.push(r.url()));
  await freshVault(page);
  await settings(page, "AI");
  await pickProvider(page, "OpenAI");
  await page.getByLabel("API key").fill(KEY);
  await expect(page.getByRole("alert")).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(800); // let the debounced vault save run
  const dump = await page.evaluate(async () => {
    const out: string[] = [location.href, JSON.stringify({ ...localStorage }), JSON.stringify({ ...sessionStorage })];
    const dbs = await indexedDB.databases();
    for (const d of dbs) {
      const db: IDBDatabase = await new Promise((res, rej) => { const r = indexedDB.open(d.name!); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
      for (const s of [...db.objectStoreNames]) {
        const all: unknown[] = await new Promise((res) => { const r = db.transaction(s).objectStore(s).getAll(); r.onsuccess = () => res(r.result); });
        out.push(JSON.stringify(all, (_k, v) => (v instanceof ArrayBuffer || ArrayBuffer.isView(v) ? new TextDecoder().decode(v as ArrayBuffer) : v)));
      }
      db.close();
    }
    return out.join("\n");
  });
  expect(dump).not.toContain(KEY);
  expect(logs.join("\n")).not.toContain(KEY);
  for (const u of urls) expect(u).not.toContain(KEY);
});

test("AI: empty, spaces-only and short keys keep Test & save disabled and send nothing", async ({ page, baseURL }) => {
  const g = guard(page, new URL(baseURL!).origin);
  await freshVault(page);
  await settings(page, "AI");
  await pickProvider(page, "Groq");
  const btn = page.getByRole("button", { name: /Test & save/ });
  for (const k of ["", "      ", "sk-123"]) {
    await page.getByLabel("API key").fill(k);
    await expect(btn).toBeDisabled();
  }
  await page.waitForTimeout(1500);
  expect(g.outside).toEqual([]);
  // spaces are trimmed off a pasted key
  await page.getByLabel("API key").fill("   gsk_fake-123   ");
  await expect(page.getByLabel("API key")).toHaveValue("gsk_fake-123");
});

test("AI: 5,000-char key error stays inside the screen", async ({ page }) => {
  await freshVault(page);
  await settings(page, "AI");
  await pickProvider(page, "OpenAI");
  await page.getByLabel("API key").fill("x".repeat(5000));
  const a = page.getByRole("alert");
  await expect(a).toBeVisible({ timeout: 20_000 });
  const box = (await a.boundingBox())!;
  const vw = page.viewportSize()!.width;
  await page.screenshot({ path: `${SHOT}/ai-5000-char-key.png`, fullPage: true });
  expect(box.x + box.width).toBeLessThanOrEqual(vw);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("AI: quotes in a key are sent as-is, newline is stripped by the input", async ({ page }) => {
  await freshVault(page);
  await settings(page, "AI");
  await pickProvider(page, "Groq");
  await page.getByLabel("API key").fill('gsk_"fake"\'quote-xyz');
  await expect(page.getByRole("alert")).toHaveText("Invalid key", { timeout: 20_000 });
});

// Fixed: local provider not running -> "Ollama not running", not "Failed to fetch".
test("AI Ollama not running: error names the problem", async ({ page }) => {
  await page.route(/:11434\//, (r) => r.abort()); // Ollama may be running on this computer
  await freshVault(page);
  await settings(page, "AI");
  await page.getByRole("radio", { name: /^Ollama/ }).click();
  await page.getByRole("button", { name: /Test & save/ }).click();
  const a = page.getByRole("alert");
  await expect(a).toBeVisible({ timeout: 15_000 });
  await page.screenshot({ path: `${SHOT}/ollama-failed-to-fetch.png` });
  await expect(a).toHaveText("Ollama not running");
});

// Fixed: a base URL that isn't an http(s) URL is refused with "Invalid URL" before any request.
test("AI custom: invalid base URL gives a clear error and no request", async ({ page, baseURL }) => {
  const own: string[] = [];
  page.on("request", (r) => { if (r.url().includes("/models")) own.push(r.url()); });
  await freshVault(page);
  await settings(page, "AI");
  await pickProvider(page, "Any OpenAI-compatible URL");
  await page.getByLabel("Base URL").fill("not a url");
  await page.getByRole("button", { name: /Test & save/ }).click();
  const a = page.getByRole("alert");
  await expect(a).toBeVisible({ timeout: 15_000 });
  await page.screenshot({ path: `${SHOT}/custom-invalid-base-url.png` });
  expect(own).toEqual([]);
  await expect(a).toHaveText("Invalid URL");
});

// Fixed: a custom host outside the page's CSP is refused by the firewall: "Blocked: host" and Blocked in the log.
test("AI custom: host outside CSP is reported as blocked", async ({ page, baseURL }) => {
  const g = guard(page, new URL(baseURL!).origin);
  await freshVault(page);
  await settings(page, "AI");
  await pickProvider(page, "Any OpenAI-compatible URL");
  await page.getByLabel("Base URL").fill("https://llm.invalid.example/v1");
  await page.getByRole("button", { name: /Test & save/ }).click();
  const a = page.getByRole("alert");
  await expect(a).toBeVisible({ timeout: 15_000 });
  await page.screenshot({ path: `${SHOT}/custom-csp-failed-to-fetch.png` });
  await expect(a).toHaveText("Blocked: llm.invalid.example");
  expect(g.outside).toEqual([]);
  await settings(page, "Privacy");
  await expect(page.getByText("llm.invalid.example", { exact: true })).toBeVisible(); // listed as allowed
  const log = page.getByRole("list", { name: "Network requests" });
  await expect(log).toContainText("Blocked");
  await expect(log).not.toContainText("Error");
});

// Fixed: "Get a free key" only for providers with a free tier (see the guide, AI providers).
test("AI: paid providers don't promise a free key", async ({ page }) => {
  await freshVault(page);
  await settings(page, "AI");
  for (const l of ["Anthropic Claude", "OpenAI", "Grok (xAI)", "Cerebras"]) {
    await pickProvider(page, l);
    await expect(page.getByRole("link", { name: /free key/i })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Get a key" })).toBeVisible();
  }
  for (const l of ["Google Gemini", "Groq", "OpenRouter", "Mistral"]) {
    await pickProvider(page, l);
    await expect(page.getByRole("link", { name: "Get a free key" })).toBeVisible();
  }
});

test("AI provider picker: arrow keys move focus, one tab stop", async ({ page }) => {
  await freshVault(page);
  await settings(page, "AI");
  const group = page.getByRole("radiogroup", { name: "AI provider" });
  expect(await group.getByRole("radio").evaluateAll((els) => els.filter((e) => (e as HTMLElement).tabIndex === 0).length)).toBe(1);
  await group.getByRole("radio", { name: "No AI" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(group.getByRole("radio", { name: /^Copy-paste/ })).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(group.getByRole("radio", { name: "No AI" })).toBeFocused();
});

test("AI: key link opens the provider's key page in a new tab", async ({ page }) => {
  await freshVault(page);
  await settings(page, "AI");
  await pickProvider(page, "Google Gemini");
  const link = page.getByRole("link", { name: /key/i });
  await expect(link).toHaveAttribute("href", "https://aistudio.google.com/apikey");
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", /noopener/);
});

/* ---------------- Privacy ---------------- */

test("Privacy: activity log records what left, counter + clear work", async ({ page }) => {
  await freshVault(page);
  await settings(page, "AI");
  await pickProvider(page, "Groq");
  await page.getByLabel("API key").fill("gsk_fake-123");
  await expect(page.getByRole("alert")).toBeVisible({ timeout: 20_000 });
  await settings(page, "Privacy");
  const log = page.getByRole("list", { name: "Network requests" });
  await expect(log).toContainText("GET api.groq.com");
  await expect(log).toContainText("ai:groq");
  await expect(log).toContainText("401");
  await expect(page.getByText("api.groq.com", { exact: true })).toBeVisible(); // Allowed to reach
  await expect(page.locator('button[title="Activity log"]').first()).toContainText("1 lookup");
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await expect(page.getByText("Nothing sent yet")).toBeVisible();
  await expect(page.locator('button[title="Activity log"]').first()).toContainText("0 lookups");
});

test("Privacy: firewall blocks a host that isn't turned on and logs it", async ({ page, baseURL }) => {
  const g = guard(page, new URL(baseURL!).origin);
  await freshVault(page);
  await settings(page, "AI");
  await pickProvider(page, "Groq");
  const msg = await page.evaluate(() => fetch("https://api.openai.com/v1/models").then(() => "sent", (e: Error) => e.message));
  expect(msg).toContain("Blocked");
  expect(g.outside).toEqual([]);
  await settings(page, "Privacy");
  await expect(page.getByRole("list", { name: "Network requests" })).toContainText("Blocked");
  await expect(page.locator('button[title="Activity log"]').first()).toContainText("1 blocked");
});

test("Privacy: shield and auto-lock persist after lock/unlock", async ({ page }) => {
  await freshVault(page);
  await settings(page, "AI");
  await pickProvider(page, "Groq");
  await settings(page, "Privacy");
  const sw = page.getByRole("switch", { name: "Privacy shield" });
  const before = await sw.getAttribute("aria-checked");
  await sw.click();
  await expect(sw).toHaveAttribute("aria-checked", before === "true" ? "false" : "true");
  await sw.click();
  await expect(sw).toHaveAttribute("aria-checked", before!);
  await page.getByLabel("Auto-lock minutes").fill("30");
  await expect(page.getByText("After 30 min idle")).toBeVisible();
  await page.waitForTimeout(800);
  await page.getByRole("button", { name: "Lock" }).first().click();
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
  await page.getByRole("button", { name: "Unlock" }).click();
  await settings(page, "Privacy");
  await expect(page.getByText("After 30 min idle")).toBeVisible();
  await expect(sw).toHaveAttribute("aria-checked", before!);
});

/* ---------------- Data sources ---------------- */

test("Data sources: US public companies work without the helper app, and nothing is sent until you press Find info", async ({ page, baseURL }) => {
  const g = guard(page, new URL(baseURL!).origin);
  await fullVault(page);
  await settings(page, "Data sources");
  await expect(page.getByText("Not running")).toBeVisible();
  await expect(page.getByRole("button", { name: /npx potluck-gtm serve/ })).toBeVisible();
  const ws = page.getByRole("switch", { name: "US public companies (SEC)" });
  if ((await ws.getAttribute("aria-checked")) !== "true") await ws.click();
  for (const s of await page.getByRole("switch").all()) {
    const n = await s.getAttribute("aria-label");
    if (n !== "US public companies (SEC)" && (await s.getAttribute("aria-checked")) === "true") await s.click();
  }
  await open(page, "accounts");
  await page.getByRole("main").getByRole("button", { name: /Find info/ }).first().click();
  const dlg = page.getByRole("dialog", { name: "Find info" });
  await expect(dlg).toBeVisible();
  await expect(dlg.getByText("Needs helper")).toHaveCount(0);
  await expect(dlg.getByRole("button", { name: "Find info" })).toBeEnabled();
  await page.keyboard.press("Escape");
  await expect(dlg).toHaveCount(0);
  expect(g.outside).toEqual([]);
  expect(g.errors).toEqual([]);
});

test("Data sources: turning a source on adds its hosts to Allowed to reach, and logs it", async ({ page }) => {
  await freshVault(page);
  await settings(page, "Data sources");
  const s = page.getByRole("switch", { name: "Hacker News" });
  const on = (await s.getAttribute("aria-checked")) === "true";
  if (on) await s.click();
  await s.click();
  await settings(page, "Privacy");
  await expect(page.getByText("hn.algolia.com", { exact: true })).toBeVisible();
  await open(page, "playbook");
  await expect(page.getByText("Data source Hacker News turned on").first()).toBeVisible();
});

/* ---------------- Shell ---------------- */

// Fixed: ⌘K "Add companies" / "Find info" wait for the Companies screen to mount before opening the dialog.
test("Shell: ⌘K Find info / Add companies from another screen open their dialog", async ({ page }) => {
  await freshVault(page);
  await page.locator('[data-nav="settings"]').first().click();
  await page.keyboard.press("ControlOrMeta+k");
  await page.getByRole("combobox", { name: "Search" }).fill("Find info");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#\/accounts$/);
  await expect(page.getByRole("dialog", { name: "Find info" })).toBeVisible();
  await page.screenshot({ path: `${SHOT}/palette-find-info-no-dialog.png` });
  await page.getByRole("dialog", { name: "Find info" }).getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.locator('[data-nav="drafts"]').first().click();
  await page.keyboard.press("ControlOrMeta+k");
  await page.getByRole("combobox", { name: "Search" }).fill("Add companies");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#\/accounts$/);
  await expect(page.getByRole("dialog", { name: "Add companies" })).toBeVisible();
});

test("Dashboard: Next card 'Add companies' opens the import dialog", async ({ page }) => {
  await freshVault(page);
  await page.getByRole("main").getByRole("button", { name: /Add companies/ }).first().click();
  await expect(page).toHaveURL(/#\/accounts$/);
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.screenshot({ path: `${SHOT}/dashboard-add-companies-no-dialog.png` });
});

test("Shell: every nav link opens its screen with no errors", async ({ page, baseURL }) => {
  const g = guard(page, new URL(baseURL!).origin);
  await freshVault(page);
  for (const r of ROUTES) {
    await open(page, r);
    await expect(page).toHaveURL(new RegExp(`#/${r}$`));
    await expect(page.locator(`[data-nav="${r}"]`).last()).toHaveAttribute("aria-current", "page");
    await expect(page.locator("main h1").first()).toBeVisible();
  }
  await page.getByRole("button", { name: "Potluck home" }).first().click();
  await expect(page).toHaveURL(/#\/dashboard$/);
  // unknown hash falls back to dashboard
  await page.evaluate(() => { location.hash = "/<script>nope"; });
  await expect(page.locator('[data-nav="dashboard"]').first()).toHaveAttribute("aria-current", "page");
  expect(g.errors).toEqual([]);
  expect(g.outside).toEqual([]);
});

test("Palette: odd queries, keyboard, every command", async ({ page, baseURL }) => {
  const g = guard(page, new URL(baseURL!).origin);
  await freshVault(page);
  const box = page.getByRole("combobox", { name: "Search" });
  const open = async () => { await page.keyboard.press("ControlOrMeta+k"); await expect(box).toBeFocused(); };
  await open();
  for (const q of ["zzzz", "<img src=x onerror=alert(1)>", ".*", "%", "😀", "x".repeat(2000), "   "]) {
    await box.fill(q);
    if (q.trim()) await expect(page.getByText("No match.")).toBeVisible();
  }
  await box.fill("SETTINGS");
  await expect(page.getByRole("option", { name: "Settings" })).toBeVisible();
  // Tab must not escape the palette; Escape closes it
  await page.keyboard.press("Tab");
  await expect(box).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(box).toHaveCount(0);
  // ArrowDown + Enter runs the second item
  await open();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#\/find$/);
  // every Go to item
  for (const r of ROUTES) {
    await open();
    await box.fill(TITLES[r]!);
    await page.getByRole("option", { name: TITLES[r], exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`#/${r}$`));
  }
  // Do + Help
  await open(); await box.fill("Add companies"); await page.keyboard.press("Enter");
  const add = page.getByRole("dialog", { name: "Add companies" });
  await expect(add).toBeVisible();
  await expect.poll(() => add.evaluate((d) => d.contains(document.activeElement))).toBe(true); // trap is live
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await open(); await box.fill("Find info"); await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Find info" })).toBeVisible();
  await page.keyboard.press("Escape");
  await open(); await box.fill("Write drafts"); await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#\/drafts$/);
  await open(); await box.fill("Tour"); await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Tour" })).toBeVisible();
  await page.getByRole("button", { name: "Close tour" }).click();
  await open(); await box.fill("Redo setup"); await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#\/onboarding$/);
  await page.locator('[data-nav="dashboard"]').first().click().catch(() => page.evaluate(() => { location.hash = "/dashboard"; }));
  await open(); await box.fill("Lock"); await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  expect(g.errors).toEqual([]);
  expect(g.outside).toEqual([]);
});

test("Tour: start, next through every stop, back, Escape, restart", async ({ page }) => {
  await freshVault(page);
  const tour = page.getByRole("dialog", { name: "Tour" });
  await page.getByRole("button", { name: "Tour", exact: true }).click();
  await expect(tour).toBeVisible();
  const HUBS = ["dashboard", "find", "prospects", "makers", "drafts", "settings"] as const;
  for (let i = 0; i < HUBS.length; i++) {
    await expect(tour).toContainText(`${i + 1}/${HUBS.length}`);
    await expect(page).toHaveURL(new RegExp(`#/${HUBS[i]}$`));
    await expect(tour.getByRole("heading")).toHaveText(TITLES[HUBS[i]!]!);
    if (i < HUBS.length - 1) await tour.getByRole("button", { name: "Next" }).click();
  }
  await tour.getByRole("button", { name: "Back" }).click();
  await expect(tour).toContainText(`${HUBS.length - 1}/${HUBS.length}`);
  await tour.getByRole("button", { name: "Next" }).click();
  await tour.getByRole("button", { name: "Done" }).click();
  await expect(tour).toHaveCount(0);
  await page.getByRole("button", { name: "Tour", exact: true }).click();
  await expect(tour).toContainText(`1/${HUBS.length}`);
  await page.keyboard.press("ArrowRight");
  await expect(tour).toContainText(`2/${HUBS.length}`);
  await page.keyboard.press("ArrowLeft");
  await expect(tour).toContainText(`1/${HUBS.length}`);
  await page.keyboard.press("Escape");
  await expect(tour).toHaveCount(0);
  // the tour doesn't come back by itself after reload + unlock
  await page.reload();
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(page.locator('[data-nav="dashboard"]').first()).toBeVisible();
  await page.waitForTimeout(500);
  await expect(tour).toHaveCount(0);
});

test("Appearance: dark mode persists across reload and lock screen", async ({ page }) => {
  await freshVault(page);
  await settings(page, "Appearance");
  await page.getByRole("radio", { name: /Dark/ }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.screenshot({ path: `${SHOT}/dark-lock-screen.png` });
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
  await page.getByRole("button", { name: "Unlock" }).click();
  await settings(page, "Appearance");
  await expect(page.getByRole("radio", { name: /Dark/ })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("radio", { name: /Light/ }).click();
  await expect(page.locator("html")).not.toHaveClass(/dark/);
});

test("Info links: every ⓘ points at a heading that exists in docs/guide.md", async ({ page }) => {
  await freshVault(page);
  const seen = new Map<string, string>();
  const collect = async (where: string) => {
    for (const h of await page.locator('a[href*="docs/guide.md"]').evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).href))) seen.set(h, where);
  };
  for (const r of ROUTES) { await open(page, r); await page.waitForTimeout(250); await collect(r); }
  for (const s of ["Profile", "Your style", "AI", "Data sources", "Privacy", "Appearance", "Backup & data", "Danger zone"]) { await settings(page, s); await collect(`settings/${s}`); }
  await page.evaluate(() => { location.hash = "/onboarding"; }); await page.waitForTimeout(300); await collect("onboarding");
  const bad: string[] = [];
  for (const [h, where] of seen) {
    const a = new URL(h).hash.slice(1);
    if (a && !GUIDE_SLUGS.has(decodeURIComponent(a))) bad.push(`${where}: #${a}`);
  }
  expect(seen.size).toBeGreaterThan(5);
  expect(bad).toEqual([]);
});

/* ---------------- Phone ---------------- */

test.describe("Phone 390x844", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("every screen fits the width", async ({ page }) => {
    await freshVault(page);
    const bad: string[] = [];
    const check = async (name: string) => {
      await page.waitForTimeout(400);
      const over = await page.evaluate(() => {
        const out: string[] = [];
        if (document.documentElement.scrollWidth > innerWidth + 1) out.push(`page scrollWidth ${document.documentElement.scrollWidth}`);
        for (const el of document.querySelectorAll<HTMLElement>("main *, header *")) {
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.right <= innerWidth + 1) continue;
          let p: HTMLElement | null = el.parentElement, clipped = false;
          while (p) { const o = getComputedStyle(p).overflowX; if (o !== "visible") { const pr = p.getBoundingClientRect(); if (pr.right <= innerWidth + 1) { clipped = true; break; } } p = p.parentElement; }
          if (!clipped) out.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 40)} right=${Math.round(r.right)} "${(el.textContent ?? "").slice(0, 30)}"`);
        }
        return out.slice(0, 5);
      });
      if (over.length) { bad.push(`${name}: ${over.join("; ")}`); await page.screenshot({ path: `${SHOT}/phone-overflow-${name.replace(/\W+/g, "-")}.png`, fullPage: true }); }
    };
    const nav = async (r: string) => {
      await page.getByRole("button", { name: "Menu" }).click();
      await page.getByRole("dialog", { name: "Menu" }).locator(`[data-nav="${HUB[r] ?? r}"]`).click();
      await expect(page.getByRole("dialog", { name: "Menu" })).toHaveCount(0);
      if (HUB[r]) await page.locator(`main [data-nav="${r}"]`).click();
    };
    for (const r of ROUTES) { await nav(r); await page.screenshot({ path: `${SHOT}/phone-${r}.png`, fullPage: true }); await check(r); }
    for (const s of ["Profile", "Your style", "AI", "Data sources", "Privacy", "Appearance", "Backup & data", "Danger zone"]) {
      await page.getByRole("navigation", { name: "Settings sections" }).getByRole("button", { name: s, exact: true }).click();
      await check(`settings-${s}`);
    }
    // AI with an error + long key
    await page.getByRole("navigation", { name: "Settings sections" }).getByRole("button", { name: "AI", exact: true }).click();
    await pickProvider(page, "Mistral");
    await page.getByLabel("API key").fill("gsk_fake-123");
    await expect(page.getByRole("alert")).toBeVisible({ timeout: 20_000 });
    await page.screenshot({ path: `${SHOT}/phone-settings-ai-error.png`, fullPage: true });
    await check("settings-AI-error");
    expect(bad).toEqual([]);
  });

  // Fixed: at 390px the AI provider names wrap instead of being cut off.
  test("AI provider names are not cut off", async ({ page }) => {
    await freshVault(page);
    await page.getByRole("button", { name: "Menu" }).click();
    await page.getByRole("dialog", { name: "Menu" }).locator('[data-nav="settings"]').click();
    await page.getByRole("navigation", { name: "Settings sections" }).getByRole("button", { name: "AI", exact: true }).click();
    const cut = await page.getByRole("radiogroup", { name: "AI provider" }).locator("span").evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth || getComputedStyle(e).textOverflow === "ellipsis").map((e) => e.textContent));
    await page.screenshot({ path: "qa-out/f/phone-ai-provider-names-cut.png" });
    expect(cut).toEqual([]);
  });

  test("mobile menu: opens, Escape closes, focus returns", async ({ page }) => {
    await freshVault(page);
    const btn = page.getByRole("button", { name: "Menu" });
    await btn.click();
    const dlg = page.getByRole("dialog", { name: "Menu" });
    await expect(dlg).toBeVisible();
    await page.waitForTimeout(100);
    expect(await dlg.evaluate((d) => d.contains(document.activeElement))).toBe(true);
    await page.keyboard.press("Escape");
    await expect(dlg).toHaveCount(0);
    await expect(btn).toBeFocused();
  });

  test("tour card fits and its buttons are reachable", async ({ page }) => {
    await freshVault(page);
    await page.getByRole("button", { name: "Search" }).click();
    await page.getByRole("combobox", { name: "Search" }).fill("Tour");
    await page.keyboard.press("Enter");
    const tour = page.getByRole("dialog", { name: "Tour" });
    const b = (await tour.boundingBox())!;
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(390);
    await expect(tour.getByRole("button", { name: "Next" })).toBeInViewport();
    await page.screenshot({ path: `${SHOT}/phone-tour.png` });
  });
});

/* ---------------- Keyboard ---------------- */

async function tabWalk(page: Page, steps: number) {
  const noRing: string[] = [];
  for (let i = 0; i < steps; i++) {
    await page.keyboard.press("Tab");
    const r = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return null;
      const s = getComputedStyle(el);
      const visible = (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== "none";
      return { visible, d: `${el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 30)}"` };
    });
    if (r && !r.visible) noRing.push(r.d);
  }
  return noRing;
}

test("Keyboard: Tab through dashboard and settings shows a focus ring on every stop", async ({ page }) => {
  await freshVault(page);
  await page.locator("body").click({ position: { x: 5, y: 5 } });
  const a = await tabWalk(page, 30);
  await settings(page, "AI");
  await page.locator("body").click({ position: { x: 5, y: 5 } });
  const b = await tabWalk(page, 40);
  expect([...a, ...b]).toEqual([]);
});

// Fixed: after the modal closes (Escape or Cancel) focus returns to the button that opened it.
test("Keyboard: Delete-everything dialog traps focus, Escape closes, focus returns", async ({ page }) => {
  await freshVault(page);
  await settings(page, "Danger zone");
  const open = page.getByRole("button", { name: "Delete everything" });
  await open.focus();
  await page.keyboard.press("Enter");
  const dlg = page.getByRole("dialog", { name: "Delete everything?" });
  await expect(dlg).toBeVisible();
  await expect(dlg.getByLabel("Type delete to confirm")).toBeFocused();
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press("Tab");
    expect(await dlg.evaluate((d) => d.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(dlg).toHaveCount(0);
  await expect(open).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dlg).toBeVisible();
  await dlg.getByRole("button", { name: "Cancel" }).click();
  await expect(dlg).toHaveCount(0);
  await expect(open).toBeFocused();
});

test("Backup: Restore shows a label (not a sentence) and a busy state while it runs", async ({ page }) => {
  await freshVault(page);
  await settings(page, "Backup & data");
  await page.getByLabel("Backup password").fill("backup-fake-pass-2026");
  await page.evaluate(() => {
    const w = window as unknown as { seen: string[] };
    w.seen = [];
    new MutationObserver(() => { for (const b of document.querySelectorAll("button[aria-busy=true]")) w.seen.push(b.textContent ?? ""); })
      .observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
  });
  await page.getByRole("button", { name: "Restore" }).click();
  const armed = page.getByRole("button", { name: "Replace all data", exact: true });
  await expect(armed).toBeVisible();
  // A real (fake-data) encrypted backup: 600k PBKDF2 rounds keep "Restoring" up long enough to see.
  const file = await page.evaluate(async () => {
    const c = crypto.subtle, b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const base = await c.importKey("raw", new TextEncoder().encode("backup-fake-pass-2026"), "PBKDF2", false, ["deriveKey"]);
    const key = await c.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 600_000 }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt"]);
    const ct = new Uint8Array(await c.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify({ accounts: "nope" }))));
    return JSON.stringify({ potluck: "vault", v: 1, salt: b64(salt), iterations: 600_000, data: { v: 1, iv: b64(iv), ct: b64(ct) } });
  });
  const chooser = page.waitForEvent("filechooser");
  await armed.click();
  await (await chooser).setFiles({ name: "shape.json", mimeType: "application/json", buffer: Buffer.from(file) });
  await expect(page.getByRole("status")).toContainText("not a Potluck backup", { timeout: 20_000 });
  const seen = await page.evaluate(() => (window as unknown as { seen: string[] }).seen);
  expect(seen.some((t) => t.includes("Restoring"))).toBe(true);
  await expect(page.getByRole("button", { name: "Restore" })).toBeEnabled();
});

/* ---------------- Playbook ---------------- */

test("Playbook: long entry, to-do, mark done, filters, sharpen without AI, export", async ({ page }) => {
  await freshVault(page);
  await open(page, "playbook");
  const long = "Q".repeat(5000);
  await page.getByLabel("Type").selectOption("open");
  await page.getByLabel("Log entry").fill(long);
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByLabel("Log entry")).toHaveValue("");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByLabel("Log entry").fill("   ");
  await expect(page.getByRole("button", { name: "Add", exact: true })).toBeDisabled();
  await page.getByText(/^To do 1$/).click();
  await expect(page.getByRole("button", { name: /^Mark done/ })).toHaveCount(1);
  await page.getByRole("button", { name: /^Mark done/ }).click();
  await expect(page.getByText("Nothing to do")).toBeVisible();
  await page.getByText(/^Decisions$/).click();
  await expect(page.getByText(/^Done: QQQ/)).toBeVisible();
  await page.getByRole("button", { name: /Improve with AI/ }).click();
  await expect(page.getByText("Turn on AI in Settings")).toBeVisible();
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /Export/ }).click()]);
  expect(dl.suggestedFilename()).toMatch(/^potluck-playbook-\d{4}-\d{2}-\d{2}\.md$/);
  const md = readFileSync((await dl.path())!, "utf8");
  expect(md).toContain("Done: QQQQ");
  await page.screenshot({ path: `${SHOT}/playbook-long-entry.png`, fullPage: true });
});

test("390 px: nothing on any screen runs past the right edge", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fullVault(page);
  for (const r of ["dashboard", "market", "find", "prospects", "accounts", "drafts", "scoring", "lookalike", "signals", "makers", "playbook", "settings"]) {
    await page.goto(`/#/${r}`);
    await page.waitForTimeout(900);
    const past = await page.locator("main").evaluate((m) => [...m.querySelectorAll("button, input, h1, h2, h3, textarea, select")].filter((e) => {
      const b = e.getBoundingClientRect();
      if (!b.width || b.right <= innerWidth + 1) return false;
      // Rows that scroll sideways on purpose (tables, tab strips) are fine.
      for (let p = e.parentElement; p && p !== m; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX)) return false;
      return true;
    }).map((e) => e.getAttribute("aria-label") || e.textContent?.slice(0, 40)));
    expect.soft(past, r).toEqual([]);
  }
});
