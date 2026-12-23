import { expect, test, type Page } from "@playwright/test";
import { TEST_PASSPHRASE } from "./fixtures";

const H = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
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

const FIRMS: Record<string, { name: string; people?: string; need: string; city?: string }> = {
  "acmeav.example": { name: "Acme AV", people: "Dana Reyes, Director of Engineering", need: "high", city: "Reno" },
  "boltsound.example": { name: "Bolt Sound", need: "medium" },
  "partyrent.example": { name: "Party Rent", need: "low" },
  "mine.example": { name: "Mine Already", need: "high" },
};
/** Stands in for Groq, the server that reads websites, the school purchase records and PeeringDB. */
async function world(page: Page) {
  const asked: string[] = [];
  await page.route("**/api/site", (r) => {
    const { domain, path } = r.request().postDataJSON() as { domain: string; path: string };
    asked.push(domain);
    const f = FIRMS[domain];
    const text = !f || path === "robots.txt" ? null : path === "team" ? `<p>${f.people ?? ""}</p>` : `<title>${f.name} | Home</title><meta name="description" content="${f.name} builds control rooms."><p>${f.name} ${f.city ?? ""}, NV 89501. ${"We design and install systems. ".repeat(12)}</p><a href="/team">Team</a>`;
    return r.fulfill({ contentType: "application/json", body: JSON.stringify({ text }) });
  });
  await page.route((u) => u.hostname !== "127.0.0.1", async (r) => {
    const u = new URL(r.request().url()), body = r.request().postData() ?? "";
    const json = (b: unknown, status = 200) => r.fulfill({ status, headers: H, contentType: "application/json", body: JSON.stringify(b) });
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: H });
    if (u.hostname === "api.groq.com") {
      if (u.pathname.endsWith("/models")) return json({ data: [{ id: "openai/gpt-oss-120b" }] });
      asked.push(body);
      const say = (t: unknown) => json({ choices: [{ message: { content: JSON.stringify(t) } }] });
      if (body.includes("browser_search")) return json({ choices: [{ message: { content: "done", executed_tools: [{ output: Object.entries(FIRMS).map(([d, f], i) => `\u3010${i}\u2020${f.name}\u2020${d}\u3011`).join("\n") }] } }] });
      if (body.includes("You sort search results")) return say({ companies: Object.values(FIRMS).map((f, i) => ({ n: i + 1, name: f.name })) });
      if (body.includes("You check companies")) {
        const list = [...body.matchAll(/(\d+)\. ([^|\\]+) \| should be/g)];
        return say({ companies: list.map(([, n, name]) => { const f = Object.values(FIRMS).find((x) => x.name === name)!; return { n: Number(n), name, fits: true, need: f.need, contact: f.people?.split(", ")[0] ?? "", title: f.people?.split(", ")[1] ?? "", city: f.city ?? "", state: "NV" }; }) });
      }
      if (body.includes("You know who buys what")) return say({ types: [{ label: "Theme parks", words: ["theme park"] }] });
      return say({ types: [{ n: 1, words: ["av integrator"] }], companies: [] });
    }
    if (u.hostname === "datahub.usac.org") return u.pathname.includes("hbj5") ? json([{ funding_request_number: "1", form_version: "Original", organization_name: "School A", state: "NV", one_time_quantity: "10" }])
      : u.pathname.includes("qdmp") ? json([{ funding_request_number: "1", spin_name: "Cable Mart Inc" }]) : json([{ service_provider_name: "Cable Mart Inc", general_contact_name: "SAM LEE", general_contact_email: "sam@cablemart.example", physical_city: "ELKO", physical_state: "NV" }]);
    if (u.hostname === "www.peeringdb.com") return json({}, 429);
    if (u.hostname === "api.gdeltproject.org") return json({ articles: [] });
    throw new Error(`Unexpected request: ${u}`);
  });
  return asked;
}
async function groq(page: Page) {
  await page.goto("/#/settings");
  await page.getByRole("button", { name: "AI", exact: true }).or(page.getByRole("tab", { name: "AI", exact: true })).first().click();
  await page.getByRole("radio", { name: /Groq/ }).click();
  await page.getByLabel("API key").fill("gsk_test_not_real");
  await expect(page.getByText("Connected", { exact: true })).toBeVisible();
}

test("find prospects: searches, checks each website, leaves out yours and poor fits, ranks and adds", async ({ page }) => {
  await start(page);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const asked = await world(page);
  await page.goto("/#/accounts");
  await page.getByRole("button", { name: "Add companies", exact: true }).click();
  await page.getByLabel("CSV text").fill("company,domain\nMine Already,mine.example");
  await page.getByRole("button", { name: "Add 1" }).click();
  await groq(page);
  await page.goto("/#/find");
  await page.getByLabel("Who are you looking for").fill("AV integrators");
  await page.getByRole("button", { name: "Find prospects" }).click();
  const ask = page.getByRole("dialog", { name: /Turn on/ });
  await expect(ask).toContainText("api.gdeltproject.org");
  expect(asked.filter((a) => a.includes("browser_search"))).toHaveLength(0);
  await ask.getByRole("button", { name: "Turn on" }).click();
  const results = page.getByRole("region", { name: "Results" });
  const acme = results.getByRole("row", { name: /^Acme AV/ });
  await expect(acme).toContainText("Dana Reyes", { timeout: 30_000 });
  await expect(acme).toContainText("AV integrators");
  await expect(acme).toContainText("Reno, NV");
  await expect(results.getByRole("row", { name: /^Bolt Sound/ })).toBeVisible();
  await expect(results.getByText(/Party Rent|Mine Already/)).toHaveCount(0);
  expect(asked).not.toContain("mine.example");
  // Leaving the screen doesn't lose the search.
  await page.goto("/#/dashboard");
  await page.goto("/#/find");
  await expect(acme).toBeVisible();
  await page.screenshot({ path: "qa-out/hunt.png" });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await acme.click({ position: { x: 90, y: 10 } });
  await expect(page.getByRole("dialog")).toContainText("Director of Engineering");
  await page.screenshot({ path: "qa-out/hunt-panel.png" });
  await page.getByRole("dialog").getByRole("button", { name: "Add to Prospects" }).click();
  await expect(acme).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({ path: "qa-out/hunt-390.png" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/#/prospects");
  await expect(page.getByRole("row", { name: /^Acme AV/ })).toContainText("Dana Reyes");
  await page.goto("/#/accounts");
  await expect(page.getByRole("row", { name: /^Acme AV/ })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("find without an AI: a chat app's list goes through the same website check", async ({ page }) => {
  await start(page);
  await world(page);
  await page.goto("/#/find");
  await page.getByLabel("Who are you looking for").fill("AV integrators");
  await page.getByLabel("Who are you looking for").press("Enter");
  await page.getByLabel("Paste companies").fill('{"companies":[{"name":"Acme AV","website":"acmeav.example","type":"AV integrators"},{"name":"Made Up Co","website":"madeup.example","type":"AV integrators"}]}');
  const results = page.getByRole("region", { name: "Results" });
  await expect(results.getByRole("row", { name: /^Acme AV/ })).toBeVisible({ timeout: 15_000 });
  await expect(results.getByText("Made Up Co")).toHaveCount(0);
});

test("resellers: school sellers with a contact, one Turn on", async ({ page }) => {
  await start(page);
  await world(page);
  await page.goto("/#/find");
  await page.getByRole("tab", { name: "Resellers" }).click();
  await page.getByRole("button", { name: "Show them" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Turn on" }).click();
  await expect(page.getByRole("row", { name: /^Cable Mart/ })).toContainText("Sam Lee");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.screenshot({ path: "qa-out/resellers.png" });
});
