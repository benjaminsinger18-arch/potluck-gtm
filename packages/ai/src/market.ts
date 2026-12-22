import { SHOPPER } from "@potluck/core";
import type { PromptPack } from "./prompts";

/** Runs a prompt. `mustSearch`: fail rather than answer from memory, when the provider can search. `pages` is the text of every web page the model opened, when it can search the web. */
export type Ask = (p: PromptPack, o?: { mustSearch?: boolean; signal?: AbortSignal }) => Promise<{ text: string; pages?: string }>;

export interface FoundShare {
  /** Percent of the base, 0 to 100. */
  low: number; high: number;
  why: string;
  source?: { label: string; url: string };
  /** The figure was seen on the source page. False: the model's own guess. */
  checked: boolean;
  /** The figure covers a wider group than asked ("crafters" for "quilters"), so the true size is smaller. */
  broad?: boolean;
}
export interface FoundPlace { name: string; why: string; first: string; url?: string; /** Seen on the web. */ checked: boolean }

/** First JSON value in a reply, even inside a code fence. */
export function readJson(t: string): unknown {
  const m = t.match(/[[{][\s\S]*[\]}]/);
  if (!m) return null;
  try { return JSON.parse(m[0]); } catch { return salvage(m[0]); }
}

/** One slip near the end ("steps":"a","b"]) shouldn't cost the whole answer: keeps everything before it. */
function salvage(t: string): unknown {
  const cuts: string[] = [], open: string[] = [];
  let quoted = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i]!;
    if (quoted) { if (c === "\\") i++; else if (c === '"') quoted = false; continue; }
    if (c === '"') quoted = true;
    else if (c === "{" || c === "[") open.unshift(c === "{" ? "}" : "]");
    else if (c === "}" || c === "]") { if (open.shift() !== c) break; }
    // Never inside a list of numbers: half a range is a wrong range.
    else if (c === "," && open.length && !(open[0] === "]" && /\d/.test(t[i - 1]!))) cuts.push(t.slice(0, i) + open.join(""));
  }
  if (!quoted) cuts.push(t + open.join(""));
  for (const x of cuts.reverse()) try { return JSON.parse(x); } catch { /* cut earlier */ }
  return null;
}

const line = (x: unknown, max: number) => (typeof x === "string" ? x.replace(/[\u3010\[][^\u3011\]]*\u2020[^\u3011\]]*[\u3011\]]/g, "").replace(/\s+/g, " ").trim().slice(0, max) : "");
const bare = (u: string) => u.toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/[#?].*$/, "").replace(/\/+$/, "");

/** The link, if it is a web page the model really had in front of it. Models sometimes make links up. */
export function seenUrl(url: unknown, pages: string): string | undefined {
  if (typeof url !== "string") return undefined;
  let u: URL;
  try { u = new URL(url); } catch { return undefined; }
  if (!/^https?:$/.test(u.protocol) || !bare(url)) return undefined;
  const at = pages.toLowerCase().split(bare(url)).slice(1);
  return at.some((rest) => !/^[\w-]|^\.\w|^\/[\w-]/.test(rest)) ? u.href : undefined;
}

/** True when a figure is written in the text, the way people write it: 7%, 7 percent, 19.8 million, 19,800,000. */
export function figureIn(n: number, kind: "percent" | "count", text: string): boolean {
  const esc = (s: string) => s.replace(/[.]/g, "\\.");
  const has = (s: string, after = "") => new RegExp(`(?<![\\d.,])${esc(s)}(?![\\d]|[.,]\\d)${after}`, "i").test(text);
  if (kind === "percent") return has(String(n), "(?:\\.0)?\\s*(?:%|percent|per cent|pct)");
  const short = (d: number, w: string) => { const v = String(Number((n / d).toFixed(2))); return n >= d && has(v, `\\s*(?:${w})`); };
  return has(String(n)) || has(n.toLocaleString("en-US")) || short(1e6, "million|m\\b") || short(1e3, "thousand|k\\b");
}

export interface SizeInput {
  text: string; area: string;
  /** What the base counts: "people 18 and over", "households". */
  unit: string;
  base: number; national: number; nation: string;
  /** Only a number helps: the base counts something else. */
  countOnly?: boolean;
}

const pair = (x: unknown): [number, number] | null => {
  const a = (Array.isArray(x) ? x : [x]).filter((n) => n !== null && n !== "").map(Number).filter((n) => Number.isFinite(n) && n > 0);
  return a.length ? [Math.min(...a), Math.max(...a)] : null;
};

const MONTH = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?";
/** Dates come from old pages, so they are cut: "Sponsor open-mic night on March 6". */
export const undated = (s: string) => s.replace(new RegExp(`,?\\s*(?:\\b(?:on|by|before|this|next)\\s+)?\\b(?:${MONTH}\\s+\\d{1,2}(?:st|nd|rd|th)?|\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTH})(?:,?\\s+20\\d\\d)?\\b`, "gi"), "").trim();

/** Reads any wording into who, where and filters, with a first estimate. The caller checks every value. */
export async function readMarket(ask: Ask, text: string, segments: { id: string; label: string }[], businesses: { id: string; label: string }[]): Promise<unknown> {
  const p = {
    system: `You read a description of a market, however it is worded or misspelled. Reply with JSON only:
{"who":"the group in plain words, or \"\" when the text names no person, household or business (gibberish)",
"of":"people"|"households"|"businesses",
"segment":"an id from SEGMENTS only when it means exactly this group, else \"\"",
"business":"an id from BUSINESSES only when the market is that kind of business itself ("of" is "businesses"), not its customers, students, staff or owners, else \"\"",
"extra":"a condition on top of the segment or business that ages, sex and income don't cover (\\"use iPads\\"), else \"\"",
"where":{"type":"us"|"states"|"counties"|"country"|"city","label":"the place as people say it","states":["TX"],"counties":["Harris, TX"],"country":"English country name","city":"town to look around, with state or country"},
"ages":[min,max] or [], "sex":"Male"|"Female"|"", "income":0,
"survey":"the national survey figure you remember for this group, in percent, with its year",
"share":[low,high], "count":[low,high],
"ways":[{"name":"...","why":"...","first":"..."}],
"kinds":[{"tag":"shop:musical_instrument","why":"what draws them there, 8 words at most","steps":["Ask to leave flyers by the counter","Offer their repair customers a discount","Sponsor their next in-store clinic"]}]}
where: "states" only for whole US states or regions of several states (list every state in it), never for a town: "Houston, TX" is "counties". "counties" for a US town, metro, borough, ZIP code or radius: for a town or ZIP code list only its main county, "Kings, NY" for Brooklyn, all five boroughs for New York City; for a metro area, a region such as "Bay Area" or a radius, every county in it. "country" for a whole country, "city" for a town or region outside the US. "us" when no place is given. A well-known world city means that city unless a US state is given.
A place name alone means every adult there: use segment "adults".
Ages, sex and income only when the text states them.
city: the main town of the area, always filled in.
share: start from "survey", then adjust for this place. Your honest estimate of the percent of all adults (or of all households, or of that kind of business) in that place who fit the whole description now, after ages, sex and income are applied.
count: your honest estimate of how many fit in that place, as a number.
ways: 3 ways to reach this very group on little money, best first. "name" is the kind of place, person or channel they already trust, specific to them ("Guitar teachers and lesson studios"), never an invented proper name and never general advice such as SEO, social media, Google Business Profile, flyers or "local partners". "why" 8 words at most. "first" one concrete step this week, 14 words at most, without statistics.
The reader sells to this group and does not belong to it: every "first" and every step is something a seller does to get in front of them (ask to put up a flyer, sponsor a night, offer members a deal), never shopping, checking stock or joining as a customer. Give each kind 3 different steps, 12 words at most, that fit any one such place.
kinds: up to 3 kinds of places this group visits far more than others do, most specific first, as real OpenStreetMap tags with one key and one value. Use [] when no such kind of place exists, as for most groups that meet online. Never cafes, restaurants, bars, parks, supermarkets or community centres.
SEGMENTS: ${segments.map((x) => `${x.id} (${x.label})`).join(", ")}
BUSINESSES: ${businesses.map((x) => x.id).join(", ")}`,
    messages: [{ role: "user", content: text.slice(0, 200) }],
  } satisfies Parameters<Ask>[0];
  // A cut-off or chatty reply gets a second try.
  for (let i = 0; i < 2; i++) {
    const o = readJson((await ask(p)).text);
    if (o && typeof o === "object" && !Array.isArray(o)) return o;
  }
  throw new Error("No answer");
}

/** A figure that isn't on its page gets one more search, then counts as a guess. */
export async function findShare(ask: Ask, q: SizeInput): Promise<FoundShare | null> {
  const a = await shareOnce(ask, q);
  if (a?.checked || !a?.searched) return a && strip(a);
  const b = await shareOnce(ask, q, true).catch(() => null);
  return strip(b?.checked ? b : a);
}
const GROUPS: RegExp[] = [/\b(?:young|youth|teen|gen ?z|millennial|under[- ]?\d|1[2-9] ?(?:-|\u2013|\u2011|to) ?\d\d|[2-9]\d ?(?:-|\u2013|\u2011|to) ?\d\d)/i, /\b(?:women|female|girls)\b/i, /\b(?:men|male|boys)\b/i, /\b(?:students|parents|children|kids|seniors|musicians|players|fans|owners|users|customers|members)\b/i];
/** True when a figure is about a part of the public the market didn't ask for. */
export const narrower = (of: string, market: string) => GROUPS.some((g) => g.test(of) && !g.test(market)) || (GROUPS[3]!.test(of) && /\bof\b.*\b(?:musicians|players|fans|owners|users|customers|members)\b/i.test(of));
type Once = FoundShare & { searched: boolean };
const strip = ({ searched: _s, ...x }: Once): FoundShare => x;

/** Finds a published figure, then does the arithmetic here: models find numbers well and divide them badly. */
async function shareOnce(ask: Ask, q: SizeInput, second = false): Promise<Once | null> {
  const r = await ask({
    system: `Find how many people or households a market has, from a published survey or count. Search the web when you can and open the page. Reply with JSON only:
{"percent":[low,high]} when the source gives a share of ${q.unit} (or of adults), or {"count":[low,high],"where":"national"|"local"} when it gives a number of them. "national" means all of ${q.nation}, "local" means ${q.area}. Use the same figure twice when there is one.
Add "of": the exact group the figure is a share of, or was counted in, as the source words it.
Add "time": "now" when it covers people who do this currently or in the past 12 months, "ever" when it includes anyone who ever did.
Add "exact": false when the figure covers a wider activity than the market, else true.
Add "why": what the source says, 14 words at most, "label": "publisher, year", "url": the page with the figure.
The figure must cover all adults, never one age group, sex or type of person unless the market names it, and never people who only once tried it when a current figure exists. Copy the figure exactly as published. Never convert, scale or work out a number for the area yourself: a national figure is fine and is applied to the area later. Prefer the newest national survey. Count the people described, not related groups. When nothing is published, give your best honest range as "percent" and leave "url" empty.${q.countOnly ? ` Always answer with "count": how many ${q.unit} there are.` : ""}`,
    messages: [{ role: "user", content: `Market: ${q.text.slice(0, 200)}${second ? `\nSearch for the national share first: "percent of adults who ..." survey. Open the page and copy its figure.` : ""}` }],
  });
  const o = readJson(r.text) as { percent?: unknown; count?: unknown; where?: unknown; why?: unknown; label?: unknown; url?: unknown; of?: unknown; time?: unknown; exact?: unknown } | null;
  if (!o || typeof o !== "object") return null;
  const pc = q.countOnly ? null : pair(o.percent), n = pc ? null : pair(o.count);
  const raw = pc ?? n;
  if (!raw) return null;
  const of = o.where === "local" ? q.base : q.national;
  const share = pc ?? (of > 0 ? n!.map((x) => (x / of) * 100) as [number, number] : null);
  if (!share || share[1] > 100) return null;
  const url = r.pages ? seenUrl(o.url, r.pages) : undefined;
  // A share of young people, or of people who once tried it, would inflate the market.
  const fits = !narrower(line(o.of, 160), q.text) && o.time !== "ever";
  const checked = !!url && fits && raw.every((x) => figureIn(x, pc ? "percent" : "count", r.pages!));
  const tidy = (x: number) => Number(x.toPrecision(3));
  return { low: tidy(share[0]), high: tidy(share[1]), why: line(o.why, 140), checked, ...(o.exact === false ? { broad: true } : {}), searched: !!r.pages, ...(checked ? { source: { label: line(o.label, 60) || new URL(url!).host, url: url! } } : {}) };
}

const VAGUE = /google business|\bseo\b|social media|local (?:partners?|business(?:es)?|events?)$|search engine|word of mouth|^(?:facebook|instagram|tiktok|google|email)(?: ads?| groups?| marketing)?$/i;

/** Named places, groups and events where these people already are. Anything the model didn't see on the web is left out. */
export async function findPlacesToReach(ask: Ask, q: { text: string; area: string; sells?: string }): Promise<FoundPlace[]> {
  const r = await ask({
    system: `Find where a small business with little money can meet a market in person or online. Search the web when you can. Give 5 named, currently active places in or near the area, of different kinds: a club or association, a shop they use, a yearly event, a venue, an online group for that area. Reply with a JSON array only:
[{"name":"its real name","why":"what draws them there, 8 words at most","first":"one concrete step for the seller, 14 words at most","url":"its own page"}]
The reader sells to this market and does not belong to it. "first" is how they get in front of these people there: ask to put up a flyer, sponsor a night, offer members a deal, leave samples. Never tell them to shop, take lessons or join as a customer. Never give a date.
Best first. Only name what you saw in search results or are sure exists. Skip anything closed. Never give general advice such as SEO, social media, Google Business Profile or "local partners". Never add statistics.`,
    messages: [{ role: "user", content: `Market: ${q.text.slice(0, 200)}\nArea: ${q.area}${q.sells ? `\nWe sell: ${q.sells.slice(0, 120)}` : ""}` }],
  }, { mustSearch: true });
  const j = readJson(r.text);
  const list = Array.isArray(j) ? j : Object.values((j ?? {}) as Record<string, unknown>).find(Array.isArray) ?? [];
  const names = new Set<string>(), out: FoundPlace[] = [];
  for (const x of list as Record<string, unknown>[]) {
    const name = line(x?.name, 80), first = undated(line(x?.first, 140)), key = name.toLowerCase();
    if (!name || !first || SHOPPER.test(first) || VAGUE.test(name) || names.has(key)) continue;
    const url = r.pages ? seenUrl(x.url, r.pages) : undefined;
    if (r.pages && !url && !r.pages.toLowerCase().includes(key)) continue;
    names.add(key);
    out.push({ name, why: line(x.why, 90), first, checked: !!r.pages, ...(url ? { url } : {}) });
  }
  return out.slice(0, 5);
}
