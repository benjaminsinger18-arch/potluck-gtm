import { expect, test, type Page, type Route } from "@playwright/test";
import { TEST_PASSPHRASE } from "./fixtures";

const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(body) });
const town = (state: string, lat: number, lon: number) => ({ properties: { osm_key: "place", osm_value: "city", type: "city", name: "Springfield", state, country: "United States", countrycode: "US" }, geometry: { coordinates: [lon, lat] } });
const vet = (id: number, name: string, o = {}) => ({ properties: { osm_type: "N", osm_id: id, osm_key: "amenity", osm_value: "veterinary", name, city: "Springfield", state: "Massachusetts", countrycode: "US", postcode: "01103", street: "Main St", housenumber: String(id), ...o }, geometry: { coordinates: [-72.59 + id / 50, 42.1] } });

async function open(page: Page, route: string) {
  await page.goto("/");
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
  await page.getByLabel("Repeat password").fill(TEST_PASSPHRASE);
  await page.getByRole("button", { name: "Create" }).click();
  const next = page.getByRole("button", { name: /^Next/ }), start = page.getByRole("button", { name: /^Start/ });
  await expect(next).toBeVisible();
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
  const seen = await fakes(page, () => list);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.getByLabel("Business").fill("dentists");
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
  await page.getByRole("button", { name: "Add to Companies" }).click();
  await expect(results.getByLabel("Added")).toHaveCount(4);
  await page.goto("/#/accounts");
  await expect(page.getByText("Same Name", { exact: true })).toHaveCount(2);

  // Leaving and coming back keeps the results; a rerun marks only the new one.
  await page.goto("/#/find");
  await expect(results.getByRole("listitem")).toHaveCount(4);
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
  await fakes(page, () => [vet(1, "A Very Long Veterinary Hospital Name That Goes On And On")]);
  const go = page.getByRole("button", { name: "Find", exact: true }).last();
  await page.getByLabel("Business").fill("vets");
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
  await page.getByLabel("Business").fill("qqqzzz");
  await go.click();
  await expect(page.getByRole("alert")).toContainText("Unknown type");
});

test("market: size, edit the share, copy, hand over to Find", async ({ page }) => {
  await open(page, "market");
  await page.route((u) => u.hostname !== "127.0.0.1", async (r) => {
    const u = new URL(r.request().url());
    if (u.hostname === "api.datausa.io") return json(r, { data: ["Maine:23", "Vermont:50"].flatMap((s) => { const [State, id] = s.split(":"); return ["Owner Occupied", "Renter Occupied"].map((t) => ({ State, "State ID": `04000US${id}`, "Occupied By": t, "Household Ownership": 50_000 })); }) });
    if (u.hostname === "wikimedia.org") return json(r, { items: [] });
    return r.abort();
  });
  await page.getByLabel("Customers and place").fill("pet owners in new england area");
  await page.getByRole("button", { name: "Size it" }).click();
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
  await page.getByLabel("Highest share").fill("5");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(3500); // confetti and dialog gone
  await page.screenshot({ path: "test-results/market-390.png", fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByRole("heading", { name: "Find targets" }).locator("xpath=..").getByRole("button").first().click();
  await expect(page).toHaveURL(/#\/find/);
  await expect(page.getByLabel("Business")).not.toHaveValue("");
});
