import type { SourceContext } from "../types";
import { cachedJson } from "../types";
import type { Discoverer, Target } from "./types";
import { box, cleanPhone, cleanSite, near, niceName, withRetry } from "./util";

const inUS = (q: { place: { country: string } }) => q.place.country === "US";
const list = <T>(v: T[] | undefined): T[] => { if (!Array.isArray(v)) throw new Error("Unexpected answer"); return v; };
const within = (ts: Target[], q: Parameters<Discoverer["find"]>[0]) => ts.flatMap((t) => near(t, q.place, q.miles) ?? []);
const def = (o: Partial<Target>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== "")) as Partial<Target>;

/** Up to three pages, stopping at the first short one. */
async function pages<T>(size: number, get: (page: number) => Promise<T[]>): Promise<T[]> {
  const out: T[] = [];
  for (let p = 0; p < 3; p++) { const rows = await get(p); out.push(...rows); if (rows.length < size) break; }
  return out;
}

type Brew = { id: string; name: string; brewery_type: string; address_1: string | null; city: string; state: string; postal_code: string; longitude: number | null; latitude: number | null; phone: string | null; website_url: string | null };
export const breweryFinder: Discoverer = {
  id: "brewery", label: "Open Brewery DB", hosts: ["api.openbrewerydb.org"], browser: true,
  supports: (c) => c.special === "brewery",
  async find(q, ctx) {
    const j = await pages(100, async (p) => list((await cachedJson(withRetry(ctx), `https://api.openbrewerydb.org/v1/breweries?by_dist=${q.place.lat.toFixed(4)},${q.place.lon.toFixed(4)}&per_page=100&page=${p + 1}`)) as Brew[]));
    return within(j.filter((b) => !["closed", "planning"].includes(b.brewery_type)).map((b) => ({
      id: `brew-${b.id}`, name: b.name, sources: ["brewery"],
      ...def({ phone: cleanPhone(b.phone), website: cleanSite(b.website_url), address: b.address_1 ?? undefined, city: b.city, zip: b.postal_code?.slice(0, 5), lat: b.latitude === null ? undefined : Number(b.latitude), lon: b.longitude === null ? undefined : Number(b.longitude) }),
    })), q);
  },
};

type Fdic = { data?: { data: { ID: string; NAME: string; WEBADDR?: string; CITY?: string; STALP?: string; ADDRESS?: string; ZIP?: string; LATITUDE?: number; LONGITUDE?: number } }[] };
export const bankFinder: Discoverer = {
  id: "fdic", label: "FDIC banks", hosts: ["api.fdic.gov"], browser: true,
  supports: (c) => c.special === "bank",
  async find(q, ctx) {
    if (!inUS(q)) return [];
    const b = box(q.place, q.miles);
    // FDIC ranges ignore decimals (checked 2026-12-22), so ask for whole degrees around the box; `within` does the real cut.
    const f = `ACTIVE:1 AND LATITUDE:[${Math.floor(b.south) - 1} TO ${Math.ceil(b.north) + 1}] AND LONGITUDE:[${Math.floor(b.west) - 1} TO ${Math.ceil(b.east) + 1}]`;
    const j = (await cachedJson(withRetry(ctx), `https://api.fdic.gov/banks/institutions?filters=${encodeURIComponent(f)}&fields=NAME,WEBADDR,CITY,STALP,ADDRESS,ZIP,LATITUDE,LONGITUDE&limit=2000`)) as Fdic | null;
    return within(list(j?.data).map(({ data: d }) => ({ id: `fdic-${d.ID}`, name: d.NAME, sources: ["fdic"], ...def({ website: cleanSite(d.WEBADDR), address: d.ADDRESS, city: d.CITY, state: d.STALP, zip: d.ZIP, lat: d.LATITUDE, lon: d.LONGITUDE }) })), q);
  },
};

type School = { id: number; "school.name": string; "school.school_url": string | null; "school.city": string; "school.state": string; "school.zip": string; "location.lat": number | null; "location.lon": number | null };
export const collegeFinder: Discoverer = {
  id: "scorecard", label: "College Scorecard", hosts: ["api.data.gov"], browser: true,
  supports: (c) => c.special === "college",
  async find(q, ctx) {
    if (!inUS(q)) return [];
    const b = box(q.place, q.miles);
    const j = await pages(100, async (p) => list(((await cachedJson(withRetry(ctx), `https://api.data.gov/ed/collegescorecard/v1/schools?api_key=DEMO_KEY&school.operating=1&location.lat__range=${b.south}..${b.north}&location.lon__range=${b.west}..${b.east}&per_page=100&page=${p}&fields=id,school.name,school.school_url,school.city,school.state,school.zip,location.lat,location.lon`)) as { results?: School[] } | null)?.results));
    return within(j.map((s) => ({ id: `college-${s.id}`, name: s["school.name"], sources: ["scorecard"], ...def({ website: cleanSite(s["school.school_url"]), city: s["school.city"], state: s["school.state"], zip: s["school.zip"]?.slice(0, 5), lat: s["location.lat"] ?? undefined, lon: s["location.lon"] ?? undefined }) })), q);
  },
};

type Award = { results?: { "Recipient Name": string; "Recipient Location"?: { address_line1?: string; city_name?: string; state_code?: string; zip5?: string } }[] };
/** Businesses in the same city that won federal contracts in the last three years. */
export const contractorFinder: Discoverer = {
  id: "usaspending", label: "Federal contractors", hosts: ["api.usaspending.gov"], browser: true,
  supports: (c) => c.naics?.length === 6 && !c.special,
  async find(q, raw) {
    const { city, state } = q.place;
    if (!inUS(q) || !city || !state) return [];
    const ctx = withRetry(raw);
    const day = (years: number) => { const d = new Date(); d.setFullYear(d.getFullYear() - years); return d.toISOString().slice(0, 10); };
    const body = (page: number) => JSON.stringify({ page,
      filters: { naics_codes: [q.category.naics], award_type_codes: ["A", "B", "C", "D"], recipient_locations: [{ country: "USA", state, city: city.toUpperCase() }], time_period: [{ start_date: day(3), end_date: day(0) }] },
      fields: ["Recipient Name", "Recipient Location"], limit: 100,
    });
    // The shared cache keys on the URL, and here the question is in the body, so make the key ourselves.
    const key = `src:usaspending:${q.category.naics}:${q.place.state}:${q.place.city}`;
    let j = (await ctx.cache?.get(key)) as Award["results"];
    if (!j) {
      j = await pages(100, async (p) => {
        const res = await ctx.fetch("https://api.usaspending.gov/api/v2/search/spending_by_award/", { method: "POST", headers: { "content-type": "application/json" }, body: body(p + 1), signal: ctx.signal });
        if (!res.ok) throw new Error(`api.usaspending.gov returned ${res.status}`);
        return list(((await res.json()) as Award).results);
      });
      await ctx.cache?.set(key, j);
    }
    const seen = new Map<string, Target>();
    for (const r of j) {
      const l = r["Recipient Location"] ?? {}, name = niceName(r["Recipient Name"]);
      if (/^(redacted|miscellaneous)/i.test(name)) continue;
      const id = `usa-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
      if (!seen.has(id)) seen.set(id, { id, name, sources: ["usaspending"], ...def({ address: l.address_line1 ? niceName(l.address_line1) : undefined, city: l.city_name ? niceName(l.city_name) : undefined, state: l.state_code, zip: l.zip5 }) });
    }
    return [...seen.values()];
  },
};

type Npi = { results?: { number: string | number; basic: { organization_name?: string }; addresses: { address_purpose: string; address_1: string; city: string; state: string; postal_code: string; telephone_number?: string }[] }[]; Errors?: unknown };
/** Health practices (organizations only). Uses the practice address; never the mailing address or the official's name. */
export const healthFinder: Discoverer = {
  id: "nppes", label: "Health providers", hosts: ["npiregistry.cms.hhs.gov"], browser: false,
  supports: (c) => !!c.nppes,
  async find(q, ctx) {
    const { city, state } = q.place;
    if (!inUS(q) || !city || !state) return [];
    const j = await pages(200, async (p) => list(((await cachedJson(withRetry(ctx), `https://npiregistry.cms.hhs.gov/api/?version=2.1&enumeration_type=NPI-2&city=${encodeURIComponent(city)}&state=${state}&taxonomy_description=${encodeURIComponent(q.category.nppes!)}&limit=200&skip=${p * 200}`)) as Npi | null)?.results));
    return j.flatMap((r) => {
      const a = r.addresses.find((x) => x.address_purpose === "LOCATION");
      if (!r.basic.organization_name || !a) return [];
      return [{ id: `npi-${r.number}`, name: niceName(r.basic.organization_name), sources: ["nppes"], ...def({ phone: cleanPhone(a.telephone_number), address: niceName(a.address_1), city: niceName(a.city), state: a.state, zip: a.postal_code?.slice(0, 5) }) }];
    });
  },
};

type Orgs = { organizations?: { ein: number; name: string; city: string; state: string }[] };
export const nonprofitFinder: Discoverer = {
  id: "propublica", label: "Nonprofits", hosts: ["projects.propublica.org"], browser: false,
  supports: (c) => c.special === "nonprofit",
  async find(q, raw) {
    if (!inUS(q) || !q.place.city || !q.place.state) return [];
    const ctx = withRetry(raw), city = q.place.city.toLowerCase();
    const word = q.category.id === "nonprofit" ? "" : `${q.category.words[0]!.split(" ")[0]} `;
    const out: Target[] = [];
    for (let page = 0; page < 3; page++) {
      const j: Orgs | null = (await cachedJson(ctx as SourceContext, `https://projects.propublica.org/nonprofits/api/v2/search.json?q=${encodeURIComponent(word + q.place.city)}&state%5Bid%5D=${q.place.state}&page=${page}`)) as Orgs | null;
      if (!j && page) break;
      const orgs = list(j?.organizations);
      out.push(...orgs.filter((o) => o.city?.toLowerCase() === city).map((o) => ({ id: `ein-${o.ein}`, name: niceName(o.name), city: niceName(o.city), state: o.state, sources: ["propublica"] })));
      if (orgs.length < 20) break;
    }
    return out;
  },
};
