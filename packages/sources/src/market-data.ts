import { ALL_STATES, STATES, stateByCode, type Base, type MarketQuery, type MarketRow } from "@potluck/core";
import type { SourceContext } from "./types";
import { cachedJson } from "./types";
import { findPlaces, PLACE_HOSTS } from "./discover/place";
import { withRetry } from "./discover/util";

/** Data USA adds every year together unless one is named, so each query goes through `dataUsa`, which always names one. */
export const ACS_YEAR = 2024;
export const CBP_YEAR = 2022;
const API = "https://api.datausa.io/tesseract/data.jsonrecords";
const ACS_URL = "https://www.census.gov/programs-surveys/acs/";
const CBP_URL = "https://www.census.gov/programs-surveys/cbp.html";

export interface MarketBase {
  rows: MarketRow[];
  year: number;
  source: string;
  url: string;
  /** Place the rows cover, when it differs from what was typed (a town is sized by its county). */
  area?: string;
  /** Two filters were multiplied as if unrelated. */
  assumed: boolean;
  /** Filters this segment's data can't apply. Shown, never silently dropped. */
  ignored: ("age" | "sex" | "income")[];
}

type Row = Record<string, string | number>;

async function dataUsa(ctx: SourceContext, cube: string, year: number, drill: string[], measure: string, cuts: string[]): Promise<Row[]> {
  const p = new URLSearchParams({ cube, drilldowns: drill.join(","), measures: measure, include: [`Year:${year}`, ...cuts].join(";"), limit: "60000,0" });
  const j = (await cachedJson(ctx, `${API}?${p}`)) as { data?: Row[] } | null;
  if (!Array.isArray(j?.data)) throw new Error("Unexpected answer");
  return j.data;
}

interface Area { level: "State" | "County"; cuts: string[]; label?: string; state?: string }

/** Lower bound of an income bucket: "$100,000-$124,999" -> [100000, 125000], "$200,000+" -> [200000, Infinity]. */
export function bucketRange(label: string): [number, number] {
  const n = (label.match(/\d[\d,]*/g) ?? []).map((x) => Number(x.replace(/,/g, "")));
  if (/^\s*</.test(label) || /less than/i.test(label)) return [0, n[0] ?? 0];
  return n.length >= 2 ? [n[0]!, n[1]! + 1] : [n[0] ?? 0, Infinity];
}
/** Part of a bucket at or above `min`. The open top bucket counts whole. */
const above = ([lo, hi]: [number, number], min: number) => (lo >= min ? 1 : hi <= min ? 0 : hi === Infinity ? 1 : (hi - min) / (hi - lo));

const rowsBy = (rows: Row[], level: string, measure: string, weight: (r: Row) => number = () => 1): MarketRow[] => {
  const m = new Map<string, MarketRow>();
  for (const r of rows) {
    const id = String(r[`${level} ID`] ?? ""), name = String(r[level] ?? "");
    const code = level === "State" ? STATES.find((s) => id.endsWith(`US${s.fips}`))?.code : id;
    if (!code) continue; // Puerto Rico isn't in the state list
    const cur = m.get(code) ?? { state: code, name, value: 0 };
    cur.value += Number(r[measure] ?? 0) * weight(r);
    m.set(code, cur);
  }
  return [...m.values()].map((r) => ({ ...r, value: Math.round(r.value) }));
};

async function countyOf(q: MarketQuery, ctx: SourceContext): Promise<Area | null> {
  const p = (await findPlaces(q.place!, ctx)).find((x) => x.country === "US" && (q.states.length === ALL_STATES.length || q.states.includes(x.state ?? "")));
  const st = stateByCode(p?.state);
  if (!p || !st) return null;
  if (p.county) {
    const all = await dataUsa(ctx, "acs_yg_total_population_5", ACS_YEAR, ["County"], "Population", []);
    const want = p.county.toLowerCase().replace(/ (county|parish|borough)$/, "");
    const hit = all.find((r) => String(r["County ID"]).startsWith(`05000US${st.fips}`) && String(r.County).toLowerCase().replace(/,.*$/, "").replace(/ (county|parish|borough|municipality|city)$/, "") === want);
    if (hit) return { level: "County", cuts: [`County:${hit["County ID"]}`], label: String(hit.County), state: st.code };
  }
  // No county figures under that name (Connecticut, for one): use the state and say so.
  return { level: "State", cuts: [`State:04000US${st.fips}`], label: st.name, state: st.code };
}

/** People by age and sex. Counties have no such table, so the state's age mix is applied to the county's population. */
async function people(ctx: SourceContext, a: Area, range: { min: number; max?: number }, sex?: string): Promise<{ rows: MarketRow[]; assumed: boolean }> {
  const cut = a.level === "State" ? a.cuts : [`State:04000US${stateByCode(a.state)!.fips}`];
  const all = await dataUsa(ctx, "pums_5", ACS_YEAR, sex ? ["State", "Age", "Gender"] : ["State", "Age"], "Total Population", cut);
  const ok = (r: Row) => (Number(r.Age) >= range.min && Number(r.Age) <= (range.max ?? Infinity) && (!sex || r.Gender === sex) ? 1 : 0);
  if (a.level === "State") return { rows: rowsBy(all, "State", "Total Population", ok), assumed: false };
  const sum = (f: (r: Row) => number) => all.reduce((n, r) => n + Number(r["Total Population"]) * f(r), 0);
  const part = sum(ok) / (sum(() => 1) || 1);
  const pop = await dataUsa(ctx, "acs_yg_total_population_5", ACS_YEAR, ["County"], "Population", a.cuts);
  return { rows: rowsBy(pop, "County", "Population", () => part), assumed: true };
}

/** Share of households at or above an income, per area. */
async function incomeShare(ctx: SourceContext, a: Area, min: number): Promise<{ count: MarketRow[]; share: Map<string, number> }> {
  const all = await dataUsa(ctx, "acs_yg_household_income_5", ACS_YEAR, [a.level, "Household Income Bucket"], "Household Income", a.cuts);
  const count = rowsBy(all, a.level, "Household Income", (r) => above(bucketRange(String(r["Household Income Bucket"])), min));
  const total = new Map(rowsBy(all, a.level, "Household Income").map((r) => [r.state, r.value]));
  return { count, share: new Map(count.map((r) => [r.state, r.value / (total.get(r.state) || 1)])) };
}

/** The Census count a market starts from. An unknown segment still gets a base: every household in the place. */
export async function fetchBase(q: MarketQuery, raw: SourceContext): Promise<MarketBase> {
  const ctx = withRetry(raw);
  if (q.country) return worldPopulation(q.country, ctx);
  const area: Area | null = q.place ? await countyOf(q, ctx) : { level: "State", cuts: q.states.length === ALL_STATES.length ? [] : [`State:${q.states.map((c) => `04000US${stateByCode(c)!.fips}`).join(",")}`] };
  if (!area) throw new Error("Place not found");
  const lv = area.level, cuts = area.cuts;
  const only = (rows: MarketRow[]) => (lv === "State" && !area.label ? rows.filter((r) => q.states.includes(r.state)) : rows);
  const done = (rows: MarketRow[], o: Partial<MarketBase> = {}): MarketBase => {
    const kept = only(rows).filter((r) => r.value > 0);
    if (!kept.length) throw new Error("No data for this place");
    return { rows: kept, year: ACS_YEAR, source: "US Census, ACS", url: ACS_URL, assumed: false, ignored: [], ...(area.label ? { area: area.label } : {}), ...o };
  };
  const skip = (...k: ("age" | "sex" | "income")[]) => k.filter((x) => q[x]);

  const base: Base = q.category ? { kind: "businesses", naics: q.category.naics } : q.segment?.base ?? { kind: "households" };
  if (base.kind === "businesses") {
    const rows = await dataUsa(ctx, "county_business_patterns", CBP_YEAR, [lv], "Number of Establishments", [...cuts, ...(base.naics ? [`Industry:${base.naics}`] : [])]);
    return done(rowsBy(rows, lv, "Number of Establishments"), { year: CBP_YEAR, source: "US Census, CBP", url: CBP_URL, ignored: skip("age", "sex", "income") });
  }
  if (base.kind === "people") {
    const range = q.age ? { min: Math.max(base.min, q.age.min), max: Math.min(base.max ?? Infinity, q.age.max ?? Infinity) } : base;
    const r = await people(ctx, area, { min: range.min, ...(range.max !== undefined && range.max !== Infinity ? { max: range.max } : {}) }, q.sex);
    // A survey share for everyone, applied to one age group or sex, assumes that group is average.
    return done(r.rows, { assumed: r.assumed || (!!q.segment?.share && !!(q.age || q.sex)), ignored: skip("income") });
  }
  if (base.kind === "income") return done((await incomeShare(ctx, area, q.income?.min ?? base.min)).count, { ignored: skip("age", "sex") });
  if (base.kind === "veterans") return done(rowsBy(await dataUsa(ctx, "acs_ygv_veterans_5", ACS_YEAR, [lv], "Veterans", cuts), lv, "Veterans"), { ignored: skip("age", "sex", "income") });
  if (base.kind === "remote") return done(rowsBy(await dataUsa(ctx, "acs_ygt_means_of_transportation_to_work_5", ACS_YEAR, [lv, "Transportation Means"], "Commute Means", cuts), lv, "Commute Means", (r) => (/home/i.test(String(r["Transportation Means"])) ? 1 : 0)), { ignored: skip("age", "sex", "income") });
  // Households, owners, renters.
  const rows = await dataUsa(ctx, "acs_ygo_tenure_5", ACS_YEAR, [lv, "Occupied By"], "Household Ownership", cuts);
  const hh = rowsBy(rows, lv, "Household Ownership", (r) => (base.kind === "households" || String(r["Occupied By"]).toLowerCase().startsWith(base.kind === "owners" ? "owner" : "renter") ? 1 : 0));
  if (!q.income) return done(hh, { ignored: skip("age", "sex") });
  const inc = await incomeShare(ctx, area, q.income.min);
  return done(hh.map((r) => ({ ...r, value: Math.round(r.value * (inc.share.get(r.state) ?? 0)) })), { assumed: base.kind !== "households" || !!q.segment?.share, ignored: skip("age", "sex") });
}

type Bank = [unknown, ({ country: { value: string }; value: number | null; date: string })[] | null];
/** Outside the US only the population is known. US shares are never applied to it. */
async function worldPopulation(country: string, ctx: SourceContext): Promise<MarketBase> {
  const l = (await cachedJson(ctx, "https://api.worldbank.org/v2/country?format=json&per_page=400")) as [unknown, { id: string; name: string }[]];
  const alias: Record<string, string> = { "South Korea": "Korea, Rep.", Turkey: "Turkiye", Egypt: "Egypt, Arab Rep.", Vietnam: "Viet Nam" };
  const id = l?.[1]?.find((c) => c.name === (alias[country] ?? country))?.id;
  if (!id) throw new Error("Place not found");
  const j = (await cachedJson(ctx, `https://api.worldbank.org/v2/country/${id}/indicator/SP.POP.TOTL?format=json&per_page=5`)) as Bank;
  const hit = j?.[1]?.find((r) => r.value !== null);
  if (!hit) throw new Error("No data for this place");
  return { rows: [{ state: id, name: country, value: hit.value! }], year: Number(hit.date), source: "World Bank", url: `https://data.worldbank.org/indicator/SP.POP.TOTL?locations=${id}`, assumed: false, ignored: ["age", "sex", "income"] };
}

type Views = { items?: { timestamp: string; views: number }[] };
/** Month with the most Wikipedia reading about a topic over the last two years. Worldwide, so only a hint. */
export async function busiestMonth(article: string, ctx: SourceContext, now = new Date()): Promise<string | null> {
  const ym = (d: Date) => `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}01`;
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)), start = new Date(Date.UTC(now.getUTCFullYear() - 2, now.getUTCMonth(), 1));
  const j = (await cachedJson(ctx, `https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user/${encodeURIComponent(article)}/monthly/${ym(start)}/${ym(end)}`)) as Views | null;
  const by = new Map<number, number>();
  for (const i of j?.items ?? []) { const m = Number(i.timestamp.slice(4, 6)); by.set(m, (by.get(m) ?? 0) + i.views); }
  if (by.size < 12) return null;
  const top = [...by].sort((a, b) => b[1] - a[1])[0]!;
  return new Date(Date.UTC(2024, top[0] - 1, 15)).toLocaleString("en-US", { month: "long", timeZone: "UTC" });
}

export const MARKET_HOSTS = ["api.datausa.io", ...PLACE_HOSTS, "wikimedia.org", "api.worldbank.org"];
