import { expect, test, type Page } from "@playwright/test";
import { TEST_PASSPHRASE } from "./fixtures";

const NEW = "another good passphrase 9";

/** Plays the server: seals nothing, remembers what it was given. */
async function server(page: Page) {
  const got: Record<string, string>[] = [];
  const box = { got, down: false };
  await page.route("**/api/reset", async (r) => {
    const b = r.request().postDataJSON() as Record<string, string>;
    got.push(b);
    if (box.down) return r.fulfill({ status: 502, contentType: "application/json", body: '{"error":"Couldn\'t send the email. Try again later."}' });
    return r.fulfill({ contentType: "application/json", body: JSON.stringify(b.op === "on" ? { token: `t${got.length}` } : { ok: true }) });
  });
  return box;
}
async function create(page: Page, email = "") {
  await page.goto("/");
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
  await page.getByLabel("Repeat password").fill(TEST_PASSPHRASE);
  if (email) await page.getByLabel("Reset email").fill(email);
  await page.getByRole("button", { name: "Create" }).click();
  const next = page.getByRole("button", { name: /^Next/ }), done = page.getByRole("button", { name: /^Start/ });
  await expect(next).toBeVisible();
  for (let i = 0; i < 10 && !(await done.isVisible()); i++) await next.click();
  await done.click();
  await page.getByRole("button", { name: "Close tour" }).click();
  await page.goto("/#/accounts");
  await page.getByRole("button", { name: "Add companies", exact: true }).click();
  await page.getByLabel("CSV text").fill("company,domain\nKept One,kept.example");
  await page.getByRole("button", { name: "Add 1" }).click();
  await expect(page.getByRole("row", { name: /^Kept One/ })).toBeVisible();
}
const raw = (page: Page) => page.evaluate(() => new Promise<string>((ok) => {
  const o = indexedDB.open("potluck-gtm");
  o.onsuccess = () => { const q = o.result.transaction("rows").objectStore("rows").getAll(); q.onsuccess = () => { ok(JSON.stringify(q.result)); o.result.close(); }; };
}));

test("reset by email: same data, new password, old one stops working, twice", async ({ page }) => {
  const s = await server(page);
  await create(page, "pat@mail.example");
  expect(s.got).toHaveLength(1);
  const code = s.got[0]!.code!;
  expect(code).toMatch(/^[A-Z2-7]{16}$/);
  const stored = await raw(page);
  expect(stored).not.toContain(code);
  expect(stored).not.toContain("pat@");
  expect(JSON.stringify(s.got)).not.toContain(TEST_PASSPHRASE);
  expect(Object.keys(s.got[0]!).sort()).toEqual(["code", "email", "op"]); // the browser's half is never sent

  await page.reload();
  await page.getByRole("button", { name: "Forgot it?" }).click();
  const d = page.getByRole("dialog", { name: "Reset password" });
  await expect(d).toContainText("p•••@mail.example");
  s.down = true;
  await d.getByRole("button", { name: "Email me a code" }).click();
  await expect(d.getByRole("alert")).toContainText("Couldn't send");
  s.down = false;
  await d.getByRole("button", { name: "Email me a code" }).click();
  await d.getByLabel("Code").fill("AAAA-AAAA-AAAA-AAAA");
  await d.getByLabel("New password", { exact: true }).fill(NEW);
  await d.getByLabel("Repeat new password").fill(NEW);
  await d.getByRole("button", { name: "Change password" }).click();
  await expect(d.getByRole("alert")).toHaveText("Wrong code");
  await d.getByLabel("Code").fill(` ${code.toLowerCase().match(/.{4}/g)!.join("-")} `);
  await d.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByRole("row", { name: /^Kept One/ })).toBeVisible();

  await page.reload();
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(page.getByText("Wrong password")).toBeVisible();
  await page.getByLabel("Password", { exact: true }).fill(NEW);
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(page.getByRole("row", { name: /^Kept One/ })).toBeVisible();

  await page.reload(); // the reset still works a second time
  await page.getByRole("button", { name: "Forgot it?" }).click();
  await d.getByRole("button", { name: "Email me a code" }).click();
  await d.getByLabel("Code").fill(code);
  await d.getByLabel("New password", { exact: true }).fill(TEST_PASSPHRASE);
  await d.getByLabel("Repeat new password").fill(TEST_PASSPHRASE);
  await d.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByRole("row", { name: /^Kept One/ })).toBeVisible();
});

test("turn resets on in Settings, wrong password refused, off again; without it Forgot it? starts over", async ({ page }) => {
  const s = await server(page);
  await create(page);
  expect(s.got).toHaveLength(0);
  await page.goto("/#/settings");
  await page.getByRole("button", { name: "Privacy", exact: true }).or(page.getByRole("tab", { name: "Privacy", exact: true })).first().click();
  await page.getByLabel("Reset email").fill("pat@mail.example");
  await page.getByLabel("Current password").fill("not the password");
  await page.getByRole("button", { name: "Turn on" }).click();
  await expect(page.getByText("Wrong password")).toBeVisible();
  expect(s.got).toHaveLength(0);
  await page.getByLabel("Current password").fill(TEST_PASSPHRASE);
  await page.getByRole("button", { name: "Turn on" }).click();
  await expect(page.getByText("p•••@mail.example")).toBeVisible();
  await expect(page.getByRole("list", { name: "Network requests" })).toContainText("password reset");
  await page.getByRole("button", { name: "Turn off" }).click();
  await page.getByRole("button", { name: "Sure?" }).click();
  await expect(page.getByLabel("Reset email")).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Forgot it?" }).click();
  await expect(page.getByRole("dialog", { name: "Start over?" })).toBeVisible();
});

test("a second open tab can't overwrite the vault after a reset", async ({ page, context }) => {
  const s = await server(page);
  await create(page, "pat@mail.example");
  const two = await context.newPage();
  await server(two);
  await two.goto("/");
  await two.getByRole("button", { name: "Forgot it?" }).click();
  const d = two.getByRole("dialog", { name: "Reset password" });
  await d.getByRole("button", { name: "Email me a code" }).click();
  await d.getByLabel("Code").fill(s.got[0]!.code!);
  await d.getByLabel("New password", { exact: true }).fill(NEW);
  await d.getByLabel("Repeat new password").fill(NEW);
  await d.getByRole("button", { name: "Change password" }).click();
  await expect(two.getByRole("heading", { name: "Open in another tab" })).toHaveCount(0);
  await expect(page.getByText("Open in another tab")).toBeVisible();
  await two.goto("/#/accounts");
  await expect(two.getByRole("row", { name: /^Kept One/ })).toBeVisible();
  await two.reload();
  await two.getByLabel("Password", { exact: true }).fill(NEW);
  await two.getByRole("button", { name: "Unlock" }).click();
  await expect(two.getByRole("row", { name: /^Kept One/ })).toBeVisible();
});
