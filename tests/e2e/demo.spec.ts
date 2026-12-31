import { expect, test, type Page } from "@playwright/test";
import { addSample, TEST_PASSPHRASE } from "./fixtures";

async function start(page: Page) {
  await page.goto("/");
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
  await page.getByLabel("Repeat password").fill(TEST_PASSPHRASE);
  await page.getByRole("button", { name: "Create" }).click();
  const next = page.getByRole("button", { name: /^Next/ }), done = page.getByRole("button", { name: /^Start/ });
  await expect(next).toBeVisible();
  for (let i = 0; i < 10 && !(await done.isVisible()); i++) await next.click();
  await done.click();
  await page.getByRole("button", { name: "Close tour" }).click();
}

test("on a phone, a first visit starts at the top with the button in sight", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("button", { name: "See the sample" })).toBeInViewport({ ratio: 1 });
});

test("look around: sample data without a password, nothing saved and nothing sent", async ({ page, baseURL }) => {
  const outside: string[] = [];
  page.on("request", (r) => { if (!r.url().startsWith(baseURL!) && /^https?:/.test(r.url())) outside.push(r.url()); });
  await page.goto("/");
  await page.getByRole("button", { name: "See the sample" }).click();
  await expect(page.getByRole("note")).toContainText("made up");
  await expect(page.getByText(/^\d+ companies worth a call\.$/)).toBeVisible();
  for (const [route, text] of [["prospects", "Penobscot Valley Bank"], ["signals", "Granite Notch Bank"], ["lookalike", "Driftless State Bank"], ["drafts", "Prairie Junction State Bank"], ["accounts", "Pocosin Merchants Bank"], ["playbook", "Chief Lending Officer"]] as const) {
    await page.goto(`/#/${route}`);
    await expect(page.locator("main").getByText(text).first()).toBeVisible();
    await expect(page.locator("main")).not.toContainText(/\[verify|undefined|NaN/);
  }
  // A match says how alike it is, and opens. How to reach them comes before the reasons.
  await page.goto("/#/lookalike");
  await expect(page.getByText(/^\d+% alike$/).first()).toBeVisible();
  await page.getByRole("button", { name: "Driftless State Bank" }).first().click();
  const match = page.getByRole("dialog", { name: /Driftless State Bank/ });
  await expect(match).toBeVisible();
  const y = async (t: string) => (await match.getByRole("heading", { name: t, exact: true }).boundingBox())!.y;
  expect(await y("Who to reach")).toBeLessThan(await y("Why"));
  await page.keyboard.press("Escape");
  // Marking a reply from the company itself.
  await page.goto("/#/prospects");
  await page.getByRole("row", { name: /Cumberland Gap/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "They replied" }).click();
  await expect(page.getByRole("dialog").getByText(/, replied /)).toBeVisible();
  await page.keyboard.press("Escape");
  expect(outside).toEqual([]);

  await page.getByRole("button", { name: "Start your own" }).click();
  await expect(page.getByRole("heading", { name: "Set a password" })).toBeVisible();
  // The link for sharing goes straight in.
  await page.goto("about:blank");
  await page.goto("/#demo");
  await expect(page.getByRole("note")).toBeVisible();
  // A reload keeps none of it.
  await page.goto("about:blank");
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Set a password" })).toBeVisible();
});

test("the demo opens beside a saved workspace and can't touch it", async ({ page }) => {
  const rows = () => page.evaluate(() => new Promise<string>((ok) => { const q = indexedDB.open("potluck-gtm"); q.onsuccess = () => { const g = q.result.transaction("rows").objectStore("rows").getAll(); g.onsuccess = () => { q.result.close(); ok(JSON.stringify(g.result.map((r: { id: string; data: unknown }) => [r.id, r.data]))); }; }; }));
  await start(page);
  await addSample(page);
  await page.getByRole("button", { name: "Lock" }).first().click();
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  const before = await rows();

  await page.goto("about:blank");
  await page.goto("/#demo");
  await expect(page.getByRole("note")).toBeVisible();
  // Nothing on offer that would wipe, replace or back up this browser's real data.
  await page.goto("/#/settings");
  const parts = page.getByRole("navigation", { name: "Settings sections" });
  await expect(parts.getByRole("button", { name: "Profile" })).toBeVisible();
  await expect(parts.getByRole("button", { name: /Danger|Backup/ })).toHaveCount(0);
  await page.goto("/#/prospects");
  await page.getByRole("row", { name: /Cumberland Gap/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "They replied" }).click();
  await page.keyboard.press("Escape");
  await page.waitForTimeout(1500);

  await page.getByRole("button", { name: "Back to yours" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  expect(await rows()).toBe(before);
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
  await page.getByRole("button", { name: "Unlock" }).click();
  await page.goto("/#/accounts");
  await expect(page.getByText("Copperleaf Manufacturing").first()).toBeVisible();
});

test("a password the browser filled in opens on the first press", async ({ page }) => {
  await start(page);
  await page.getByRole("button", { name: "Lock" }).first().click();
  const unlock = page.getByRole("button", { name: "Unlock" });
  await unlock.click();
  await expect(page.getByRole("alert")).toHaveText("Type your password");
  // Chrome puts a saved password in the box without telling the page until you click something.
  await page.getByLabel("Password", { exact: true }).evaluate((el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, v); }, TEST_PASSPHRASE);
  await unlock.click();
  await expect(page.locator("main h1")).toHaveText("Dashboard");
});

test("the numbers agree from page to page", async ({ page }) => {
  await page.goto("/#demo");
  const main = page.locator("main"), stat = async (name: RegExp) => Number((await main.getByRole("button", { name }).first().innerText()).match(/\d+/)![0]);
  await expect(main.getByText(/worth a call\.$/)).toBeVisible();
  const worth = Number((await main.getByText(/worth a call\.$/).innerText()).match(/\d+/)![0]);
  const reached = Number((await main.getByText(/of these already contacted\.$/).innerText()).match(/\d+/)![0]);
  expect((await stat(/^A \d+ High potential targets$/)) + (await stat(/^B \d+ Contact next$/))).toBe(worth + reached);
  const toSend = await stat(/^\d+ To send$/), toAct = await stat(/^\d+ New changes$/);
  await page.goto("/#/signals");
  await expect(main.getByRole("tab", { name: `Act now ${toAct}` })).toBeVisible();
  await page.goto("/#/drafts");
  let sum = 0;
  for (const k of ["Cold email", "LinkedIn", "Call script"]) sum += Number((await main.getByRole("tab", { name: new RegExp(`^${k}`) }).innerText()).match(/\d+/)?.[0] ?? 0);
  expect(sum).toBe(toSend);
});

test("write or call straight from a row, with the number in sight", async ({ page }) => {
  await page.goto("/#demo");
  const main = page.locator("main");
  await main.getByRole("button", { name: "Call Palouse Country Bank" }).click();
  const box = page.getByRole("dialog");
  await expect(box.getByText("(509) 555-0186", { exact: true })).toBeVisible();
  // On a computer: a call in the browser, or a code that puts the number on your phone. The script is right there.
  await expect(box.getByRole("link", { name: "Call with Google Voice" })).toHaveAttribute("href", /voice\.google\.com.*%2B15095550186$/);
  await expect(box.getByRole("img", { name: "Scan to call (509) 555-0186" })).toBeVisible();
  await expect(box).toContainText("Know first");
  await box.getByRole("button", { name: "Edit the script" }).click();
  await expect(page.locator("main h1")).toHaveText("Drafts");
  await expect(page.getByRole("article")).toContainText("Palouse Country Bank");
  await page.goto("/#/prospects");
  await main.getByRole("button", { name: "Email Driftless State Bank" }).click();
  await expect(box.getByRole("link", { name: "Open in Gmail" })).toHaveAttribute("href", /^https:\/\/mail\.google\.com\/.*to=[^&]+%40[^&]+&su=[^&]+&body=/);
  await box.getByRole("button", { name: "Mail app" }).click();
  await expect(box.getByRole("link", { name: "Open in Mail app" })).toHaveAttribute("href", /^mailto:[^?]+@[^?]+\?subject=/);
  await box.getByRole("button", { name: "Close" }).click();
  // LinkedIn needs no box: it opens the person in a new tab.
  const li = main.getByRole("link", { name: "LinkedIn for Driftless State Bank" });
  await expect(li).toHaveAttribute("target", "_blank"); await expect(li).toHaveAttribute("href", /linkedin\.com(?:\/|%2F)in/);
  await page.goto("/#/prospects");
  await page.getByRole("row", { name: /^Penobscot Valley Bank/ }).click();
  const panel = page.getByRole("dialog");
  await expect(panel.getByRole("link", { name: "(207) 555-0143" }).first()).toBeVisible();
  for (const k of ["Email", "Call"]) await expect(panel.getByRole("button", { name: k, exact: true })).toBeVisible();
  await expect(panel.getByRole("link", { name: "LinkedIn", exact: true })).toHaveAttribute("target", "_blank");
  // On a phone the same three sit under the name, in words.
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(main.getByRole("button", { name: "Call Penobscot Valley Bank" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("phone: a company's close button is on top and closes it", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#demo");
  await expect(page.locator("main").getByText(/worth a call\.$/)).toBeVisible();
  await page.goto("/#/prospects");
  await page.getByText("Prairie Junction State Bank").first().click();
  const panel = page.getByRole("dialog", { name: "Prairie Junction State Bank" });
  await panel.getByRole("button", { name: "Close" }).click();
  await expect(panel).toHaveCount(0);
});

test("a photo copied from LinkedIn is pasted onto the person", async ({ page, context }) => {
  await context.route(/^https:\/\/(?!127)/, (r) => r.fulfill({ contentType: "text/html", body: "<title>out</title>" }));
  await page.goto("/#demo");
  await expect(page.locator("main").getByText(/worth a call\.$/)).toBeVisible();
  await page.goto("/#/prospects");
  const row = page.getByRole("row", { name: /Prairie Junction State Bank/ }), popup = context.waitForEvent("page");
  await row.getByRole("link", { name: /LinkedIn/ }).click();
  await (await popup).close();
  const ask = page.getByRole("region", { name: "Photo of Sheila Obermeyer" });
  await expect(ask).toBeVisible();
  const paste = (w: number, h: number) => page.evaluate(async ([w, h]) => {
    const c = Object.assign(document.createElement("canvas"), { width: w, height: h }); c.getContext("2d")!.fillRect(0, 0, w!, h!);
    const b = await new Promise<Blob>((ok) => c.toBlob((x) => ok(x!), "image/png")), d = new DataTransfer(); d.items.add(new File([b], "image.png", { type: "image/png" }));
    document.body.dispatchEvent(new ClipboardEvent("paste", { clipboardData: d, bubbles: true, cancelable: true }));
  }, [w, h]);
  await paste(900, 100);
  await expect(page.getByText("That isn't a portrait")).toBeVisible();
  await expect(row.locator("img[src^='data:image/jpeg']")).toHaveCount(0);
  await paste(400, 400);
  await expect(page.getByText("Photo added for Sheila Obermeyer")).toBeVisible();
  await expect(row.locator("img[src^='data:image/jpeg']")).toHaveCount(1);
  await expect(ask).toHaveCount(0);
});
