import { expect, test, type Page, type Route } from "@playwright/test";
import { TEST_PASSPHRASE } from "./fixtures";

const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(body) });
const town = (state: string, lat: number, lon: number) => ({ properties: { osm_key: "place", osm_value: "city", type: "city", name: "Springfield", state, country: "United States", countrycode: "US" }, geometry: { coordinates: [lon, lat] } });
const vet = (id: number, name: string, o = {}) => ({ properties: { osm_type: "N", osm_id: id, osm_key: "amenity", osm_value: "veterinary", name, city: "Springfield", state: "Massachusetts", countrycode: "US", postcode: "01103", street: "Main St", housenumber: String(id), ...o }, geometry: { coordinates: [-72.59 + id / 50, 42.1] } });

async function open(page: Page, route: string, sellTo?: RegExp) {
  await page.goto("/");
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
  await page.getByLabel("Repeat password").fill(TEST_PASSPHRASE);
  await page.getByRole("button", { name: "Create" }).click();
  const next = page.getByRole("button", { name: /^Next/ }), start = page.getByRole("button", { name: /^Start/ });
  await expect(next).toBeVisible();
  if (sellTo) await page.getByRole("radio", { name: sellTo }).click();
  for (let i = 0; i < 10 && !(await start.isVisible()); i++) await next.click();
  await start.click();
  await page.getByRole("button", { name: "Close tour" }).click();
  await page.goto(`/#/${route}`);
}

/** Fake answers for every host; anything unexpected fails the test. */
async function fakes(page: Page, vets: () => unknown[]) {
  const seen: string[] = [];
  await page.route((u) => u.hostname !== "127.0.0.1" || u.port === "4777", async (r) => {
    const u = r.request().url();
    if (u.includes(":4777")) return r.abort();
    seen.push(u);
    if (u.includes("photon.komoot.io/api")) return json(r, { features: [town("Massachusetts", 42.1, -72.59), town("Illinois", 39.8, -89.65)] });
    if (u.includes("photon.komoot.io/reverse")) return json(r, { features: vets() });
    if (u.includes("nominatim")) return json(r, [{ osm_type: "node", osm_id: 1, address: {}, extratags: { phone: "+1 413-555-0101", website: "https://one.example" } }]);
    if (u.includes("overpass")) return json(r, {}, 504);
    if (u.includes("usaspending")) return json(r, { results: [] });
    throw new Error(`Unexpected request: ${u}`);
  });
  return seen;
}

test("find: turn on, search, pick a place, filter, add, save, rerun marks new", async ({ page }) => {
  let list = [vet(1, "One Vet"), vet(2, "Two Vet"), vet(3, "Same Name"), vet(4, "Same Name", { city: "Chicopee", postcode: "01020" })];
  await open(page, "find");
  await page.getByRole("tab", { name: "Local businesses" }).click();
  const seen = await fakes(page, () => list);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.getByLabel("Business", { exact: true }).fill("dentists");
  await page.getByLabel("Near").fill("Springfield");
  await page.getByRole("button", { name: "Find", exact: true }).last().click();
  const ask = page.getByRole("dialog", { name: "Turn on free sources?" });
  await expect(ask).toContainText("photon.komoot.io");
  expect(seen).toEqual([]);
  await ask.getByRole("button", { name: "Turn on" }).click();

  const results = page.getByRole("region", { name: "Results" });
  await expect(results.getByRole("checkbox", { name: "One Vet" })).toBeVisible({ timeout: 15_000 });
  await expect(results.getByRole("combobox", { name: "Place" })).toHaveValue("Springfield, MA");
  await expect(results.getByRole("button", { name: /^OpenStreetMap 4/ })).toBeVisible();
  await expect(results.getByText("needs helper").first()).toBeVisible();
  await expect(results.getByText("busy").first()).toBeVisible({ timeout: 45_000 });
  await expect(results.getByRole("link", { name: "OpenStreetMap contributors" })).toBeVisible();

  await page.waitForTimeout(3500); // confetti and dialog gone
  await page.screenshot({ path: "test-results/find.png" });
  await results.getByRole("button", { name: /^Phone/ }).click();
  await expect(results.getByRole("listitem")).toHaveCount(1);
  await results.getByRole("button", { name: /^Phone/ }).click();
  await expect(results.getByRole("listitem")).toHaveCount(4);

  await results.getByRole("button", { name: "Save", exact: true }).click();
  await results.getByRole("checkbox", { name: /^All/ }).check();
  await page.getByRole("button", { name: "Add to Prospects" }).click();
  // What you already have is never offered again.
  await expect(results.getByRole("listitem")).toHaveCount(0);
  await expect(results.getByText("Nothing new")).toBeVisible();
  await page.goto("/#/prospects");
  await expect(page.getByText("Same Name", { exact: true })).toHaveCount(2);

  // Leaving and coming back keeps the results; a rerun marks only the new one.
  await page.goto("/#/find");
  await expect(results.getByText("Nothing new")).toBeVisible();
  list = [...list, vet(5, "Five Vet")];
  await page.clock.setSystemTime(Date.now() + 25 * 3600_000); // answers are kept for a day
  await page.getByRole("list", { name: "Saved searches" }).getByRole("button").first().click();
  await expect(results.getByRole("checkbox", { name: "Five Vet" })).toBeVisible({ timeout: 15_000 });
  await expect(results.getByRole("button", { name: /^New 1/ })).toBeVisible();
  await page.getByRole("button", { name: /^Delete dentists/i }).click();
  await expect(page.getByRole("list", { name: "Saved searches" })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("find: unknown type, missing place, and 390 px without sideways scroll", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "find");
  await page.getByRole("tab", { name: "Local businesses" }).click();
  await fakes(page, () => [vet(1, "A Very Long Veterinary Hospital Name That Goes On And On")]);
  const go = page.getByRole("main").getByRole("button", { name: "Find", exact: true }).last();
  await page.getByLabel("Business", { exact: true }).fill("vets");
  await go.click();
  await expect(page.getByRole("alert")).toHaveText("Add a town or ZIP");
  await page.getByLabel("Near").fill("Springfield");
  await go.click();
  await page.getByRole("button", { name: "Turn on" }).click();
  await expect(page.getByRole("checkbox", { name: /^A Very Long/ })).toBeVisible({ timeout: 15_000 });
  await page.getByRole("checkbox", { name: /^A Very Long/ }).check();
  await page.waitForTimeout(3500); // confetti and dialog gone
  await page.screenshot({ path: "test-results/find-390.png", fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByLabel("Business", { exact: true }).fill("qqqzzz");
  await go.click();
  await expect(page.getByRole("alert")).toContainText("Unknown type");
});

test("market: size, edit the share, copy, hand over to Find", async ({ page }) => {
  await open(page, "market");
  await page.route((u) => u.hostname !== "127.0.0.1", async (r) => {
    const u = new URL(r.request().url());
    if (u.hostname === "api.datausa.io") return json(r, { data: ["Maine:23", "Vermont:50"].flatMap((s) => { const [State, id] = s.split(":"); return ["Owner Occupied", "Renter Occupied"].map((t) => ({ State, "State ID": `04000US${id}`, "Occupied By": t, "Household Ownership": 50_000 })); }) });
    return r.abort();
  });
  await page.getByLabel("Customers and place").fill("pet owners in new england area");
  await page.getByRole("button", { name: "Count them" }).click();
  await page.getByRole("button", { name: "Turn on" }).click();
  const size = page.getByTestId("market-size");
  await expect(size).toContainText("–", { timeout: 15_000 });
  await expect(page.getByText("200,000")).toBeVisible();
  await expect(page.getByRole("link", { name: /^AVMA/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Reach them" }).locator("xpath=../..").getByRole("listitem")).toHaveCount(3);
  await page.waitForTimeout(3500); // confetti and dialog gone
  await page.screenshot({ path: "test-results/market.png", fullPage: true });
  await page.getByLabel("Lowest share").fill("10");
  await page.getByLabel("Highest share").fill("10");
  await expect(size).toHaveText("20,000");
  await expect(page.getByText("Your estimate")).toBeVisible();
  // a reload keeps the question, the answer and the share you typed
  await page.waitForTimeout(1000);
  await page.reload();
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
  await page.getByRole("button", { name: "Unlock" }).click();
  await page.goto("/#/market");
  await expect(page.getByLabel("Customers and place")).toHaveValue("pet owners in new england area");
  await expect(size).toHaveText("20,000");
  await expect(page.getByLabel("Lowest share")).toHaveValue("10");
  await page.getByLabel("Highest share").fill("5");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(3500); // confetti and dialog gone
  await page.screenshot({ path: "test-results/market-390.png", fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByRole("heading", { name: "Find targets" }).locator("xpath=..").getByRole("button").first().click();
  await expect(page).toHaveURL(/#\/find/);
  await expect(page.getByLabel("Business", { exact: true })).not.toHaveValue("");
});

test("market: any wording with a free AI, web search upgrades the first answer", async ({ page }) => {
  await open(page, "market");
  let release = () => {};
  const held = new Promise<void>((r) => { release = r; });
  const chat = (content: unknown, tools?: unknown) => ({ choices: [{ message: { content: JSON.stringify(content), ...(tools ? { executed_tools: tools } : {}) } }] });
  await page.route((u) => u.hostname !== "127.0.0.1", async (r) => {
    const u = new URL(r.request().url());
    const cube = u.searchParams.get("cube");
    if (cube === "acs_yg_total_population_5") return json(r, { data: [{ "County ID": "05000US48201", County: "Harris County, TX", Population: 1_000_000 }] });
    if (cube === "pums_5") return json(r, { data: [{ State: "Texas", "State ID": "04000US48", Age: 30, "Total Population": 100 }] });
    if (u.hostname !== "api.groq.com") return r.abort();
    if (u.pathname.endsWith("/models")) return json(r, { data: [{ id: "openai/gpt-oss-120b" }] });
    const body = r.request().postDataJSON() as { tools?: unknown; messages: { content: string }[] };
    if (body.tools) {
      await held;
      const list = body.messages.some((m) => m.content.startsWith("Find where"));
      if (!list) return r.fulfill({ status: 429, headers: { "access-control-allow-origin": "*" }, contentType: "application/json", body: JSON.stringify({ error: { message: "Rate limit reached on tokens per day (TPD). Please try again in 2h30m0s." } }) });
      return json(r, chat([{ name: "Guitar Houston", why: "Monthly meetings", first: "Offer to sponsor open mic on March 6", url: "https://guitarhouston.example/" }], [{ type: "browser_search", output: "Guitar Houston meets monthly https://guitarhouston.example/" }]));
    }
    if (body.messages.at(-1)!.content.includes("asdf")) return json(r, chat({ who: "" }));
    return json(r, chat({ who: "guitar players", of: "people", extra: "play guitar", where: { type: "counties", label: "Houston", counties: ["Harris, TX"], city: "Houston, TX" }, share: [6, 8], ways: [{ name: "Guitar teachers", why: "Trusted", first: "Offer their students a deal" }] }));
  });
  await page.getByLabel("Customers and place").fill("houston folks who shred guitar");
  await page.getByRole("button", { name: "Count them" }).click();
  await page.getByRole("button", { name: "Turn on" }).click();
  await page.getByLabel("Groq key").fill("gsk_test_only");
  await page.getByRole("button", { name: "Connect" }).click();
  const size = page.getByTestId("market-size");
  await expect(size).toHaveText(/60,000 – 80,000/, { timeout: 15_000 });
  await expect(page.getByText("AI guess")).toBeVisible();
  await expect(page.getByText("Guitar teachers")).toBeVisible();
  await expect(page.getByText("Checking the web")).toBeVisible();
  release();
  await expect(page.getByRole("link", { name: /Guitar Houston/ })).toHaveAttribute("href", "https://guitarhouston.example/");
  await expect(page.getByText("Offer to sponsor open mic", { exact: true })).toBeVisible();
  await expect(page.getByText("Checking the web")).toBeHidden({ timeout: 15_000 }); // the map lookup retries first
  await expect(size).toHaveText(/60,000 – 80,000/);
  await page.getByLabel("Customers and place").fill("asdfghjkl");
  await page.getByRole("button", { name: "Count them" }).click();
  await expect(page.getByRole("alert")).toContainText("Who are they?");
});

test("market: used-up free AI says how long to wait, and the count still shows", async ({ page }) => {
  await open(page, "market");
  await page.route((u) => u.hostname !== "127.0.0.1", async (r) => {
    const u = new URL(r.request().url());
    if (u.searchParams.get("cube") === "pums_5") return json(r, { data: [{ State: "Texas", "State ID": "04000US48", Age: 30, "Total Population": 5_000_000 }] });
    if (u.hostname !== "api.groq.com") return r.abort();
    if (u.pathname.endsWith("/models")) return json(r, { data: [{ id: "openai/gpt-oss-120b" }] });
    return r.fulfill({ status: 429, headers: { "access-control-allow-origin": "*" }, contentType: "application/json", body: JSON.stringify({ error: { message: "Rate limit reached on tokens per day (TPD). Please try again in 6m49.5s." } }) });
  });
  await page.getByLabel("Customers and place").fill("piano players in Texas");
  await page.getByRole("button", { name: "Count them" }).click();
  await page.getByRole("button", { name: "Turn on" }).click();
  await page.getByLabel("Groq key").fill("gsk_test_only");
  await page.getByRole("button", { name: "Connect" }).click();
  await expect(page.getByRole("alert")).toHaveText("Free AI is used up. Try again in 7 min");
  await expect(page.getByTestId("market-size")).toHaveText("5M");
});

test("networks: no place needed, filters, yours set apart, fill in, add, busy server", async ({ page }) => {
  const net = (id: number, o = {}) => ({ id, org_id: id, name: `Net ${id}`, asn: 64500 + id, website: `https://net${id}.example`, info_type: "Cable/DSL/ISP", info_traffic: "", info_prefixes4: 40, ix_count: 4, fac_count: 4, ...o });
  const org = (id: number, name: string, state: string) => ({ id, name, website: "", city: "Town", state });
  const orgs = [org(1, "Alpha Fiber", "CA"), org(2, "Beta Carrier", "NY"), org(3, "Gamma University", "CA"), org(4, "Delta Broadband", "TX")];
  const nets = [net(1), net(2, { info_type: "NSP" }), net(3, { info_type: "Educational/Research" }), net(4)];
  let down = 429;
  const seen: string[] = [], errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await open(page, "accounts", /Telecom, ISPs/);
  await page.route((u) => u.hostname !== "127.0.0.1", async (r) => {
    const u = new URL(r.request().url());
    seen.push(u.href);
    if (u.hostname !== "www.peeringdb.com") return r.abort();
    if (down) return json(r, { message: "Request was throttled. Expected available in 52 minutes. Authenticate" }, down);
    const what = u.pathname.split("/").pop();
    return json(r, { data: what === "net" ? nets : what === "org" ? orgs : what === "fac" ? [{ org_id: 9, org_name: "Colo Barn", website: "", city: "Reno", state: "NV" }] : u.search.includes("speed__gte") ? [{ net_id: 2, speed: 400000, created: "2020-01-01" }] : [{ net_id: 1, speed: 100000, created: "2026-12-01" }] });
  });
  await page.getByRole("button", { name: /^(Add companies|Add)$/ }).first().click();
  await page.getByLabel("CSV text").fill("company\nDelta Broadband Inc\nNot A Network");
  await page.getByRole("button", { name: "Add 2" }).click();

  await page.goto("/#/find");
  await page.getByRole("tab", { name: "Networks" }).click();
  await page.getByRole("button", { name: "Show them" }).click();
  expect(seen).toEqual([]);
  await page.getByRole("dialog").getByRole("button", { name: "Turn on" }).click();
  await expect(page.getByText("PeeringDB's hourly limit. Try again in 52 min")).toBeVisible();
  expect(seen).toHaveLength(5);
  down = 500;
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByText("No answer", { exact: true })).toBeVisible();
  down = 0;
  await page.getByRole("button", { name: "Retry" }).click();
  const results = page.getByRole("region", { name: "Results" });
  await expect(results.getByRole("heading")).toHaveText("4 companies");
  await expect(results.getByRole("listitem").first()).toContainText("Alpha Fiber");
  await expect(results.getByText("Delta Broadband")).toHaveCount(0);
  expect(seen.join()).not.toMatch(/delta|not.a.network/i);

  await page.getByLabel("State").selectOption("CA");
  await expect(results.getByRole("listitem")).toHaveCount(2);
  await page.getByRole("button", { name: /^Universities 1/ }).click();
  await expect(results.getByRole("listitem")).toHaveCount(1);
  await page.getByLabel("Search networks").fill("zzz");
  await page.getByRole("button", { name: "Clear filters" }).click();
  await page.getByLabel("Search networks").fill("AS64502");
  await expect(results.getByRole("listitem")).toHaveCount(1);
  await expect(results.getByRole("listitem")).toContainText("Beta Carrier");
  await page.getByLabel("Search networks").fill("");
  await page.getByRole("button", { name: /^400G 1/ }).click();
  // A click anywhere on a row opens it; the tick box only ticks.
  await results.getByRole("listitem").first().click({ position: { x: 500, y: 20 } });
  const panel = page.getByRole("dialog", { name: "Beta Carrier" });
  await expect(panel.getByText("400G", { exact: true }).first()).toBeVisible();
  await page.waitForTimeout(700);
  await page.screenshot({ path: "qa-out/find-panel.png" });
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await results.getByRole("checkbox", { name: "Beta Carrier" }).check();
  await expect(panel).toHaveCount(0);
  await results.getByRole("checkbox", { name: "Beta Carrier" }).uncheck();
  await results.getByRole("button", { name: "Open Beta Carrier" }).press("Enter");
  await panel.getByRole("button", { name: "Add to Prospects" }).click();
  await expect(panel).toHaveCount(0);
  await expect(results.getByRole("listitem")).toHaveCount(0);
  await page.getByRole("button", { name: /^400G/ }).click();
  await expect(page.getByRole("button", { name: /^Already yours/ })).toHaveCount(0);
  await expect(results.getByRole("listitem")).toHaveCount(3);
  await expect(results.getByText(/Beta Carrier|Delta Broadband/)).toHaveCount(0);

  await page.getByRole("button", { name: "Fill in 1 of yours" }).click();
  await expect(page.getByRole("button", { name: /^Fill in/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Rank Companies this way" })).toHaveCount(0); // this pack already does

  // Find follows the user's own rules.
  await page.goto("/#/scoring");
  await page.getByRole("button", { name: "Import / export" }).click();
  await page.getByLabel("Ranking rules JSON").fill(JSON.stringify({ name: "Mine", tiers: { A: 20, B: 10 }, overrides: [], rules: [{ id: "nv", label: "In Nevada", field: "state", op: "eq", value: "NV", points: 30 }] }));
  await page.getByRole("button", { name: "Load", exact: true }).click();
  await expect(page.getByLabel("Rule name")).toHaveCount(1);
  await page.goto("/#/find");
  await expect(page.getByRole("button", { name: "Rank Companies this way" })).toBeVisible(); // your own rules now
  await expect(results.getByRole("listitem").first()).toContainText("Colo Barn");
  await expect(results.getByRole("listitem").first()).toContainText(/9\d|8\d/);
  await expect(results.getByText(/Beta Carrier|Delta Broadband/)).toHaveCount(0);

  // A new customer is left out too.
  await page.goto("/#/lookalike");
  await page.getByLabel("Customer domains").fill("net1.example");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.goto("/#/find");
  await expect(results.getByText("Colo Barn")).toBeVisible();
  await expect(results.getByText("Alpha Fiber")).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  // Found ones are prospects, not companies of yours, until you win them.
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/#/accounts");
  await expect(page.getByText("net4.example").first()).toBeVisible();
  await expect(page.getByRole("row", { name: /^Beta Carrier/ })).toHaveCount(0);
  await page.goto("/#/prospects");
  await expect(page.getByRole("row", { name: /^Delta Broadband/ })).toHaveCount(0);
  // The website opens in a new tab; the rest of the row opens the panel.
  await page.context().route("https://net2.example/**", (r) => r.fulfill({ status: 200, contentType: "text/html", body: "ok" }));
  const site = page.getByRole("row", { name: /^Beta Carrier/ }).getByRole("link", { name: "net2.example" });
  const [tab] = await Promise.all([page.waitForEvent("popup"), site.click()]);
  expect(tab.url()).toBe("https://net2.example/");
  await tab.close();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.screenshot({ path: "qa-out/prospects-list.png" });
  await page.getByRole("row", { name: /^Beta Carrier/ }).click({ position: { x: 20, y: 20 } });
  await page.waitForTimeout(700);
  await page.screenshot({ path: "qa-out/prospects.png" });
  await page.getByRole("button", { name: "Mark as customer" }).click();
  await expect(page.getByText("No prospects yet")).toBeVisible();
  await page.goto("/#/accounts");
  await expect(page.getByRole("row", { name: /^Beta Carrier.*customer/ })).toBeVisible();
  expect(errors).toEqual([]);
});

test("API key box is hidden but is not a password box, so browsers don't fill or save it", async ({ page }) => {
  await open(page, "settings");
  await page.getByRole("button", { name: "AI", exact: true }).first().click();
  await page.getByRole("radio", { name: /^Groq/ }).click();
  const key = page.getByLabel("API key");
  await expect(key).toHaveAttribute("type", "text");
  expect(await key.evaluate((e) => getComputedStyle(e).getPropertyValue("-webkit-text-security"))).toBe("disc");
  await expect(page.locator("input[type=password]")).toHaveCount(0);
});

test("look up on Ranking: PeeringDB fills in your networks after one Turn on", async ({ page }) => {
  await open(page, "accounts", /Telecom, ISPs/);
  await page.route((u) => u.hostname !== "127.0.0.1", async (r) => {
    const what = new URL(r.request().url()).pathname.split("/").pop();
    return json(r, { data: what === "net" ? [{ id: 1, org_id: 1, name: "Alpha", asn: 64501, website: "https://alpha.example", info_type: "NSP", info_traffic: "", info_prefixes4: 40, ix_count: 4, fac_count: 4 }] : what === "org" ? [{ id: 1, name: "Alpha Fiber", website: "", city: "Reno", state: "NV" }] : [] });
  });
  await page.getByRole("button", { name: "Add companies", exact: true }).click();
  await page.getByLabel("CSV text").fill("company\nAlpha Fiber Inc\nBakery");
  await page.getByRole("button", { name: "Add 2" }).click();
  await page.goto("/#/find");
  await page.getByRole("tab", { name: "Networks" }).click();
  await page.getByRole("button", { name: "Show them" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Turn on" }).click();
  await expect(page.getByRole("row", { name: /^Alpha|No matches/ }).or(page.getByText("No matches")).first()).toBeVisible();
  await page.goto("/#/settings");
  await page.getByRole("button", { name: "Data sources" }).or(page.getByRole("tab", { name: "Data sources" })).first().click();
  await page.getByRole("switch", { name: "US networks" }).click();
  await page.goto("/#/scoring");
  await expect(page.getByText("2 to go")).toBeVisible();
  await page.getByRole("button", { name: "Check PeeringDB" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Turn on" }).click();
  await expect(page.getByText("1 to go")).toBeVisible();
  await expect(page.getByText("1 hit", { exact: true }).first()).toBeVisible();
});

test("market: a place Potluck doesn't know is said out loud, not just counted as the US", async ({ page }) => {
  await open(page, "market");
  await page.route((u) => u.hostname !== "127.0.0.1", (r) => {
    const u = new URL(r.request().url());
    return u.searchParams.get("cube") === "pums_5" ? json(r, { data: [{ State: "Texas", "State ID": "04000US48", Age: 30, "Total Population": 5_000_000 }] }) : r.abort();
  });
  await page.getByLabel("Customers and place").fill("atlantis adults");
  await page.getByRole("button", { name: "Count them" }).click();
  await page.getByRole("button", { name: "Turn on" }).click();
  await expect(page.getByTestId("market-size")).toBeVisible();
  await expect(page.getByText(/Potluck didn.t know “atlantis/)).toBeVisible();
  await page.getByLabel("Customers and place").fill("adults in Texas");
  await page.getByRole("button", { name: "Count them" }).click();
  await expect(page.getByText("Potluck didn't know")).toHaveCount(0);

  // A group it doesn't know: says it counted everyone, and what to do.
  await page.getByLabel("Customers and place").fill("zorbers in Texas");
  await page.getByRole("button", { name: "Count them" }).click();
  await expect(page.getByText("Potluck didn't know “zorbers”, so this is everyone.")).toBeVisible();
  await page.getByLabel("Lowest share").fill("2");
  await page.getByLabel("Highest share").fill("2");
  await expect(page.getByTestId("market-size")).toHaveText("100,000");
  await expect(page.getByText("Potluck didn't know")).toHaveCount(0);

  // From one state on Market, Find asks for a town in it.
  await page.route((u) => u.searchParams.get("cube") === "acs_yg_housing_tenure_race_5" || u.hostname === "api.datausa.io", (r) => json(r, { data: ["Owner Occupied", "Renter Occupied"].map((t) => ({ State: "Texas", "State ID": "04000US48", "Occupied By": t, "Household Ownership": 100_000 })) }));
  await page.getByLabel("Customers and place").fill("pet owners in Texas");
  await page.getByRole("button", { name: "Count them" }).click();
  await page.getByRole("heading", { name: "Find targets" }).locator("xpath=..").getByRole("button").first().click();
  await expect(page.getByPlaceholder("Town in Texas")).toBeFocused();
});
