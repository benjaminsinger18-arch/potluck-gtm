import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dedupe, getCategory } from "@potluck/core";
import { DEFAULT_FIT, DISCOVERERS, cleanPhone, cleanSite, discover, findPlaces, findersFor, fitOf, independents, mergeTargets, milesBetween, niceName, splitCircle, targetToAccount, type FindQuery, type Place, type SourceContext, type Target } from "@potluck/sources";
import { phoneFrom, robotsBlocks, websiteSource } from "../../packages/sources/src/bridge";
import { enrich, getSource } from "../../packages/sources/src";

const PVD: Place = { label: "Providence, RI", lat: 41.824, lon: -71.4128, city: "Providence", state: "RI", country: "US", big: false };
const q = (cat: string, miles = 25, place = PVD): FindQuery => ({ category: getCategory(cat)!, place, miles });
const by = (id: string) => DISCOVERERS.find((d) => d.id === id)!;
type Call = { url: string; at: number };
type Reply = (url: string, init?: RequestInit) => unknown;
function fake(reply: Reply, signal?: AbortSignal) {
  const calls: Call[] = [];
  const f = (async (u: string, init?: RequestInit) => {
    calls.push({ url: String(u), at: Date.now() });
    const r = reply(String(u), init);
    if (r instanceof Error) throw r;
    if (r instanceof Response) return r;
    return new Response(typeof r === "string" ? r : JSON.stringify(r));
  }) as typeof fetch;
  return { calls, ctx: { fetch: f, ...(signal ? { signal } : {}) } as SourceContext };
}
const hit = (id: number, name: string, lat = 41.825, lon = -71.41, extra = {}) => ({ properties: { osm_type: "N", osm_id: id, osm_key: "amenity", osm_value: "veterinary", name, city: "Providence", state: "Rhode Island", country: "United States", countrycode: "US", postcode: "02903", ...extra }, geometry: { coordinates: [lon, lat] } });
const T = (o: Partial<Target>): Target => ({ id: Math.random().toString(36), name: "X", sources: ["osm"], ...o });

beforeEach(() => { vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] }); });
afterEach(() => { vi.useRealTimers(); });
/** Resolve a promise while skipping its waits. */
async function skip<R>(p: Promise<R>): Promise<R> {
  let done = false;
  const w = p.finally(() => { done = true; });
  w.catch(() => undefined);
  for (let i = 0; i < 400 && !done; i++) await vi.advanceTimersByTimeAsync(250);
  return w;
}

describe("places", () => {
  const feat = (name: string, state: string, cc: string, country: string, o = {}) => ({ properties: { osm_key: "place", osm_value: "city", type: "city", name, state, countrycode: cc, country, ...o }, geometry: { coordinates: [-71, 42] } });
  it("lists US matches first and shows which place was matched", async () => {
    const { ctx } = fake(() => ({ features: [feat("Manchester", "England", "GB", "United Kingdom"), feat("Manchester", "New Hampshire", "US", "United States")] }));
    expect((await skip(findPlaces("Manchester", ctx))).map((p) => p.label)).toEqual(["Manchester, NH", "Manchester, England, United Kingdom"]);
  });
  it("a US ZIP never lands abroad", async () => {
    const { ctx } = fake(() => ({ features: [feat("02-903", "Masovia", "PL", "Poland", { osm_value: "postcode", type: "other" }), feat("02903", "Rhode Island", "US", "United States", { osm_value: "postcode", type: "other", city: "Providence" })] }));
    expect((await skip(findPlaces("02903", ctx))).map((p) => [p.label, p.city])).toEqual([["02903, Providence, RI", "Providence"]]);
  });
  it("marks whole states as too big, returns nothing for a typo", async () => {
    const { ctx } = fake((u) => u.includes("nominatim") ? [] : ({ features: u.includes("zzz") ? [] : [feat("Ohio", "", "US", "United States", { type: "state" })] }));
    expect((await skip(findPlaces("Ohio", ctx)))[0]).toMatchObject({ label: "Ohio, OH", big: true, state: "OH" });
    expect(await skip(findPlaces("zzz", ctx))).toEqual([]);
  });
  it("uses Nominatim when Photon knows nothing", async () => {
    const { ctx } = fake((u) => (u.includes("photon") ? { features: [] } : [{ lat: "41.5", lon: "-71.3", name: "Tiny", category: "place", addresstype: "village", address: { village: "Tiny", state: "Rhode Island", country_code: "us" } }]));
    expect(await skip(findPlaces("Tiny", ctx))).toHaveLength(1);
  });
  it("uses Nominatim when Photon is down", async () => {
    const { ctx } = fake((u) => (u.includes("photon") ? new TypeError("refused") : [{ lat: "41.8", lon: "-71.4", name: "Providence", category: "boundary", addresstype: "city", address: { city: "Providence", state: "Rhode Island", country_code: "us", county: "Providence County" } }]));
    expect((await skip(findPlaces("Providence", ctx)))[0]).toMatchObject({ label: "Providence, RI", city: "Providence", state: "RI", country: "US" });
  });
});

describe("OpenStreetMap", () => {
  it("fills phone and website in one batched lookup, drops places outside the circle", async () => {
    const { ctx, calls } = fake((u) => (u.includes("/reverse") ? { features: [hit(1, "Animal Hospital"), hit(2, "City Vet"), hit(3, "Far Vet", 43.5)] }
      : [{ osm_type: "node", osm_id: 1, address: { road: "Main St", house_number: "5" }, extratags: { "contact:phone": "+1 401-555-0123", website: "https://www.animal.example/x" } }]));
    const r = await skip(by("osm").find(q("vet"), ctx));
    expect(r).toHaveLength(2);
    expect(r[0]).toMatchObject({ id: "N1", phone: "(401) 555-0123", website: "animal.example", address: "5 Main St", state: "RI" });
    expect(calls.filter((c) => c.url.includes("/lookup"))).toHaveLength(1);
  });
  it("splits a full circle, never more than nine map calls, and spaces lookups a second apart", async () => {
    let n = 0;
    const { ctx, calls } = fake((u) => (u.includes("/reverse") ? { features: Array.from({ length: 50 }, () => hit(++n, `Vet ${n}`)) } : []));
    const r = await skip(by("osm").find(q("dentist"), ctx));
    const map = calls.filter((c) => c.url.includes("/reverse")), look = calls.filter((c) => c.url.includes("/lookup"));
    expect(map.length).toBe(9);
    expect(r).toHaveLength(450);
    expect(look).toHaveLength(9);
    for (let i = 1; i < look.length; i++) expect(look[i]!.at - look[i - 1]!.at).toBeGreaterThanOrEqual(1000);
  });
  it("the seven small circles cover the big one", () => {
    const c = { lat: 41.8, lon: -71.4, km: 40 }, parts = splitCircle(c);
    for (let a = 0; a < 360; a += 5) for (const f of [0, 0.3, 0.6, 0.9, 0.99]) {
      const p = { lat: c.lat + (f * 40 * Math.sin((a * Math.PI) / 180)) / 111.32, lon: c.lon + (f * 40 * Math.cos((a * Math.PI) / 180)) / (111.32 * Math.cos((c.lat * Math.PI) / 180)) };
      expect(parts.some((x) => milesBetween(x, p) * 1.609 <= x.km * 1.02), `${a} ${f}`).toBe(true);
    }
  });
  it("falls back to Nominatim search when Photon refuses", async () => {
    const { ctx } = fake((u) => (u.includes("photon") ? new TypeError("refused") : [{ place_id: 9, osm_type: "way", osm_id: 7, name: "Backup Vet", category: "amenity", type: "veterinary", lat: "41.82", lon: "-71.41", address: { state: "Rhode Island", country_code: "us" }, extratags: { phone: "4015550100" } }]));
    expect(await skip(by("osm").find(q("vet"), ctx))).toMatchObject([{ id: "W7", name: "Backup Vet", phone: "(401) 555-0100", state: "RI" }]);
  });
});

describe("registries", () => {
  it("skips closed breweries", async () => {
    const b = (id: string, t: string) => ({ id, name: id, brewery_type: t, address_1: null, city: "Providence", state: "Rhode Island", postal_code: "02903-1", longitude: -71.41, latitude: 41.82, phone: "4015550111", website_url: null });
    const { ctx } = fake(() => [b("open", "micro"), b("gone", "closed"), b("soon", "planning")]);
    expect((await skip(by("brewery").find(q("brewery"), ctx))).map((t) => t.name)).toEqual(["open"]);
  });
  it("reads further pages, three at most", async () => {
    const b = (n: number) => ({ id: `${n}`, name: `Brew ${n}`, brewery_type: "micro", address_1: null, city: "P", state: "RI", postal_code: "02903", longitude: -71.41, latitude: 41.82, phone: null, website_url: null });
    const { ctx, calls } = fake((u) => Array.from({ length: 100 }, (_, i) => b(Number(new URL(u).searchParams.get("page")) * 1000 + i)));
    expect(await skip(by("brewery").find(q("brewery"), ctx))).toHaveLength(300);
    expect(calls).toHaveLength(3);
  });
  it("asks FDIC for active banks and cuts by real distance", async () => {
    const d = (ID: string, LATITUDE: number) => ({ data: { ID, NAME: ID, LATITUDE, LONGITUDE: -71.41 } });
    const { ctx, calls } = fake(() => ({ data: [d("near", 41.9), d("far", 43)] }));
    expect((await skip(by("fdic").find(q("bank"), ctx))).map((t) => t.name)).toEqual(["near"]);
    expect(decodeURIComponent(calls[0]!.url)).toContain("ACTIVE:1");
  });
  it("health results hold the practice address only, never a person or the mailing address", async () => {
    const { ctx, calls } = fake(() => ({ results: [{ number: 1, basic: { organization_name: "SMILE DENTAL LLC", authorized_official_first_name: "JESSICA", authorized_official_last_name: "SECRET" }, addresses: [{ address_purpose: "MAILING", address_1: "PO BOX 9", city: "BOSTON", state: "MA", postal_code: "02101" }, { address_purpose: "LOCATION", address_1: "1 MAIN ST", city: "PROVIDENCE", state: "RI", postal_code: "029030000", telephone_number: "401-555-0100" }] }] }));
    const r = await skip(by("nppes").find(q("dentist"), ctx));
    expect(r).toMatchObject([{ name: "Smile Dental LLC", address: "1 Main St", city: "Providence", zip: "02903", phone: "(401) 555-0100" }]);
    expect(JSON.stringify(r)).not.toMatch(/jessica|secret|po box/i);
    expect(calls[0]!.url).toContain("enumeration_type=NPI-2");
  });
  it("US-only sources stay quiet abroad", async () => {
    const { ctx, calls } = fake(() => ({}));
    for (const [id, c] of [["fdic", "bank"], ["scorecard", "college"], ["usaspending", "vet"], ["nppes", "dentist"], ["propublica", "nonprofit"]] as const) expect(await by(id).find(q(c, 25, { ...PVD, country: "France" }), ctx)).toEqual([]);
    expect(calls).toHaveLength(0);
  });
});

describe("discover", () => {
  const src = (id: string, find: () => Promise<Target[]>, browser = true) => ({ id, label: id, hosts: [], browser, supports: () => true, find });
  it("one broken source never stops the rest; a missing helper is named", async () => {
    const { ctx } = fake(() => ({}));
    const r = await discover(q("vet"), [src("a", async () => [T({ name: "A" })]), src("b", async () => { throw new Error("x"); }), src("c", async () => [], false)], (d) => (d.browser ? ctx : null));
    expect(r.targets.map((t) => t.name)).toEqual(["A"]);
    expect(r.status.map((s) => [s.state, s.count])).toEqual([["ok", 1], ["busy", 0], ["helper", 0]]);
  });
  it("an HTML page with status 200 counts as busy, not as zero results", async () => {
    const { ctx } = fake(() => "<html>busy</html>");
    const r = await skip(discover(q("vet"), findersFor(getCategory("vet")!), () => ctx));
    expect(r.status.map((s) => s.state)).toEqual(["busy", "busy", "busy"]);
  });
  it("tries a busy server three times, then gives up", async () => {
    const { ctx, calls } = fake(() => new Response("", { status: 503 }));
    const r = await skip(discover(q("brewery"), [by("brewery")], () => ctx));
    expect(calls).toHaveLength(3);
    expect(r.status[0]!.state).toBe("busy");
  });
  it("a stop rejects and starts nothing new", async () => {
    const ctl = new AbortController();
    const { ctx, calls } = fake(() => { ctl.abort(); return new Response("", { status: 503 }); }, ctl.signal);
    await expect(skip(discover(q("brewery"), [by("brewery")], () => ctx))).rejects.toThrow("Stopped");
    expect(calls).toHaveLength(1);
  });
  it("gives up on a server that never answers", async () => {
    const f = ((_u: string, i: RequestInit) => new Promise((_ok, no) => i.signal!.addEventListener("abort", () => no(new DOMException("x", "AbortError"))))) as unknown as typeof fetch;
    const r = await skip(discover(q("brewery"), [by("brewery")], () => ({ fetch: f })));
    expect(r.status[0]!.state).toBe("busy");
  });
});

describe("merging", () => {
  const a = T({ id: "N1", name: "Animal Hospital", address: "1 Main St", city: "Warwick", zip: "02886", lat: 41.7, lon: -71.4 });
  const b = T({ id: "N2", name: "Animal Hospital", address: "9 Elm St", city: "Cranston", zip: "02920", lat: 41.78, lon: -71.44 });
  it("keeps same-named businesses in different towns, here and in Companies", () => {
    expect(mergeTargets([[a, b]])).toHaveLength(2);
    const acc = [a, b].map((t) => targetToAccount(t, "Vets"));
    expect(dedupe([], acc)).toHaveLength(2);
    expect(dedupe(dedupe([], acc), acc)).toHaveLength(2);
    const bare = [T({ name: "Animal Hospital", city: "Warwick" }), T({ name: "Animal Hospital", city: "Cranston" })].map((t) => targetToAccount(t, "Vets"));
    expect(dedupe([], bare)).toHaveLength(2);
  });
  it("Companies still joins plain same-named rows", () => {
    expect(dedupe([{ id: "a", name: "Acme", fields: { x: 1 } }, { id: "b", name: "Acme", domain: "acme.com", fields: {} }])).toHaveLength(1);
  });
  it("joins one business listed by two sources and keeps the best of both", () => {
    const m = mergeTargets([[T({ name: "Periodontics Inc.", lat: 41.82, lon: -71.39, miles: 1.2, address: "167 Gano Street", zip: "02906" })], [T({ name: "PERIODONTICS INC", address: "167 Gano St Ste 2", zip: "02906", phone: "(401) 274-2600", sources: ["nppes"] })]]);
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ phone: "(401) 274-2600", miles: 1.2, sources: ["osm", "nppes"] });
  });
  it("keeps two branches that share a website", () => {
    expect(mergeTargets([[T({ name: "VetCo North", website: "vetco.example", lat: 41.7, lon: -71.4, address: "1 A St" }), T({ name: "VetCo South", website: "vetco.example", lat: 41.9, lon: -71.4, address: "2 B St" })]])).toHaveLength(2);
  });
  it("two offices of one practice stay two, in results and in Companies", () => {
    const o = (id: string, address: string) => T({ id, name: "CVS", website: "cvs.example", phone: "(401) 555-0100", address, zip: "02903" });
    const two = mergeTargets([[o("1", "1 Main St"), o("2", "9 Elm St")]]);
    expect(two).toHaveLength(2);
    const acc = two.map((t) => targetToAccount(t, "Pharmacies"));
    expect(new Set(acc.map((a) => a.id)).size).toBe(2);
    expect(dedupe([], acc)).toHaveLength(2);
    expect(dedupe(dedupe([], acc), acc)).toHaveLength(2);
    // A plain imported row with that website still joins.
    expect(dedupe([{ id: "x", name: "CVS", domain: "cvs.example", fields: {} }], [acc[0]!])).toHaveLength(1);
  });
  it("tells St Charles from St James, and survives a missing longitude", () => {
    const c = (address: string) => T({ name: "Cafe", address, zip: "70130" });
    expect(mergeTargets([[c("50 St Charles Ave"), c("50 St James Ave")]])).toHaveLength(2);
    expect(mergeTargets([[c("50 St Charles Ave"), c("50 St Charles Avenue, Suite 4")]])).toHaveLength(1);
    expect(() => targetToAccount(T({ name: "X", lat: 41.8 }), "Cafes")).not.toThrow();
  });
  it("chains aren't independent", () => {
    const l = [T({ id: "1", name: "Solo" }), T({ id: "2", name: "Tagged", brand: "Big" }), ...["3", "4", "5"].map((id) => T({ id, name: "Chain" }))];
    expect([...independents(l)]).toEqual(["1"]);
  });
  it("fit is 0 to 100 and explains itself", () => {
    expect(fitOf(T({ phone: "1", website: "x", miles: 0, sources: ["osm", "nppes"] }), DEFAULT_FIT, 25, true).score).toBe(100);
    expect(fitOf(T({}), DEFAULT_FIT, 25, false)).toEqual({ score: 0, why: [] });
    expect(fitOf(T({ sources: ["osm", "overpass"] }), DEFAULT_FIT, 25, false).score).toBe(0);
    expect(fitOf(T({ phone: "1" }), { phone: 0, website: 0, near: 0, independent: 0, sources: 0 }, 25, true).score).toBe(0);
  });
  it("cleans phones, sites and shouting names", () => {
    expect(["+1 401-555-0123; +1 401-555-9999", "4015550123", "+44 20 7946 0958", "x", "555"].map((x) => cleanPhone(x))).toEqual(["(401) 555-0123", "(401) 555-0123", "+44 20 7946 0958", undefined, undefined]);
    expect(["http://www.Acme.com/a?b", "facebook.com/acme", "not a site", "acme.co.uk", " acme.com, b.com"].map((x) => cleanSite(x))).toEqual(["acme.com", undefined, undefined, "acme.co.uk", "acme.com"]);
    expect(niceName("SMITH & SONS, LLC")).toBe("Smith & Sons, LLC"); expect(niceName("eBay Motors")).toBe("eBay Motors");
  });
});

describe("website scan", () => {
  it("reads robots.txt: longest rule wins, our own group beats *", () => {
    expect(robotsBlocks("User-agent: *\nDisallow: /", "/about")).toBe(true);
    expect(robotsBlocks("User-agent: *\nDisallow: /admin", "/about")).toBe(false);
    expect(robotsBlocks("User-agent: *\nDisallow: /\nAllow: /about", "/about")).toBe(false);
    expect(robotsBlocks("User-agent: googlebot\nDisallow: /", "/")).toBe(false);
    expect(robotsBlocks("User-agent: potluck-gtm\nDisallow:\n\nUser-agent: *\nDisallow: /", "/")).toBe(false);
    expect(robotsBlocks("User-agent: *\nDisallow: /*.pdf$", "/")).toBe(false);
    expect(robotsBlocks("", "/")).toBe(false);
  });
  it("finds the published phone, and keeps role inboxes and hiring", async () => {
    const html = `<a href="tel:+1%20401-555-0123">Call</a> <a href="mailto:info@acme.com">x</a> We're hiring`;
    const urls: string[] = [];
    const f = (async (u: string) => { urls.push(u); return u.endsWith("robots.txt") ? new Response("User-agent: *\nDisallow: /careers") : new Response(html); }) as typeof fetch;
    const r = await websiteSource.run({ id: "a", name: "Acme", domain: "acme.com", fields: {} }, { fetch: f });
    expect(r.fields).toMatchObject({ phone: "(401) 555-0123", site_hiring: true });
    expect(r.lists!.role_emails).toEqual(["info@acme.com"]);
    expect(urls).not.toContain("https://acme.com/careers");
    expect(phoneFrom(`{"telephone": "401.555.0199"}`)).toBe("(401) 555-0199");
    expect(phoneFrom("Call 401-555-0100 today")).toBeUndefined();
  });
  it("reads what they do, LinkedIn, news and the careers page, following the site's own menu", async () => {
    const pages: Record<string, string> = {
      "": `<meta content="Fiber &amp; internet for rural Ohio, since 1998." name="description"><a href="https://www.linkedin.com/company/acme-fiber">in</a>
        <a href="/company/about-us">About</a><a href="https://jobs.example/acme">Careers</a><a href="/news/ring"><b>Acme lights a new 400G ring in Ohio</b></a><a href="/news/x">More</a>`,
      "company/about-us": `<a href="tel:4015550123">Call</a>`,
    };
    const urls: string[] = [];
    const f = (async (u: string) => { const p = new URL(u).pathname.slice(1); urls.push(p); return p in pages ? new Response(pages[p]) : new Response("", { status: 404 }); }) as typeof fetch;
    const r = await websiteSource.run({ id: "a", name: "Acme", domain: "acme.com", fields: {} }, { fetch: f });
    expect(r.fields).toMatchObject({ about: "Fiber & internet for rural Ohio, since 1998.", linkedin: "https://www.linkedin.com/company/acme-fiber", phone: "(401) 555-0123", careers_page: "https://jobs.example/acme" });
    expect(r.lists!.news).toEqual(["Acme lights a new 400G ring in Ohio"]);
    expect(urls).toContain("company/about-us");
    await expect(websiteSource.run({ id: "a", name: "Acme", domain: "acme.com", fields: {} }, { fetch: (async () => { throw new Error("x"); }) as typeof fetch })).rejects.toThrow("did not answer");
  });
});

describe("network footprint", () => {
  it("a source that never answers is given up on, and the rest goes on", async () => {
    const real = AbortSignal.timeout.bind(AbortSignal), spy = vi.spyOn(AbortSignal, "timeout").mockImplementation(() => real(20));
    const f = ((u: string, i: RequestInit) => u.includes("wikidata")
      ? new Promise((_, no) => i.signal!.addEventListener("abort", () => no(new DOMException("x", "AbortError"))))
      : Promise.resolve(new Response('{"Answer":[]}'))) as typeof fetch;
    const r = await enrich([{ id: "a", name: "A", domain: "a.example", fields: {} }], [getSource("wikidata")!, getSource("dns")!], { fetch: f });
    spy.mockRestore();
    expect(r.errors).toEqual([{ account: "A", source: "wikidata", error: "query.wikidata.org took too long" }]);
    expect(r.accounts[0]!.fields.email_provider).toBe("None");
  });
  it("asks three times for any number of companies, and names each new port", async () => {
    const urls: string[] = [];
    const f = (async (u: string) => {
      urls.push(u);
      const data = u.includes("/net?") ? [{ id: 1, website: "https://www.acme.com/x", info_type: "NSP", info_traffic: "", ix_count: 3, fac_count: 2 }]
        : u.includes("speed__gte") ? [{ net_id: 1, speed: 400000, created: "2020-01-01", name: "SIX" }] : [{ net_id: 1, speed: 100000, created: "2026-11-05T00:00:00Z", name: "DE-CIX Dallas: Main" }];
      return new Response(JSON.stringify({ data }));
    }) as typeof fetch;
    const own = Array.from({ length: 60 }, (_, i) => ({ id: `c${i}`, name: `C${i}`, domain: i ? `c${i}.example` : "acme.com", fields: {} }));
    const r = await enrich(own, [getSource("peeringdb")!], { fetch: f });
    expect(urls).toHaveLength(3);
    expect(urls.join()).not.toMatch(/acme|example/);
    expect(r.errors).toEqual([]);
    expect(r.accounts[0]!.fields).toMatchObject({ net_type: "NSP", footprint: 5, max_port_g: 400, new_ports: 1 });
    expect(r.accounts[0]!.lists!.new_ports).toEqual(["100G at DE-CIX Dallas, Nov 2026"]);
    expect(r.accounts[1]).toBe(own[1]); // nothing found: untouched, so it isn't counted as new info
  });
});

it("keeps initials in capitals", () => {
  expect(["CDW LLC", "ST MARY DENTAL", "KFC OF OHIO", "SMITH MFG CO"].map(niceName)).toEqual(["CDW LLC", "St Mary Dental", "KFC Of Ohio", "Smith Mfg Co"]);
});

describe("state and city registers", () => {
  const at = (id: string, city: string, state: string): FindQuery => ({ category: getCategory(id)!, place: { label: city, city, state, lat: 47.6, lon: -122.3, country: "US", big: false }, miles: 10 });
  const asked: string[] = [], run = (rows: unknown, q: FindQuery) => by("registers").find(q, { fetch: (async (u: string) => { asked.push(decodeURIComponent(u)); return new Response(JSON.stringify(rows)); }) as unknown as typeof fetch });
  it("brings the phone and the person in charge, once per license", async () => {
    const r = { contractorlicensenumber: "A1", businessname: "ACME ROOFING LLC", phonenumber: "2065550100", city: "SEATTLE", state: "WA", zip: "98101", primaryprincipalname: "DOE, JANE A." };
    const out = await run([r, r, { ...r, contractorlicensenumber: "B2", primaryprincipalname: "ACME HOLDINGS LLC" }], at("roofer", "Seattle", "WA"));
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ name: "Acme Roofing LLC", phone: "(206) 555-0100", extra: { fields: { contact: "Jane Doe", contact_title: "Principal" } } });
    expect(out[1]!.extra).toBeUndefined();
    expect(asked.at(-1)).toContain("like '%ROOF%'");
  });
  it("a quote in a town's name can't change the question", async () => {
    await run([], at("roofer", "O'Brien' OR 1=1 --", "WA"));
    expect(asked.at(-1)).toContain("upper(city)='O''BRIEN'' OR 1=1 --'");
  });
  it("asks nothing where no register fits", async () => {
    const n = asked.length;
    expect(await run([], at("roofer", "Boise", "ID"))).toEqual([]); expect(await run([], at("childcare", "Seattle", "WA"))).toEqual([]);
    expect(asked).toHaveLength(n);
  });
});
