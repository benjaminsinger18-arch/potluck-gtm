import { fileURLToPath } from "node:url";
import { expect, test, type Page, type BrowserContext } from "@playwright/test";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { webcrypto } from "node:crypto";
import { freshVault, fullVault, guard, FIX } from "./helpers";
import { TEST_PASSPHRASE } from "../e2e/fixtures";

/** QA worker A: password gate and data safety. Fake data only. */

const OUT = fileURLToPath(new URL("../../qa-out/a/", import.meta.url));
mkdirSync(OUT, { recursive: true });
const shot = (page: Page, name: string) => page.screenshot({ path: `${OUT}${name}.png`, fullPage: true });
const BACKUP_PASS = "backup-fake-pass-2026";

/** Decrypt the stored workspace in the page, using the same format as vault.ts. */
async function readWs(page: Page, pass: string): Promise<any> {
  return page.evaluate(async (pass) => {
    const db: IDBDatabase = await new Promise((res, rej) => { const r = indexedDB.open("potluck-gtm"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const get = (id: string) => new Promise<any>((res, rej) => { const r = db.transaction("rows").objectStore("rows").get(id); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const meta = await get("meta"); const row = await get("workspace"); db.close();
    if (!meta || !row) return null;
    const un = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
    const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveKey"]);
    const key = await crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: un(meta.salt), iterations: meta.iterations }, base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: un(row.data.iv) }, key, un(row.data.ct));
    return JSON.parse(new TextDecoder().decode(pt));
  }, pass);
}

/** Build a real, correctly encrypted backup file (same format as core/crypto.ts exportVault). */
async function makeBackup(pass: string, data: unknown, iterations = 600_000) {
  const c = webcrypto.subtle; const b64 = (u: Uint8Array) => Buffer.from(u).toString("base64");
  const salt = webcrypto.getRandomValues(new Uint8Array(16)); const iv = webcrypto.getRandomValues(new Uint8Array(12));
  const base = await c.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveKey"]);
  const key = await c.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: Math.min(iterations, 600_000) }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt"]);
  const ct = new Uint8Array(await c.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify(data))));
  return { potluck: "vault", v: 1, salt: b64(salt), iterations, data: { v: 1, iv: b64(iv), ct: b64(ct) } };
}

async function setupGate(page: Page, p1: string, p2 = p1) {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Set a password" })).toBeVisible();
  await page.getByLabel("Password", { exact: true }).fill(p1);
  await page.getByLabel("Repeat password").fill(p2);
  await page.getByRole("button", { name: "Create" }).click();
}

async function unlock(page: Page, pass: string) {
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await page.getByLabel("Password", { exact: true }).fill(pass);
  await page.getByRole("button", { name: "Unlock" }).click();
}

async function appOpen(page: Page) {
  await expect(page.getByRole("button", { name: "Lock" }).first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("heading", { name: /Welcome back|Set a password/ })).toHaveCount(0);
}

async function openSettings(page: Page, section: string) {
  await page.evaluate(() => { location.hash = "/settings"; });
  await page.getByRole("navigation", { name: "Settings sections" }).getByRole("button", { name: section }).click();
}

async function restoreFile(page: Page, pass: string, file: { name: string; mimeType: string; buffer: Buffer } | string) {
  await openSettings(page, "Backup & data");
  await page.getByLabel("Backup password").fill(pass);
  await page.getByRole("button", { name: "Restore" }).click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: /Replaces? all data/ }).click();
  await (await chooser).setFiles(file as any);
}

const toastText = (page: Page) => page.getByRole("status");

/* ---------------- Gate: set a password ---------------- */

test.describe("gate: new password", () => {
  test("empty, short and mismatched passwords are blocked with clear errors", async ({ page, baseURL }) => {
    const g = guard(page, new URL(baseURL!).origin);
    await page.goto("/");
    const create = page.getByRole("button", { name: "Create" });
    await expect(create).toBeDisabled();
    await page.getByLabel("Password", { exact: true }).fill("short7!");
    await expect(create).toBeDisabled(); // repeat empty
    await page.getByLabel("Repeat password").fill("short7!");
    await create.click();
    await expect(page.getByRole("alert")).toHaveText("8+ characters");
    await page.getByLabel("Password", { exact: true }).fill("fake-pass-one-2026");
    await page.getByLabel("Repeat password").fill("fake-pass-two-2026");
    await page.getByLabel("Repeat password").press("Enter"); // Enter submits
    await expect(page.getByRole("alert")).toHaveText("Passwords don't match");
    await expect(page.getByRole("heading", { name: "Set a password" })).toBeVisible();
    // nothing was written to disk
    expect(await page.evaluate(async () => (await indexedDB.databases()).length)).toBeLessThanOrEqual(1);
    await page.reload();
    await expect(page.getByRole("heading", { name: "Set a password" })).toBeVisible();
    expect(g.errors).toEqual([]); expect(g.outside).toEqual([]);
  });

  // Fixed (A7): whitespace-only passwords are rejected.
  test("whitespace-only password is rejected", async ({ page }) => {
    await setupGate(page, "        ");
    await expect(page.getByRole("alert")).toBeVisible({ timeout: 5_000 });
    await expect(page.getByRole("heading", { name: "Set a password" })).toBeVisible();
  });

  // Fixed (A8): length counts code points, so 4 emoji are 4 characters.
  test("4 emoji are not accepted as 8+ characters", async ({ page }) => {
    await setupGate(page, "🍉🍉🍉🍉");
    await expect(page.getByRole("alert")).toHaveText("8+ characters");
    await shot(page, "emoji-4-accepted");
    await expect(page.getByRole("heading", { name: "Set a password" })).toBeVisible();
    await expect(page.getByRole("alert")).toHaveText("8+ characters");
  });

  test("1,000-char unicode password creates, locks and unlocks", async ({ page, baseURL }) => {
    const g = guard(page, new URL(baseURL!).origin);
    const long = ("ÄöÜ-🍉-ж-漢字-" + "x".repeat(50)).repeat(20).slice(0, 1000);
    await freshVault(page, long);
    await page.getByRole("button", { name: "Lock" }).first().click();
    await unlock(page, long.slice(0, 999));
    await expect(page.getByRole("alert")).toHaveText("Wrong password");
    await unlock(page, long);
    await appOpen(page);
    // gate card should not overflow with a long value
    expect(g.errors).toEqual([]); expect(g.outside).toEqual([]);
  });

  // Fixed (A6): passwords are NFC-normalized before PBKDF2, so NFC and NFD forms of the same password both unlock.
  test("same visible password in NFC and NFD forms unlocks", async ({ page }) => {
    const nfc = "Crème-brûlée-fake-2026".normalize("NFC");
    const nfd = nfc.normalize("NFD");
    expect(nfc).not.toEqual(nfd);
    await freshVault(page, nfc);
    await page.getByRole("button", { name: "Lock" }).first().click();
    await unlock(page, nfd);
    await appOpen(page);
  });

  test("show/hide toggle and strength meter", async ({ page }) => {
    await page.goto("/");
    const pw = page.getByLabel("Password", { exact: true });
    await pw.fill("abcdefgh");
    await expect(page.getByRole("img", { name: "Strength 0 of 4" })).toBeVisible();
    await pw.fill("Abcdefgh-1234567!");
    await expect(page.getByRole("img", { name: "Strength 4 of 4" })).toBeVisible();
    await page.getByRole("button", { name: "Show password" }).click();
    await expect(pw).toHaveAttribute("type", "text");
    await expect(page.getByLabel("Repeat password")).toHaveAttribute("type", "text");
    await page.getByRole("button", { name: "Hide password" }).click();
    await expect(pw).toHaveAttribute("type", "password");
  });
});

/* ---------------- Gate: unlock ---------------- */

test.describe("gate: unlock", () => {
  test("10 wrong passwords: clear error each time, text kept and selected, right one still works", async ({ page, baseURL }) => {
    const g = guard(page, new URL(baseURL!).origin);
    await freshVault(page);
    await page.getByRole("button", { name: "Lock" }).first().click();
    for (let i = 0; i < 10; i++) {
      await unlock(page, `wrong-fake-${i}-xxxx`);
      await expect(page.getByRole("alert")).toHaveText("Wrong password");
      await expect(page.getByLabel("Password", { exact: true })).toHaveValue(`wrong-fake-${i}-xxxx`);
      await expect(page.getByLabel("Password", { exact: true })).toBeFocused();
      expect(await page.getByLabel("Password", { exact: true }).evaluate((el: HTMLInputElement) => el.selectionEnd! - el.selectionStart!)).toBe(`wrong-fake-${i}-xxxx`.length);
    }
    const focused = await page.getByLabel("Password", { exact: true }).evaluate((el) => el === document.activeElement);
    test.info().annotations.push({ type: "focus-after-wrong", description: String(focused) });
    await unlock(page, TEST_PASSPHRASE);
    await appOpen(page);
    expect(g.errors).toEqual([]); expect(g.outside).toEqual([]);
  });

  test("reload after setup asks for the password and keeps data", async ({ page }) => {
    await freshVault(page);
    await openSettings(page, "Profile");
    await page.getByLabel("Company", { exact: true }).fill("Zebracorn Fake Ltd");
    await page.waitForTimeout(800); // debounced save is 400ms
    await page.reload();
    await unlock(page, TEST_PASSPHRASE);
    await appOpen(page);
    await openSettings(page, "Profile");
    await expect(page.getByLabel("Company", { exact: true })).toHaveValue("Zebracorn Fake Ltd");
  });

  // Fixed (A5): pending saves flush on pagehide / beforeunload / visibilitychange.
  test("edit then immediate reload keeps the edit", async ({ page }) => {
    await freshVault(page);
    await openSettings(page, "Profile");
    await page.waitForTimeout(800);
    await page.getByLabel("Company", { exact: true }).fill("Quickquit Fake Co");
    await page.reload();
    await unlock(page, TEST_PASSPHRASE);
    await appOpen(page);
    await openSettings(page, "Profile");
    await expect(page.getByLabel("Company", { exact: true })).toHaveValue("Quickquit Fake Co");
  });

  test("reload mid-onboarding returns to setup after unlock", async ({ page }) => {
    await setupGate(page, TEST_PASSPHRASE);
    await expect(page.getByRole("button", { name: /^Next/ })).toBeVisible();
    await page.reload();
    await unlock(page, TEST_PASSPHRASE);
    await expect(page.getByRole("button", { name: /^Next/ })).toBeVisible({ timeout: 20_000 });
  });

  test("Forgot it? -> Start over wipes and a new vault can be created without reload", async ({ page, baseURL }) => {
    const g = guard(page, new URL(baseURL!).origin);
    await freshVault(page);
    await openSettings(page, "Profile");
    await page.getByLabel("Company", { exact: true }).fill("Oldvault Fake Inc");
    await page.waitForTimeout(800);
    await page.evaluate(() => { location.hash = "/dashboard"; });
    await page.getByRole("button", { name: "Lock" }).first().click();
    await page.getByRole("button", { name: "Forgot it?" }).click();
    await expect(page.getByRole("dialog", { name: "Start over?" })).toBeVisible();
    await shot(page, "forgot-start-over-modal");
    // Escape closes
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.getByRole("button", { name: "Forgot it?" }).click();
    await page.getByRole("dialog").getByLabel("Type delete to confirm").fill("delete");
    await page.getByRole("dialog").getByRole("button", { name: "Delete everything" }).click();
    await expect(page.getByRole("heading", { name: "Set a password" })).toBeVisible();
    await freshVaultNoGoto(page, "new-fake-pass-2026");
    await openSettings(page, "Profile");
    await expect(page.getByLabel("Company", { exact: true })).toHaveValue("");
    await page.waitForTimeout(800);
    await page.reload();
    await unlock(page, "new-fake-pass-2026");
    await appOpen(page);
    expect(g.errors).toEqual([]); expect(g.outside).toEqual([]);
  });

  // Fixed (A9): Gate "Start over" resets the route hash, so the new vault starts setup.
  test("Start over from the gate after locking on Settings leads into setup for the new vault", async ({ page }) => {
    await freshVault(page);
    await openSettings(page, "Profile");
    await page.getByRole("button", { name: "Lock" }).first().click();
    await page.getByRole("button", { name: "Forgot it?" }).click();
    await page.getByRole("dialog").getByLabel("Type delete to confirm").fill("delete");
    await page.getByRole("dialog").getByRole("button", { name: "Delete everything" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0); // wipe clears the form when it finishes
    await page.getByLabel("Password", { exact: true }).fill("restart-fake-2026");
    await page.getByLabel("Repeat password").fill("restart-fake-2026");
    await page.getByRole("button", { name: "Create" }).click();
    await expect(page.getByRole("button", { name: /^Next/ })).toBeVisible({ timeout: 5_000 });
    expect(await page.evaluate(() => location.hash)).not.toContain("settings");
  });

  test("locked screen: Delete everything stays off until 'delete' is typed", async ({ page }) => {
    await freshVault(page);
    await page.getByRole("button", { name: "Lock" }).first().click();
    await page.getByRole("button", { name: "Forgot it?" }).click();
    const del = page.getByRole("dialog").getByRole("button", { name: "Delete everything" });
    await expect(del).toBeDisabled();
    await page.getByRole("dialog").getByLabel("Type delete to confirm").fill("delet");
    await expect(del).toBeDisabled();
    await page.getByRole("dialog").getByLabel("Type delete to confirm").fill("delete");
    await expect(del).toBeEnabled();
  });

  // "Forgot it?" lets someone without the password wipe (typed "delete" confirm), but never reveals data.
  test("locked screen: wipe without the password only deletes, never reveals", async ({ page }) => {
    await freshVault(page);
    await page.getByRole("button", { name: "Lock" }).first().click();
    await page.getByRole("button", { name: "Forgot it?" }).click();
    await page.getByRole("dialog").getByLabel("Type delete to confirm").fill("delete");
    await page.getByRole("dialog").getByRole("button", { name: "Delete everything" }).click();
    await expect(page.getByRole("heading", { name: "Set a password" })).toBeVisible();
    const rows = await page.evaluate(async () => {
      const db: IDBDatabase = await new Promise((res) => { const r = indexedDB.open("potluck-gtm"); r.onsuccess = () => res(r.result); });
      if (![...db.objectStoreNames].includes("rows")) return 0;
      return new Promise<number>((res) => { const r = db.transaction("rows").objectStore("rows").count(); r.onsuccess = () => res(r.result); });
    });
    expect(rows).toBe(0);
    await expect(page.getByText("Orbitline")).toHaveCount(0);
  });
});

async function freshVaultNoGoto(page: Page, pass: string) {
  await page.getByLabel("Password", { exact: true }).fill(pass);
  await page.getByLabel("Repeat password").fill(pass);
  await page.getByRole("button", { name: "Create" }).click();
  const next = page.getByRole("button", { name: /^Next/ }); const start = page.getByRole("button", { name: /^Start/ });
  await expect(next).toBeVisible();
  for (let i = 0; i < 10 && !(await start.isVisible()); i++) await next.click();
  await start.click();
  await page.getByRole("button", { name: "Close tour" }).click().catch(() => {});
}

/* ---------------- Two tabs ---------------- */

test.describe("two tabs", () => {
  const otherTab = (p: Page) => expect(p.getByRole("heading", { name: "Open in another tab" })).toBeVisible({ timeout: 15_000 });

  // Fixed (A1): a vault created in tab A switches tab B's "Set a password" screen to unlock.
  test("second tab on 'Set a password' switches to unlock when the first tab creates a vault", async ({ context }) => {
    const a = await context.newPage(); const b = await context.newPage();
    await a.goto("/"); await b.goto("/");
    await expect(b.getByRole("heading", { name: "Set a password" })).toBeVisible();
    await a.getByLabel("Password", { exact: true }).fill("tab-a-fake-pass-2026");
    await a.getByLabel("Repeat password").fill("tab-a-fake-pass-2026");
    await a.getByRole("button", { name: "Create" }).click();
    await expect(a.getByRole("button", { name: /^Next/ })).toBeVisible();
    await expect(b.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  });

  // Fixed (A1): even without the cross-tab message (old browser, race), creating never overwrites the key record.
  test("second tab cannot silently replace a vault created in the first tab", async ({ context, baseURL }) => {
    const a = await context.newPage(); const b = await context.newPage();
    const g = guard(b, new URL(baseURL!).origin);
    await b.addInitScript(() => { delete (window as any).BroadcastChannel; });
    await a.goto("/"); await b.goto("/");
    await expect(b.getByRole("heading", { name: "Set a password" })).toBeVisible();
    await a.getByLabel("Password", { exact: true }).fill("tab-a-fake-pass-2026");
    await a.getByLabel("Repeat password").fill("tab-a-fake-pass-2026");
    await a.getByRole("button", { name: "Create" }).click();
    await expect(a.getByRole("button", { name: /^Next/ })).toBeVisible();
    await a.waitForTimeout(500);
    await expect(b.getByRole("heading", { name: "Set a password" })).toBeVisible(); // no message reached B
    await b.getByLabel("Password", { exact: true }).fill("tab-b-fake-pass-2026");
    await b.getByLabel("Repeat password").fill("tab-b-fake-pass-2026");
    await b.getByRole("button", { name: "Create" }).click();
    await expect(b.getByRole("heading", { name: "Welcome back" })).toBeVisible();
    await shot(b, "two-tabs-second-create");
    await unlock(b, "tab-b-fake-pass-2026");
    await expect(b.getByRole("alert")).toHaveText("Wrong password");
    const p = await context.newPage();
    await p.goto("/");
    await unlock(p, "tab-a-fake-pass-2026");
    await appOpen(p);
    expect(g.errors).toEqual([]);
  });

  // Fixed (A2): one active tab at a time. Opening the vault in tab B saves and locks tab A ("Use here"), so nothing is overwritten.
  test("edits in two tabs both survive (one active tab at a time)", async ({ context }) => {
    const a = await context.newPage();
    await freshVault(a);
    await openSettings(a, "Profile");
    await a.getByLabel("Company", { exact: true }).fill("Two Tab Fake A");
    const b = await context.newPage();
    await b.goto("/");
    await unlock(b, TEST_PASSPHRASE); await appOpen(b); // A's pending edit is saved before B loads
    await otherTab(a);
    await expect(a.getByRole("button", { name: "Use here" })).toBeVisible();
    await openSettings(b, "Profile");
    await expect(b.getByLabel("Company", { exact: true })).toHaveValue("Two Tab Fake A");
    await b.getByPlaceholder("Sam Rivera").fill("Fake Sender B");
    // back to A: B saves and steps aside, A sees B's edit
    await a.getByRole("button", { name: "Use here" }).click();
    await unlock(a, TEST_PASSPHRASE); await appOpen(a);
    await otherTab(b);
    await shot(b, "two-tabs-tab-b-handed-over");
    await openSettings(a, "Profile");
    await expect(a.getByPlaceholder("Sam Rivera")).toHaveValue("Fake Sender B");
    await expect(a.getByLabel("Company", { exact: true })).toHaveValue("Two Tab Fake A");
    const ws = await readWs(a, TEST_PASSPHRASE);
    expect(ws.profile.senderName).toBe("Fake Sender B");
    expect(ws.profile.company).toBe("Two Tab Fake A");
  });

  test("Delete everything in one tab; the other tab goes to 'Set a password' and does not resurrect data", async ({ context, baseURL }) => {
    const a = await context.newPage();
    await freshVault(a);
    const b = await context.newPage();
    const g = guard(b, new URL(baseURL!).origin);
    await b.goto("/"); await unlock(b, TEST_PASSPHRASE); await appOpen(b);
    await otherTab(a);
    await openSettings(b, "Profile");
    await b.getByLabel("Company", { exact: true }).fill("Ghost Fake Data");
    await openSettings(b, "Danger zone");
    await b.getByRole("button", { name: "Delete everything" }).click();
    await b.getByLabel("Type delete to confirm").fill("delete");
    await b.getByRole("dialog").getByRole("button", { name: "Delete everything" }).click();
    await expect(b.getByRole("heading", { name: "Set a password" })).toBeVisible({ timeout: 20_000 });
    await expect(a.getByRole("heading", { name: "Set a password" })).toBeVisible({ timeout: 10_000 });
    await shot(a, "two-tabs-after-wipe-tab-a");
    await a.reload();
    await expect(a.getByRole("heading", { name: "Set a password" })).toBeVisible();
    expect(g.errors).toEqual([]);
  });

  test("a wipe from the lock screen in one tab sends an unlocked tab to 'Set a password'", async ({ context }) => {
    const a = await context.newPage();
    await freshVault(a);
    await openSettings(a, "Profile");
    const b = await context.newPage();
    await b.goto("/");
    await b.getByRole("button", { name: "Forgot it?" }).click();
    await b.getByRole("dialog").getByLabel("Type delete to confirm").fill("delete");
    await b.getByRole("dialog").getByRole("button", { name: "Delete everything" }).click();
    await expect(b.getByRole("heading", { name: "Set a password" })).toBeVisible();
    await expect(a.getByRole("heading", { name: "Set a password" })).toBeVisible({ timeout: 10_000 });
    expect(await a.evaluate(() => location.hash)).toBe("");
  });
});

/* ---------------- Backup & restore ---------------- */

test.describe("backup", () => {
  test("export -> delete everything -> new vault -> restore round trips exactly", async ({ page, baseURL }) => {
    const g = guard(page, new URL(baseURL!).origin);
    await fullVault(page);
    await openSettings(page, "Profile");
    await page.getByLabel("Company", { exact: true }).fill("Roundtrip Fake Ltd ✓ «ünï» 🍉");
    await page.getByPlaceholder("Sam Rivera").fill("Fake Person O'Brien \"Q\"");
    await page.getByPlaceholder("123 Main St, Austin, TX 78701").fill("1 Fake Way\nLine 2, Nowhere 00000");
    await page.waitForTimeout(800);
    const before = await readWs(page, TEST_PASSPHRASE);
    expect(before.accounts.length).toBeGreaterThan(0);

    await openSettings(page, "Backup & data");
    const exp = page.getByRole("button", { name: "Export" });
    await page.getByLabel("Backup password").fill("1234567");
    await expect(exp).toBeDisabled();
    await page.getByLabel("Backup password").fill(BACKUP_PASS);
    const dl = page.waitForEvent("download");
    await exp.click();
    const d = await dl;
    expect(d.suggestedFilename()).toMatch(/^potluck-backup-\d{4}-\d{2}-\d{2}\.potluck\.json$/);
    const path = `${OUT}roundtrip-backup.json`;
    await d.saveAs(path);
    const raw = readFileSync(path, "utf8");
    expect(raw).not.toContain("Roundtrip Fake"); // encrypted
    expect(JSON.parse(raw).potluck).toBe("vault");

    await openSettings(page, "Danger zone");
    await page.getByRole("button", { name: "Delete everything" }).click();
    const del = page.getByRole("dialog").getByRole("button", { name: "Delete everything" });
    await page.getByLabel("Type delete to confirm").fill("delet");
    await expect(del).toBeDisabled();
    await page.getByLabel("Type delete to confirm").fill("  DELETE ");
    await del.click();
    await expect(page.getByRole("heading", { name: "Set a password" })).toBeVisible({ timeout: 20_000 });
    await freshVaultNoGoto(page, "after-wipe-fake-2026");
    const fresh = await readWs(page, "after-wipe-fake-2026");
    expect(fresh.profile.company).toBe("");

    await restoreFile(page, BACKUP_PASS, path);
    await expect(toastText(page)).toContainText("Backup restored", { timeout: 20_000 });
    await page.waitForTimeout(1000);
    const after = await readWs(page, "after-wipe-fake-2026");
    const strip = ({ backedUp: _, ...w }: any) => ({ ...w, log: w.log.filter((l: any) => !String(l.text).startsWith("Restored backup")) });
    expect(strip(after)).toEqual(strip(before));
    // survives reload
    await page.reload(); await unlock(page, "after-wipe-fake-2026"); await appOpen(page);
    await openSettings(page, "Profile");
    await expect(page.getByLabel("Company", { exact: true })).toHaveValue("Roundtrip Fake Ltd ✓ «ünï» 🍉");
    expect(g.errors).toEqual([]); expect(g.outside).toEqual([]);
  });

  test("restore: wrong password and broken files show an error and change nothing", async ({ page, baseURL }) => {
    const g = guard(page, new URL(baseURL!).origin);
    await fullVault(page);
    await openSettings(page, "Profile");
    await page.getByLabel("Company", { exact: true }).fill("Keepme Fake Co");
    await page.waitForTimeout(800);
    const before = await readWs(page, TEST_PASSPHRASE);
    const good = JSON.stringify(await makeBackup(BACKUP_PASS, { ...before, profile: { ...before.profile, company: "Intruder Fake" } }));
    const huge = Buffer.from(JSON.stringify({ potluck: "vault", v: 1, salt: "AAAA", iterations: 1, data: { v: 1, iv: "AAAA", ct: "A".repeat(30_000_000) } }));
    const cases: [string, any][] = [
      ["wrong password", { name: "good.json", mimeType: "application/json", buffer: Buffer.from(good) }],
      ["corrupt", `${FIX}corrupt-backup.json`],
      ["not json", `${FIX}not-json-backup.json`],
      ["empty", { name: "empty.json", mimeType: "application/json", buffer: Buffer.alloc(0) }],
      ["json null", { name: "null.json", mimeType: "application/json", buffer: Buffer.from("null") }],
      ["huge 30MB", { name: "huge.json", mimeType: "application/json", buffer: huge }],
    ];
    for (const [label, f] of cases) {
      const pass = label === "wrong password" ? "not-the-backup-pass" : BACKUP_PASS;
      await restoreFile(page, pass, f);
      await expect(toastText(page).getByText(label === "wrong password" ? "Wrong password, or a damaged file" : /not a Potluck backup|damaged file/).last(), label).toBeVisible({ timeout: 30_000 });
      await page.waitForTimeout(600);
    }
    await shot(page, "restore-error-toast");
    const after = await readWs(page, TEST_PASSPHRASE);
    expect(after.profile.company).toBe("Keepme Fake Co");
    expect(g.errors).toEqual([]); expect(g.outside).toEqual([]);
  });

  // Fixed (A4): iteration counts outside 100k..5M are rejected before PBKDF2 runs.
  test("restore of a file with an absurd iteration count fails fast", async ({ page }) => {
    await freshVault(page);
    const f = await makeBackup(BACKUP_PASS, { profile: {} }, 600_000);
    const evil = { ...f, iterations: 2_000_000_000 };
    await restoreFile(page, BACKUP_PASS, { name: "evil.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(evil)) });
    await expect(toastText(page).getByText(/not a Potluck backup/)).toBeVisible({ timeout: 5_000 });
  });

  // Fixed: the decrypted backup's shape is checked (lib/backup.ts) before anything is applied.
  test("restore of a valid-password file with bad shape is rejected, app keeps working", async ({ page, baseURL }) => {
    const g = guard(page, new URL(baseURL!).origin);
    await freshVault(page);
    const bad = await makeBackup(BACKUP_PASS, { accounts: null, profile: null, log: "x" });
    await restoreFile(page, BACKUP_PASS, { name: "shape.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(bad)) });
    await expect(toastText(page)).toContainText("not a Potluck backup", { timeout: 20_000 });
    await expect(page.getByRole("heading", { name: "Backup" })).toBeVisible();
    await shot(page, "restore-bad-shape");
    expect(g.errors, "page errors after restore").toEqual([]);
    await page.reload();
    await unlock(page, TEST_PASSPHRASE);
    await appOpen(page);
    await page.waitForTimeout(1000);
    await shot(page, "restore-bad-shape-after-reload");
    expect(g.errors).toEqual([]);
  });

  test("Restore arm resets after 3s and short backup password disables both buttons", async ({ page }) => {
    await freshVault(page);
    await openSettings(page, "Backup & data");
    await expect(page.getByRole("button", { name: "Export" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Restore" })).toBeDisabled();
    await page.getByLabel("Backup password").fill(BACKUP_PASS);
    await page.getByRole("button", { name: "Restore" }).click();
    await expect(page.getByRole("button", { name: /Replaces? all data/ })).toBeVisible();
    await page.waitForTimeout(3500);
    await expect(page.getByRole("button", { name: "Restore" })).toBeVisible();
  });
});

/* ---------------- Delete everything ---------------- */

test("Delete everything removes every stored byte and the app starts fresh", async ({ page, baseURL }) => {
  const g = guard(page, new URL(baseURL!).origin);
  await freshVault(page);
  await openSettings(page, "Danger zone");
  await page.getByRole("button", { name: "Delete everything" }).click();
  await expect(page.getByLabel("Type delete to confirm")).toBeFocused();
  await page.keyboard.press("Enter"); // empty: must not delete
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByLabel("Type delete to confirm").fill("delete");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Set a password" })).toBeVisible({ timeout: 20_000 });
  const left = await page.evaluate(async () => {
    const db: IDBDatabase = await new Promise((res) => { const r = indexedDB.open("potluck-gtm"); r.onsuccess = () => res(r.result); });
    const names = [...db.objectStoreNames];
    let count = 0;
    if (names.includes("rows")) count = await new Promise((res) => { const r = db.transaction("rows").objectStore("rows").count(); r.onsuccess = () => res(r.result); });
    db.close();
    return { count, ls: localStorage.length, ss: sessionStorage.length };
  });
  expect(left.count).toBe(0);
  expect(left.ls).toBe(0);
  await freshVaultNoGoto(page, "second-life-fake-2026");
  await appOpen(page);
  expect(g.errors).toEqual([]); expect(g.outside).toEqual([]);
});

test("gate at 390px: no horizontal overflow, error visible", async ({ browser, baseURL }) => {
  const ctx: BrowserContext = await browser.newContext({ viewport: { width: 390, height: 800 } });
  const page = await ctx.newPage();
  await page.goto(baseURL! + "/");
  await page.getByLabel("Password", { exact: true }).fill("x".repeat(1000));
  await page.getByLabel("Repeat password").fill("y");
  await page.getByRole("button", { name: "Create" }).click();
  await expect(page.getByRole("alert")).toHaveText("Passwords don't match");
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  await shot(page, "gate-390");
  expect(over).toBeLessThanOrEqual(0);
  await ctx.close();
});

/* ---------------- Different people / plaintext at rest ---------------- */

const FAKE_CSV = "company,domain,employees,industry,country\nZorblax Fake Widgets,zorblax-fake.example,250,software,us\nQuibbleton Fake Labs,quibbleton-fake.example,40,healthcare,de\n";

async function importFake(page: Page) {
  await page.evaluate(() => { location.hash = "/accounts"; });
  await page.getByRole("button", { name: /^Add( companies)?$/ }).first().click();
  await page.getByLabel("CSV text").fill(FAKE_CSV);
  await page.getByRole("button", { name: "Add 2" }).click();
  await expect(page.getByText("Zorblax Fake Widgets").first()).toBeVisible();
  await page.waitForTimeout(800);
}

test("two people in separate browser profiles: person 2 sees an empty gate, no trace of person 1", async ({ browser, baseURL }) => {
  const c1 = await browser.newContext({ baseURL }); const p1 = await c1.newPage();
  await freshVault(p1, "person-one-fake-2026");
  await importFake(p1);
  const c2 = await browser.newContext({ baseURL }); const p2 = await c2.newPage();
  await p2.goto("/");
  await expect(p2.getByRole("heading", { name: "Set a password" })).toBeVisible();
  await expect(p2.getByText(/Zorblax|Quibbleton/)).toHaveCount(0);
  const dbs = await p2.evaluate(async () => {
    const list = await indexedDB.databases();
    const db: IDBDatabase = await new Promise((res) => { const r = indexedDB.open("potluck-gtm"); r.onsuccess = () => res(r.result); });
    let n = 0; if ([...db.objectStoreNames].includes("rows")) n = await new Promise((res) => { const r = db.transaction("rows").objectStore("rows").count(); r.onsuccess = () => res(r.result); });
    return { list: list.map((d) => d.name), n, ls: localStorage.length };
  });
  expect(dbs.n).toBe(0);
  expect(dbs.ls).toBe(0);
  await shot(p2, "person-2-empty-gate");
  await c1.close(); await c2.close();
});

test("nothing readable at rest: no company, profile text or password in IndexedDB, localStorage, sessionStorage, cookies, caches", async ({ page }) => {
  const PASS = "plaintext-probe-fake-2026";
  await freshVault(page, PASS);
  await openSettings(page, "Profile");
  await page.getByLabel("Company", { exact: true }).fill("Snorkelwave Fake Profile Co");
  await page.getByPlaceholder("Sam Rivera").fill("Fakey McSenderface");
  await importFake(page);
  await page.getByRole("button", { name: "Lock" }).first().click(); // forces a save
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  const dump = await page.evaluate(async () => {
    const out: string[] = [];
    for (const info of await indexedDB.databases()) {
      const db: IDBDatabase = await new Promise((res) => { const r = indexedDB.open(info.name!); r.onsuccess = () => res(r.result); });
      for (const store of [...db.objectStoreNames]) {
        const all: unknown[] = await new Promise((res) => { const r = db.transaction(store).objectStore(store).getAll(); r.onsuccess = () => res(r.result); });
        out.push(JSON.stringify(all));
      }
      db.close();
    }
    for (const s of [localStorage, sessionStorage]) for (let i = 0; i < s.length; i++) { const k = s.key(i)!; out.push(k, s.getItem(k) ?? ""); }
    out.push(document.cookie);
    if ("caches" in window) for (const k of await caches.keys()) out.push(k);
    return out.join("\n");
  });
  writeFileSync(`${OUT}at-rest-dump.txt`, dump);
  for (const needle of ["Zorblax", "Quibbleton", "zorblax-fake", "Snorkelwave", "McSenderface", PASS, "Orbitline"]) {
    expect(dump, needle).not.toContain(needle);
  }
});
