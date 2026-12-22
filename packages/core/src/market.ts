import { matchCategory, normWords, type Category } from "./categories";
import { parseRegion } from "./regions";
import { SEGMENTS, type Segment } from "./segments";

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
  // A town: "in Providence, RI", "near Austin". Checked before states so the town isn't lost.
  let place: string | undefined;
  const region = parseRegion(rest);
  if (!country) {
    const m = rest.match(/\b(?:in|near|around)\s+(?:the\s+)?([\p{L}\d][\p{L}\d .'-]*?(?:,\s*[\p{L} .]+)?)\s*(?:\barea\b)?\s*$/iu);
    const cand = m?.[1]?.replace(/\s+area$/i, "").trim().replace(/^bay$/i, "San Francisco Bay Area");
    if (cand) {
      const left = parseRegion(cand);
      if (!left.found || left.rest.replace(/[\s,]+/g, "")) { place = cand; rest = rest.slice(0, m!.index); }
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
  return {
    text: text.trim(),
    ...(category ? { category } : segment ? { segment } : {}),
    states: country ? [] : region.states,
    label: country ?? place ?? region.label,
    ...(place ? { place } : {}), ...(country ? { country } : {}),
    ...(ag.age ? { age: ag.age } : {}), ...(sex ? { sex } : {}), ...(inc.income ? { income: inc.income } : {}),
  };
}

/** The published share for this market. Direct counts are 100%. Nothing for unknown segments or other countries: those need the user's own number. */
export function shareFor(q: MarketQuery): { low: number; high: number } | undefined {
  if (q.country) return undefined;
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
