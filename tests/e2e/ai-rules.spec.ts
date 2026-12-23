import { expect, test, type Page } from "@playwright/test";
import { TEST_PASSPHRASE } from "./fixtures";

const RULES = '```json\n{"rules":[{"label":"In the US","field":"country","op":"eq","value":"US","points":30},{"label":"50 to 500 staff","field":"employees","op":"between","value":[50,500],"points":20},{"label":"Made up","field":"nope","op":"exists","points":9}]}\n```';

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
  await page.goto("/#/accounts");
  await page.getByRole("button", { name: "Add companies", exact: true }).click();
  await page.getByLabel("CSV text").fill("company,domain,employees,country,contact email\nHidden One,one.example,100,US,pat@one.example\nHidden Two,two.example,300,US,sam@two.example\nHidden Three,three.example,9000,DE,kim@three.example");
  await page.getByRole("button", { name: "Add 3" }).click();
  await page.goto("/#/scoring");
  await expect(page.getByLabel("Rule name 1", { exact: true })).toBeVisible();
}
const names = (page: Page) => page.getByRole("textbox", { name: "Rule name" }).evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));

test("AI rules through a chat app: link, paste, undo, no company data", async ({ page, context }) => {
  await start(page);
  await context.route(/chatgpt\.com|grok\.com/, (r) => r.fulfill({ status: 200, contentType: "text/html", body: "ok" }));
  const old = await names(page);
  await page.getByLabel("What makes a good customer").fill("mid-size, US & hiring");
  const apps = page.getByRole("group", { name: "Chat apps" }).getByRole("link");
  await expect(apps).toHaveCount(6);
  await expect(page.getByRole("button", { name: "Make rules" })).toHaveCount(0);
  const [popup] = await Promise.all([page.waitForEvent("popup"), apps.filter({ hasText: "ChatGPT" }).click()]);
  const q = new URL(popup.url()).searchParams.get("q")!;
  expect(q).toContain("What I want: mid-size, US & hiring");
  expect(q).toContain("- country: 3 of 3 companies; US (2)");
  expect(q).not.toMatch(/Hidden|\.example|pat@|contact/i);
  await popup.close();

  const box = page.getByLabel("Paste answer");
  await box.fill("I can't help with that");
  await expect(page.getByRole("alert")).toHaveText("No rules in that answer");
  await box.fill(RULES);
  await expect(box).toHaveCount(0);
  await expect.poll(() => names(page)).toEqual(["In the US", "50 to 500 staff"]);
  await page.screenshot({ path: "qa-out/ai-rules.png", fullPage: true });
  await page.goto("/#/accounts");
  await expect(page.getByRole("row", { name: /^Hidden One, group A, score [89]\d$/ })).toBeVisible();
  await expect(page.getByRole("row", { name: /^Hidden Three, group C, score [0-4]?\d$/ })).toBeVisible();
  expect(old.length).toBeGreaterThan(2);
});

test("AI rules through a connected AI: one button, undo, clear error", async ({ page }) => {
  await start(page);
  let fail = true;
  const bodies: string[] = [];
  await page.route((u) => u.hostname !== "127.0.0.1", async (r) => {
    const h = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: h });
    if (r.request().url().endsWith("/models")) return r.fulfill({ status: 200, headers: h, contentType: "application/json", body: '{"data":[{"id":"openai/gpt-oss-120b"}]}' });
    bodies.push(r.request().postData() ?? "");
    const text = fail ? "Sorry." : RULES;
    if (/"stream":true/.test(r.request().postData() ?? "")) return r.fulfill({ status: 200, headers: h, contentType: "text/event-stream", body: `data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\ndata: [DONE]\n\n` });
    return r.fulfill({ status: 200, headers: h, contentType: "application/json", body: JSON.stringify({ choices: [{ message: { content: text } }] }) });
  });
  await page.goto("/#/settings");
  await page.getByRole("button", { name: "AI", exact: true }).or(page.getByRole("tab", { name: "AI", exact: true })).first().click();
  await page.getByRole("radio", { name: /Groq/ }).click();
  await page.getByLabel("API key").fill("gsk_test_not_real");
  await expect(page.getByText("Connected", { exact: true })).toBeVisible();
  await page.goto("/#/scoring");
  await expect(page.getByLabel("Rule name 1", { exact: true })).toBeVisible();
  const old = await names(page), make = page.getByRole("button", { name: "Make rules" });
  await make.click();
  await expect(page.getByRole("alert")).toHaveText("No usable rules came back. Try again.");
  expect(await names(page)).toEqual(old);
  fail = false;
  await make.click();
  await expect.poll(() => names(page)).toEqual(["In the US", "50 to 500 staff"]);
  expect(bodies.join()).not.toMatch(/Hidden|\.example/);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect.poll(() => names(page)).toEqual(old);

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({ path: "qa-out/ai-rules-phone.png" });
});

test("look up companies in a chat app: details land, rules get hits, card goes away", async ({ page, context }) => {
  await start(page);
  await context.route(/grok\.com/, (r) => r.fulfill({ status: 200, contentType: "text/html", body: "ok" }));
  await page.goto("/#/accounts");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByLabel("CSV text").fill("company,City,Email\nNorth Fiber,Reno,a@b.example\nSouth Net,Tulsa,c@d.example");
  await page.getByRole("button", { name: "Add 2" }).click();
  await page.goto("/#/scoring");
  await expect(page.getByText("2 to go")).toBeVisible();
  const [popup] = await Promise.all([page.waitForEvent("popup"), page.getByRole("group", { name: "Look up with" }).getByRole("link", { name: "Grok" }).click()]);
  const q = new URL(popup.url()).searchParams.get("q")!;
  expect(q).toContain("1. North Fiber | Reno\n2. South Net | Tulsa");
  expect(q).not.toMatch(/@|Hidden/);
  await popup.close();
  const box = page.getByLabel("Paste companies");
  await box.fill("I can't browse the web");
  await expect(page.getByRole("alert")).toHaveText("No companies in that answer");
  await page.screenshot({ path: "qa-out/lookup.png" });
  await box.fill('[{"n":1,"website":"north.example","employees":200,"industry":"software"},{"n":2,"website":"south.example"}]');
  await expect(page.getByText("Look up companies")).toHaveCount(0);
  await page.goto("/#/accounts");
  await expect(page.getByText("north.example").first()).toBeVisible();
  await expect(page.getByRole("row", { name: /^North Fiber, group [AB], score (?!0)/ })).toBeVisible();
});


test("look up with a connected AI: every company in one press, keeps what it got when the limit hits", async ({ page }) => {
  await start(page);
  const asked: string[] = [];
  await page.route((u) => u.hostname !== "127.0.0.1", async (r) => {
    const h = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, req = r.request();
    if (req.method() === "OPTIONS") return r.fulfill({ status: 204, headers: h });
    if (req.url().endsWith("/models")) return r.fulfill({ status: 200, headers: h, contentType: "application/json", body: '{"data":[{"id":"openai/gpt-oss-120b"}]}' });
    const body = req.postDataJSON() as { tools?: unknown; messages: { content: string }[] };
    expect(body.tools).toEqual([{ type: "browser_search" }]);
    asked.push(body.messages.at(-1)!.content);
    if (asked.length === 2) return r.fulfill({ status: 401, headers: h, contentType: "application/json", body: '{"error":{"message":"no"}}' });
    return r.fulfill({ status: 200, headers: h, contentType: "application/json", body: JSON.stringify({ choices: [{ message: { content: '[{"n":1,"website":"p1.example","employees":70},{"n":2},{"n":3,"employees":80}]' } }] }) });
  });
  await page.goto("/#/accounts");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByLabel("CSV text").fill("company\nPlain One\nPlain Two\nPlain Three\nPlain Four");
  await page.getByRole("button", { name: "Add 4" }).click();
  await page.goto("/#/settings");
  await page.getByRole("button", { name: "AI", exact: true }).or(page.getByRole("tab", { name: "AI", exact: true })).first().click();
  await page.getByRole("radio", { name: /Groq/ }).click();
  await page.getByLabel("API key").fill("gsk_test_not_real");
  await expect(page.getByText("Connected", { exact: true })).toBeVisible();
  await page.goto("/#/scoring");
  await expect(page.getByText("4 to go")).toBeVisible();
  await page.getByRole("button", { name: "Look up", exact: true }).click();
  await expect(page.getByText("1 to go")).toBeVisible();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.getByRole("button", { name: "Look up", exact: true })).toBeVisible();
  expect(asked).toHaveLength(2);
  expect(asked[0]).toContain("3. Plain Three");
  await page.goto("/#/accounts");
  await expect(page.getByText("p1.example").first()).toBeVisible();
});

test("Apollo: shows the credits, bad key keeps nothing, never asks twice", async ({ page }) => {
  await start(page);
  await page.goto("/#/accounts");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByLabel("CSV text").fill("company\n" + Array.from({ length: 14 }, (_, i) => `Firm Number${i}`).join("\n"));
  await page.getByRole("button", { name: "Add 14" }).click();
  const calls: { details: { name: string }[] }[] = [];
  let bad = true;
  await page.route("**/api/apollo", (r) => {
    calls.push(r.request().postDataJSON());
    if (bad) return r.fulfill({ status: 401, contentType: "application/json", body: '{"error":"This API key is not valid."}' });
    return r.fulfill({ contentType: "application/json", body: JSON.stringify({ organizations: [{ name: "Firm Number0", primary_domain: "n0.example", estimated_num_employees: 60, industry: "software" }] }) });
  });
  await page.goto("/#/scoring");
  await page.getByRole("button", { name: "Apollo" }).click();
  const d = page.getByRole("dialog", { name: "Apollo" });
  await expect(d).toContainText("Up to 10 credits");
  expect(calls).toHaveLength(0);
  await d.getByLabel(/API key/).fill("key_test_not_real");
  await d.getByRole("button", { name: "Look up 10" }).click();
  await expect(d.getByRole("alert")).toHaveText("This API key is not valid.");
  await page.screenshot({ path: "qa-out/apollo.png" });
  bad = false;
  await d.getByRole("button", { name: "Look up 10" }).click();
  await expect(d).toHaveCount(0);
  await expect(page.getByText("13 to go")).toBeVisible();
  await page.getByRole("button", { name: "Apollo" }).click();
  await expect(d).toContainText("Up to 4 credits"); // the ten asked before are left out
  expect(calls[1]!.details).toHaveLength(10);
  expect(Object.keys(calls[1]!.details[0]!)).toEqual(["name"]);
});

test("customers sit in A, B or C by score, with a tag, and stay out of Other", async ({ page }) => {
  await start(page);
  await page.goto("/#/lookalike");
  await page.getByLabel("Customer domains").fill("one.example\nthree.example");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.goto("/#/accounts");
  const row = page.getByRole("row", { name: /^Hidden One, group [ABC], customer, score/ });
  await expect(row).toContainText("CUSTOMER");
  await expect(page.getByRole("row", { name: /^Hidden Three, group [ABC], customer, score/ })).toBeVisible();
  await expect(page.getByText("Other 0")).toBeVisible();
  const letter = (await row.getAttribute("aria-label"))!.match(/group ([ABC])/)![1]!;
  await page.getByText(new RegExp(`^${letter} \\d+$`)).first().click();
  await expect(row).toBeVisible();
  await page.setViewportSize({ width: 390, height: 800 });
  await page.screenshot({ path: "qa-out/groups-390.png" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("dashboard groups match Companies when every company is a customer", async ({ page }) => {
  await start(page);
  await page.goto("/#/lookalike");
  await page.getByLabel("Customer domains").fill("one.example\ntwo.example\nthree.example");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.goto("/#/accounts");
  await expect(page.getByRole("row", { name: /, customer, score/ })).toHaveCount(3);
  const n: Record<string, number> = {};
  for (const g of ["A", "B"]) n[g] = await page.getByRole("row", { name: new RegExp(`, group ${g}, customer`) }).count();
  expect(n.A! + n.B!).toBeGreaterThan(0);
  await page.goto("/#/dashboard");
  for (const g of ["A", "B"]) await expect(page.getByRole("button", { name: new RegExp(`^Group ${g} ?${n[g]}$`) }).first()).toBeVisible();
  await expect(page.getByText("No A or B yet")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Next" })).not.toContainText("Tune ranking");
  await expect(page.getByRole("listitem").filter({ hasText: "CUSTOMER" }).first()).toBeVisible();
  await page.setViewportSize({ width: 390, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: "qa-out/dash-customers.png" });
});

test("Auto cutoffs spread a list over A, B and C", async ({ page }) => {
  await start(page);
  await expect(page.getByRole("button", { name: "Auto cutoffs" })).toHaveCount(0); // 3 companies is too few
  await page.goto("/#/accounts");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByLabel("CSV text").fill("company,domain,employees,country\n" + Array.from({ length: 30 }, (_, i) => `Firm ${i},f${i}.example,${i < 3 ? 100 : 9000},${i < 12 ? "US" : "DE"}`).join("\n"));
  await page.getByRole("button", { name: "Add 30" }).click();
  await page.goto("/#/scoring");
  await page.getByRole("group", { name: "Chat apps" }).getByRole("link", { name: "Grok" }).evaluate((a) => a.addEventListener("click", (e) => e.preventDefault()));
  await page.getByRole("group", { name: "Chat apps" }).getByRole("link", { name: "Grok" }).click();
  await page.getByLabel("Paste answer").fill(RULES);
  await expect(page.getByRole("slider", { name: "Tier A cutoff" })).toHaveValue("50");
  await expect(page.getByRole("slider", { name: "Tier B cutoff" })).toHaveValue("30");
  const auto = page.getByRole("button", { name: "Auto cutoffs" });
  await expect(auto).toBeDisabled();
  await page.getByRole("slider", { name: "Tier A cutoff" }).fill("90");
  await auto.click();
  await expect(page.getByRole("slider", { name: "Tier A cutoff" })).toHaveValue("50");
  await page.screenshot({ path: "qa-out/auto.png", fullPage: true });
});
