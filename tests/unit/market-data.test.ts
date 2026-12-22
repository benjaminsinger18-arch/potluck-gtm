import { describe, expect, it } from "vitest";
import { SEGMENTS, parseMarket, shareFor } from "@potluck/core";
import { bucketRange, fetchBase, type SourceContext } from "@potluck/sources";

const st = (fips: string, name: string, o: object) => ({ "State ID": `04000US${fips}`, State: name, ...o });
function fake(rows: (cube: string, u: URL) => unknown) {
  const urls: URL[] = [];
  const f = (async (x: string) => { const u = new URL(String(x)); urls.push(u); return new Response(JSON.stringify(u.host === "api.datausa.io" ? { data: rows(u.searchParams.get("cube")!, u) } : rows(u.host, u))); }) as typeof fetch;
  return { urls, ctx: { fetch: f } as SourceContext };
}
const rows = (cube: string): unknown => ({
  acs_ygo_tenure_5: [st("39", "Ohio", { "Occupied By": "Owner Occupied", "Household Ownership": 600 }), st("39", "Ohio", { "Occupied By": "Renter Occupied", "Household Ownership": 400 }), st("72", "Puerto Rico", { "Occupied By": "Owner Occupied", "Household Ownership": 9 })],
  acs_yg_household_income_5: [["< $10,000", 500], ["$75,000-$99,999", 100], ["$100,000-$124,999", 200], ["$200,000+", 200]].map(([b, n]) => st("39", "Ohio", { "Household Income Bucket": b, "Household Income": n })),
  pums_5: [[10, "Female", 5], [49, "Female", 7], [50, "Female", 11], [80, "Female", 13], [60, "Male", 100]].map(([Age, Gender, n]) => st("39", "Ohio", { Age, Gender, "Total Population": n })),
  county_business_patterns: [st("39", "Ohio", { "Number of Establishments": 42 })],
  acs_ygv_veterans_5: [st("39", "Ohio", { Veterans: 33 })],
  acs_ygt_means_of_transportation_to_work_5: [st("39", "Ohio", { "Transportation Means": "Drove Alone", "Commute Means": 90 }), st("39", "Ohio", { "Transportation Means": "Worked At Home", "Commute Means": 10 })],
}[cube]);
const base = async (t: string) => { const f = fake(rows); return { ...(await fetchBase(parseMarket(t), f.ctx)), urls: f.urls }; };
const total = (b: { rows: { value: number }[] }) => b.rows.reduce((n, r) => n + r.value, 0);

describe("market base", () => {
  it("names exactly one year in every Data USA call, for every segment", async () => {
    for (const s of SEGMENTS) {
      const f = fake(rows);
      await fetchBase(parseMarket(`${s.label} in Ohio`), f.ctx).catch(() => undefined); // the fake state has no teenagers
      expect(f.urls.length, s.id).toBeGreaterThan(0);
      for (const u of f.urls) expect(u.searchParams.get("include")!.match(/Year:\d{4}(?=;|$)/g), s.id).toHaveLength(1);
    }
  });
  it.each([["households in Ohio", 1000], ["homeowners in Ohio", 600], ["renters in Ohio", 400], ["women over 50 in Ohio", 24], ["adults in Ohio", 131], ["veterans in Ohio", 33], ["remote workers in Ohio", 10], ["dentists in Ohio", 42], ["high-income households in Ohio", 200]])("%s = %i", async (t, n) => expect(total(await base(t))).toBe(n));
  it("uses the industry code for businesses", async () => { const b = await base("dentists in Ohio"); expect(b.urls[0]!.searchParams.get("include")).toContain("Industry:621210"); });
  it("counts every business once, not once per industry level", async () => { const b = await base("small businesses in Ohio"); expect(b.urls[0]!.searchParams.get("include")).toContain("Industry:11,21,22,23,31-33,42"); });
  it("multiplies income and ownership, and says it assumed", async () => { const b = await base("homeowners over $100k in Ohio"); expect([total(b), b.assumed]).toEqual([240, true]); });
  it("reads an income without the dollar sign, but not a race", () => {
    expect(parseMarket("households over 250k in Ohio").income).toEqual({ min: 250_000 });
    expect(parseMarket("10k runners in Ohio").income).toBeUndefined();
    expect(parseMarket("women over 50 in Ohio").income).toBeUndefined();
  });
  it("says so when a cutoff is above the top Census bucket", async () => { const b = await base("households over $250k in Ohio"); expect([total(b), b.ignored]).toEqual([200, ["income above $200k"]]); });
  it("marks a survey share cut by age, and names filters it can't apply", async () => {
    expect((await base("gym members over 50 in Ohio")).assumed).toBe(true);
    expect((await base("pet owners over 50 in Ohio")).ignored).toEqual(["age"]);
  });
  it("an unknown segment still gets a base, but no share", async () => { expect(total(await base("xyzzy lovers in Ohio"))).toBe(131); expect(shareFor(parseMarket("xyzzy lovers in Ohio"))).toBeUndefined(); });
  it("other countries: population only, never a US share", async () => {
    const f = fake((h, u) => (h === "api.worldbank.org" ? (u.pathname.endsWith("/country") ? [{}, [{ id: "FRA", name: "France" }]] : [{}, [{ value: null, date: "2026" }, { value: 68, date: "2025" }]]) : []));
    const b = await fetchBase(parseMarket("pet owners in France"), f.ctx);
    expect([total(b), b.year, b.source]).toEqual([68, 2025, "World Bank"]);
    expect(shareFor(parseMarket("pet owners in France"))).toBeUndefined();
  });
  it("sizes a town by its county, or by the state when the county is unknown", async () => {
    const place = (county?: string) => ({ features: [{ properties: { osm_key: "place", type: "city", name: "Dayton", county, state: "Ohio", countrycode: "US" }, geometry: { coordinates: [-84, 39] } }] });
    const go = (county?: string) => fetchBase(parseMarket("households near Dayton, OH"), fake((c) => (c === "photon.komoot.io" ? place(county) : c === "acs_yg_total_population_5" ? [{ "County ID": "05000US39113", County: "Montgomery County, OH", Population: 5 }] : c === "acs_ygo_tenure_5" ? [{ "County ID": "05000US39113", County: "Montgomery County, OH", ...st("39", "Ohio", {}), "Occupied By": "Owner Occupied", "Household Ownership": 77 }] : [])).ctx);
    expect((await go("Montgomery")).area).toBe("Montgomery County, OH");
    expect((await go(undefined)).area).toBe("Ohio");
  });
  it("rejects a place it can't find", async () => { await expect(fetchBase(parseMarket("households near Zzyzxq"), fake((c) => (c === "photon.komoot.io" ? { features: [] } : [])).ctx)).rejects.toThrow("Place not found"); });
  it("reads income buckets", () => { expect([bucketRange("< $10,000"), bucketRange("$100,000-$124,999"), bucketRange("$200,000+")]).toEqual([[0, 10000], [100000, 125000], [200000, Infinity]]); });
});
