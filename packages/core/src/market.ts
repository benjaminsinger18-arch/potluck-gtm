import { matchCategory, normWords, type Category } from "./categories";
import { parseRegion } from "./regions";
import { getCategory } from "./categories";
import { ALL_STATES, stateByCode, stateByName } from "./regions";
import { SEGMENTS, getSegment, type Base, type Segment } from "./segments";

export interface MarketQuery {
  text: string;
  segment?: Segment;
  /** Set when the market is a kind of business ("dentists in Ohio"). */
  category?: Category;
  /** State codes. Every state when no US place is named. */
  states: string[];
  label: string;
  /** A town, city or county in the text ("Providence, RI"). Needs a lookup. */
  place?: string;
  /** A country other than the US: population only. */
  country?: string;
  age?: { min: number; max?: number };
  sex?: "Male" | "Female";
  income?: { min: number };
  /** Counted from this when the group isn't one Potluck knows. */
  base?: Base;
  /** A part of the description the count can't cover ("use iPads"), so a share is needed. */
  extra?: string;
  /** Words the rules didn't understand. The answer ignores them, so the screen says so. */
  loose?: string;
  /** US counties that make up the place ("Bay Area"). */
  counties?: { name: string; state: string }[];
  /** A city or region outside the US. `country` is set too. */
  abroad?: string;
}

const COUNTRIES = ["Argentina", "Australia", "Austria", "Belgium", "Brazil", "Canada", "Chile", "China", "Colombia", "Denmark", "Egypt", "Finland", "France", "Germany", "Greece", "India", "Indonesia", "Ireland", "Israel", "Italy", "Japan", "Kenya", "Malaysia", "Mexico", "Netherlands", "New Zealand", "Nigeria", "Norway", "Philippines", "Poland", "Portugal", "Saudi Arabia", "Singapore", "South Africa", "South Korea", "Spain", "Sweden", "Switzerland", "Thailand", "Turkey", "Ukraine", "United Arab Emirates", "United Kingdom", "UK", "England", "Scotland", "Vietnam"];
const ALIAS: Record<string, string> = { UK: "United Kingdom", England: "United Kingdom", Scotland: "United Kingdom" };

function parseAge(t: string): { age?: { min: number; max?: number }; rest: string } {
  const rules: [RegExp, (m: RegExpMatchArray) => { min: number; max?: number }][] = [
    [/\b(?:aged?|ages|between)?\s*(\d{1,2})\s*(?:-|–|to|and)\s*(\d{1,2})(?:\s*(?:year[s-]*\s*olds?|years?|yo))?\b(?!\s*(?:%|k\b))/i, (m) => ({ min: Math.min(+m[1]!, +m[2]!), max: Math.max(+m[1]!, +m[2]!) })],
    [/\b(?:over|above|older than|aged?)\s*(?:the age of\s*)?(\d{2})\+?(?![\d,]*\s*k\b|[\d,])/i, (m) => ({ min: +m[1]! })],
    [/\b(\d{2})\s*(?:\+|plus\b|and (?:over|older|up)\b)/i, (m) => ({ min: +m[1]! })],
    [/\b(?:under|below|younger than)\s*(?:the age of\s*)?(\d{2})(?![\d,]*\s*k\b|[\d,])/i, (m) => ({ min: 0, max: +m[1]! - 1 })],
  ];
  for (const [re, f] of rules) {
    const m = t.match(re);
    if (m) return { age: f(m), rest: t.replace(re, " ") };
  }
  return { rest: t };
}

function parseIncome(t: string): { income?: { min: number }; rest: string } {
  const re = /\b(?:(?:earning|making|with|income|incomes|household income)\s+)*(?:over|above|more than|at least)?\s*\$\s*(\d[\d,]*)\s*(k\b)?\s*\+?(?:\s*(?:household\s+)?incomes?)?/i;
  // Without a "$" it needs both "over" and "k", so "10k runners" stays a race.
  const bare = /\b(?:(?:earning|making|with|income|incomes)\s+)*(?:over|above|more than|at least)\s+(\d[\d,]*)\s*(k)\b\s*\+?(?:\s*(?:household\s+)?incomes?)?/i;
  const used = re.test(t) ? re : bare;
  const m = t.match(used);
  if (!m) return { rest: t };
  const n = Number(m[1]!.replace(/,/g, "")) * (m[2] ? 1000 : 1);
  return n >= 1000 ? { income: { min: n }, rest: t.replace(used, " ") } : { rest: t };
}

const phrase = (text: string, w: string) => ` ${text} `.includes(` ${w} `);

const SMALL = /^(?:in|the|of|a|an|all|and|or|with|who|that|which|are|is|near|around|from|for|to|by|at|on|i|my|our|we|people|person|household|family|adult|old|aged?|living|live|local|small|independent|area|owner|company|business|female|male|women|woman|men|man|year)s?$/;

/** Reads "women over 50 in Texas" into a segment, a place and filters. Unknown parts stay unknown; nothing is guessed. */
export function parseMarket(text: string): MarketQuery {
  const inc = parseIncome(text);
  const ag = parseAge(inc.rest);
  let rest = ag.rest;
  let country: string | undefined;
  // "New England" is a US region, so it is never read as England.
  for (const c of COUNTRIES) {
    const re = new RegExp(`(?:\\b(?:in|across|from)\\s+)?(?:\\bthe\\s+)?(?<!new )\\b${c}\\b`, c === "UK" ? "" : "i");
    if (re.test(rest)) { country = ALIAS[c] ?? c; rest = rest.replace(re, " "); break; }
  }
  // "in Arizona who travel": the condition goes first, so the place ends the line.
  rest = rest.replace(/^(.*?\b(?:in|near|around)\s+.+?)\s+((?:who|that|which|with)\s+.+)$/i, "$2 $1");
  // A town: "in Providence, RI", "near Austin". Checked before states so the town isn't lost.
  let place: string | undefined;
  const region = parseRegion(rest);
  if (!country) {
    const m = rest.match(/\b(?:in|near|around)\s+(?:the\s+)?([\p{L}\d][\p{L}\d .'-]*?(?:,\s*[\p{L} .]+)?)\s*(?:\barea\b)?\s*$/iu);
    const cand = m?.[1]?.replace(/\s+area$/i, "").trim().replace(/^bay$/i, "San Francisco Bay Area");
    if (cand) {
      const left = parseRegion(cand);
      if (parseRegion(m![0]).found && !left.found) { /* "the South" */ }
      else if (!left.found || left.rest.replace(/[\s,]+/g, "")) { place = cand; rest = rest.slice(0, m!.index); }
    }
  }
  const words = normWords(place ? rest : region.rest);
  const sex = /\b(?:women|woman|female|females|moms?|mothers?)\b/i.test(rest) ? "Female" as const : /\b(?:men|man|male|males|dads?|fathers?)\b/i.test(rest) ? "Male" as const : undefined;

  let segment: Segment | undefined, len = 0;
  for (const s of SEGMENTS) for (const w of [s.label, ...s.words].map(normWords)) if (w.length > len && phrase(words, w)) { segment = s; len = w.length; }
  const cat = matchCategory(words).hit;
  // "dog groomers" is a business; "dog owners" is a segment. The longer match wins; a business named exactly beats a generic word.
  const catLen = cat ? Math.max(0, ...[cat.label, ...cat.words].map(normWords).filter((w) => phrase(words, w)).map((w) => w.length)) : 0;
  const generic = segment && ["adults", "households", "businesses"].includes(segment.id);
  const category = cat && (catLen > len || generic) && !(segment && !generic && len >= catLen) ? cat : undefined;
  // A generic word next to unknown words ("xyzzy people") would hide the unknown part, so it doesn't count as a match.
  if (segment && generic && !category) {
    const left = [segment.label, ...segment.words].map(normWords).sort((a, b) => b.length - a.length).reduce((t, w) => ` ${t} `.replace(` ${w} `, " "), words)
      .split(/\s+/).filter((w) => w && !/^(?:in|the|of|a|an|all|and|with|who|are|near|around|from|for|old|aged?|living|adult|local|small|female|male|women|men|woman|man)$/.test(w));
    if (left.length) segment = undefined;
  }
  const hit = category ? [category.label, ...category.words] : segment ? [segment.label, ...segment.words] : [];
  const loose = hit.map(normWords).sort((a, b) => b.length - a.length).reduce((t, w) => ` ${t} `.replace(` ${w} `, " "), words)
    .split(/\s+/).filter((w) => w && !SMALL.test(w)).join(" ");
  return {
    text: text.trim(), ...(loose ? { loose } : {}),
    ...(category ? { category } : segment ? { segment } : {}),
    states: country ? [] : region.states,
    label: country ?? place ?? region.label,
    ...(place ? { place } : {}), ...(country ? { country } : {}),
    ...(ag.age ? { age: ag.age } : {}), ...(sex ? { sex } : {}), ...(inc.income ? { income: inc.income } : {}),
  };
}

/** No census of businesses is free outside the US, so there the number itself is estimated, not a share. */
export const countOnly = (q: MarketQuery) => !!q.country && (!!q.category || q.base?.kind === "businesses");

/** What the base counts, before any share. */
export const totalUnit = (q: MarketQuery): string => (q.country ? "people" : unitOf(q));

/** What the result counts, in one word. A group Potluck doesn't know is sized from adults. */
export const unitOf = (q: MarketQuery): string => (countOnly(q) ? q.category?.label.toLowerCase() ?? "businesses" : q.country ? "people" : q.category ? q.category.label.toLowerCase() : q.segment?.unit ?? (q.base ? (q.base.kind === "businesses" ? "businesses" : q.base.kind === "households" ? "households" : "people") : q.income ? "households" : "people"));

/** The published share for this market. Direct counts are 100%. Nothing for unknown segments or other countries: those need the user's own number. */
export function shareFor(q: MarketQuery): { low: number; high: number } | undefined {
  if (q.country || q.extra) return undefined;
  if (q.category) return { low: 1, high: 1 };
  if (!q.segment) return undefined;
  return q.segment.share ? { low: q.segment.share.low, high: q.segment.share.high } : { low: 1, high: 1 };
}

export interface MarketRow { state: string; name: string; value: number }
export interface MarketSize { base: number; low: number; high: number; byState: { state: string; name: string; low: number; high: number }[] }

export function sizeMarket(rows: MarketRow[], share: { low: number; high: number }): MarketSize {
  const base = rows.reduce((n, r) => n + r.value, 0);
  const lo = Math.min(share.low, share.high), hi = Math.max(share.low, share.high);
  return {
    base, low: Math.round(base * lo), high: Math.round(base * hi),
    byState: rows.map((r) => ({ state: r.state, name: r.name, low: Math.round(r.value * lo), high: Math.round(r.value * hi) })).sort((a, b) => b.high - a.high),
  };
}

/** 3,533,000 -> "3.5M", 48,120 -> "48,100". Three figures: an estimate shouldn't look exact. */
export function roundCount(n: number): string {
  if (n >= 1e6) return `${(n / 1e6).toFixed(n >= 1e8 ? 0 : 1).replace(/\.0$/, "")}M`;
  if (n < 1000) return String(Math.round(n));
  const p = 10 ** (Math.floor(Math.log10(n)) - 2);
  return (Math.round(n / p) * p).toLocaleString("en-US");
}

export interface Reading {
  q: MarketQuery;
  /** First estimate of the share, 0 to 1. Only used when nothing published covers the group. */
  guess?: { low: number; high: number };
  /** First estimate of the number itself, for businesses abroad. */
  count?: { low: number; high: number };
  /** Ways to reach this group in particular, when no named place turns up. */
  ways: { name: string; why: string; first: string }[];
  /** Kinds of places these people visit, as OpenStreetMap tags. */
  kinds: { tag: string; why: string; steps: string[] }[];
  /** Where to look for those places. */
  city?: string;
}

const sameName = (a: string, b: string) => { const f = (x: string) => x.toLowerCase().replace(/^the /, "").replace(/[^a-z]/g, ""); return f(a) === f(b); };
const str = (x: unknown, max = 80) => (typeof x === "string" ? x.replace(/\s+/g, " ").trim().slice(0, max) : "");
const arr = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
const OSM_KEYS = /^(?:shop|amenity|leisure|craft|club|healthcare):[a-z_]+$/;
/** Steps that treat the reader as a customer. */
export const SHOPPER = /^(?:shop|browse|buy|try out|take (?:a|lessons)|book (?:a|an) (?:\w+ )?(?:lesson|class|appointment)|schedule (?:a|an) (?:\w+ )?(?:lesson|class|repair|appointment)|join (?:a|the|their) (?:class|lesson|newsletter))\b|\b(?:check|compare|browse) (?:their |the )?(?:inventory|stock|prices|selection)\b/i;
/** Places everybody goes to say nothing about a market. */
const EVERYONE = /:(?:park|yes|bar|pub|nightclub|charging_station|vending_machine|clothes|cafe|restaurant|fast_food|community_centre|supermarket|mall|toilets|parking|bench|attraction|hotel|convenience|fuel|bank|atm|pitch|playground|place_of_worship)$/;

/**
 * Turns an AI's reading of the sentence into a query. Every value is checked against what Potluck knows; the rest is dropped.
 * Null when the text doesn't describe anybody.
 */
export function fromReading(raw: unknown, text: string): Reading | null {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>, w = (o.where && typeof o.where === "object" ? o.where : {}) as Record<string, unknown>;
  const who = str(o.who);
  if (!who && !str(o.segment) && !str(o.business)) return null;
  const extra = str(o.extra);
  let segment = getSegment(str(o.segment)), category = getCategory(str(o.business));
  // "Students at Ohio State" are people, whatever business they are linked to.
  if (category && (o.of === "people" || o.of === "households")) category = undefined;
  if (category) segment = undefined;
  const of = segment ? segment.unit : category ? "businesses" : ["people", "households", "businesses"].find((x) => x === o.of) ?? "people";
  // With an extra condition the whole public is the base, so the share means one thing only.
  if (segment && extra) segment = undefined;
  const base: Base | undefined = segment || category ? undefined : of === "people" ? { kind: "people", min: 18 } : { kind: of as "households" | "businesses" };

  const ages = arr(o.ages).map(Number), min = ages[0], max = ages[1];
  // Models add ages nobody mentioned ("moms with toddlers": 25 to 40), which would shrink the count twice.
  const said = /\d|\b(?:teen|senior|elderly|retire|kid|child|adult|young|old|gen z|millennial|boomer|twenties|thirties|forties|fifties|sixties)/i.test(text);
  const age = said && min !== undefined && Number.isInteger(min) && min >= 0 && min < 110 && (min > 0 || (max ?? 0) > 0) ? { min, ...(max !== undefined && Number.isInteger(max) && max >= min && max < 110 ? { max } : {}) } : undefined;
  const income = /\d/.test(text) && Number(o.income) >= 1000 ? { min: Number(o.income) } : undefined;
  const sex = o.sex === "Male" || o.sex === "Female" ? o.sex : undefined;
  if (age && base?.kind === "people") { base.min = Math.min(18, age.min); }

  const codes = [...new Set(arr(w.states).map((s) => (stateByCode(str(s)) ?? stateByName(str(s)))?.code).filter((s): s is string => !!s))];
  const counties = arr(w.counties).flatMap((c) => {
    const m = str(c).match(/^(.*?),\s*([A-Za-z .]+)$/), st = m && (stateByCode(m[2]!.trim()) ?? stateByName(m[2]!));
    return m && st ? [{ name: m[1]!.replace(/ (?:county|parish|borough)$/i, "").trim(), state: st.code }] : [];
  }).slice(0, 40);
  const country = str(w.country), abroad = country && !/^(?:us|usa|u\.s\.a?\.?|united states(?: of america)?)$/i.test(country);
  const place = str(w.city), label = str(w.label);
  const where: Pick<MarketQuery, "states" | "label" | "country" | "counties" | "abroad" | "place"> = abroad
    ? { states: [], label: label || country, country, ...(w.type === "city" && place ? { abroad: place.split(",")[0]!.trim() } : label && !sameName(label, country) ? { abroad: label.split(",")[0]!.trim() } : {}) }
    : counties.length && w.type !== "us" && !(w.type === "states" && parseRegion(label).found && !parseRegion(label).rest.replace(/[^a-z]/gi, "")) ? { states: [...new Set(counties.map((c) => c.state))], label: label || counties[0]!.name, counties }
    // "Portland, Oregon" read as a state: size the town, not all of Oregon.
    : codes.length === 1 && label && place && !stateByName(label) && !stateByCode(label) && place.toLowerCase().startsWith(label.split(",")[0]!.trim().toLowerCase()) ? { states: codes, label, place }
    : codes.length && codes.length < ALL_STATES.length ? { states: codes, label: label || codes.map((c) => stateByCode(c)!.name).join(", ") }
    : { states: [...ALL_STATES], label: "US" };

  const nums = (x: unknown, top: number) => { const l = arr(x).map(Number).filter((n) => Number.isFinite(n) && n > 0 && n <= top); return l.length ? { low: Math.min(...l), high: Math.max(...l) } : undefined; };
  const g = nums(o.share, 100), count = nums(o.count, 1e10);
  const ways = arr(o.ways).flatMap((x) => { const r = (x ?? {}) as Record<string, unknown>, name = str(r.name), first = str(r.first, 140); return name && first && !SHOPPER.test(first) ? [{ name, why: str(r.why, 90), first }] : []; }).slice(0, 4);
  const kinds = arr(o.kinds).flatMap((k) => {
    const x = (k ?? {}) as Record<string, unknown>, tag = str(x.tag).toLowerCase().replace("=", ":");
    const steps = arr(x.steps).map((s) => str(s, 140)).filter((s) => s && !SHOPPER.test(s));
    return OSM_KEYS.test(tag) && !EVERYONE.test(tag) && steps.length ? [{ tag, why: str(x.why, 90), steps }] : [];
  }).slice(0, 4);
  return {
    q: { text: text.trim(), ...(category ? { category } : segment ? { segment } : {}), ...(base ? { base } : {}), ...(extra ? { extra } : {}), ...where, ...(age ? { age } : {}), ...(sex ? { sex } : {}), ...(income ? { income } : {}) },
    ...(g ? { guess: { low: g.low / 100, high: g.high / 100 } } : {}), ...(count ? { count } : {}),
    kinds, ways, ...(place ? { city: place } : {}),
  };
}
