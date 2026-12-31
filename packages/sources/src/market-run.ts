import { ALL_STATES, CATEGORIES, SEGMENTS, channelsFor, countOnly, fromReading, parseMarket, shareFor, unitOf, type MarketQuery, type Reading } from "@potluck/core";
import { findPlacesToReach, findShare, readMarket, type Ask, type FoundShare } from "@potluck/ai";
import type { SourceContext } from "./types";
import { fetchBase, type MarketBase } from "./market-data";
import { findPlaces } from "./discover/place";
import { nearby } from "./discover/osm";

export interface Tip { name: string; why: string; first: string; url?: string }
export interface MarketAnswer {
  text: string; q: MarketQuery; base: MarketBase;
  /** 0 to 1. Missing when nobody could say. */
  share?: { low: number; high: number };
  /** "source": built-in published share. "web": looked up. "guess": the AI's estimate. */
  from: "source" | "web" | "guess" | "none";
  found?: FoundShare;
  tips: Tip[];
  /** Why the AI couldn't read the sentence. */
  issue?: string;
  /** Still looking on the web. */
  checking: boolean;
}
export interface MarketAi { quick: Ask; search?: Ask; /** Web search without the pages it read. */ find?: Ask }

const WEB_MS = 75_000;
const sum = (b: MarketBase) => b.rows.reduce((n, r) => n + r.value, 0);
/** Two names for one place: "Fuller's Guitar" and "Fullers Guitar Shop". */
const alike = (a: string, b: string) => { const f = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, ""), x = f(a), y = f(b); return x.includes(y) || y.includes(x); };

/**
 * Sizes any description. The AI reads the sentence, the Census counts, and a first answer goes out at once.
 * Web search then replaces the estimate with a published figure and adds clubs and events. When search is used up, the first answer stands.
 */
export async function answerMarket(text: string, ai: MarketAi | null, ctx: SourceContext, onUpdate: (a: MarketAnswer) => void): Promise<MarketAnswer> {
  /** Kept for a day, so asking twice costs nothing. */
  const kept = async <T,>(what: string, get: () => Promise<T | null>): Promise<T | null> => {
    const key = `market:${what}:${text.trim().toLowerCase()}`, hit = (await ctx.cache?.get(key)) as T | undefined;
    if (hit) return hit;
    const v = await get();
    if (v && !ctx.signal?.aborted) await ctx.cache?.set(key, v);
    return v;
  };
  const stop = () => { if (ctx.signal?.aborted) throw new DOMException("Aborted", "AbortError"); };

  let read: Reading | null = null, why = "";
  if (ai) {
    const raw = await kept("read", () => readMarket(ai.quick, text, SEGMENTS, CATEGORIES)).catch((e: Error) => { if (/^(Invalid key|Blocked)/.test(e.message)) throw e; why = e.message; return undefined; });
    stop();
    if (raw !== undefined) { read = fromReading(raw, text); if (!read) throw new Error("Who are they?"); }
  }
  const q = read?.q ?? parseMarket(text);
  const base = await fetchBase(q, ctx).catch((e: Error) => { throw why && !ctx.signal?.aborted ? new Error(why) : e; }), area = base.area ?? q.label;
  stop();
  const only = countOnly(q), pop = sum(base);
  const byCount = read?.count && read.count.high <= pop ? { low: read.count.low / pop, high: read.count.high / pop } : undefined, byShare = only ? undefined : read?.guess;
  const mid = (x?: { low: number; high: number }) => (x ? x.low + x.high : 0);
  // Asked both ways, models guess low: against nine known figures the larger answer was the closer one each time.
  const known = shareFor(q), share = known ?? (mid(byCount) > mid(byShare) ? byCount : byShare);
  let a: MarketAnswer = {
    text, q, base, ...(share ? { share } : {}), from: known ? "source" : share ? "guess" : "none",
    tips: read ? read.ways : !q.loose && (q.segment || q.category) ? channelsFor(q) : [], checking: !!read,
    // The AI was busy: the count still stands, and `loose` names what it leaves out.
    ...(ai && !read && (q.loose || !(q.segment || q.category)) ? { issue: why || "No answer" } : {}),
  };
  const put = (x: Partial<MarketAnswer>) => { if (!ctx.signal?.aborted) { a = { ...a, ...x }; onUpdate(a); } };
  put({});
  if (!ai || !read) return a;

  // A busy search can ask to wait for minutes. The first answer is on screen, so it only gets this long.
  const limit = new AbortController(), end = () => limit.abort(), timer = setTimeout(end, WEB_MS);
  ctx.signal?.addEventListener("abort", end, { once: true });
  const search: Ask | undefined = ai.search && ((p, o) => ai.search!(p, { ...o, signal: limit.signal }));
  let near: Tip[] = [], web: Tip[] = [];
  const show = () => put({ tips: [...web, ...near.filter((n) => !web.some((w) => alike(w.name, n.name)))].slice(0, 5).concat(read?.ways ?? []).slice(0, 5) });
  const around = async () => {
    const kinds = read?.kinds ?? [];
    if (!kinds.length || !read?.city) return;
    const c = (await findPlaces(read.city, ctx))[0];
    if (!c) return;
    const used = new Map<string, number>();
    near = (await nearby(kinds.map((k) => k.tag), c, 3, ctx)).map(({ tag, t }) => {
      const k = kinds.find((x) => x.tag === tag)!, n = used.get(tag) ?? 0;
      used.set(tag, n + 1); // a new step for each place of one kind
      return { name: t.name, why: k.why, first: k.steps[n % k.steps.length]!, url: t.website ? `https://${t.website.replace(/^https?:\/\//, "")}` : `https://www.openstreetmap.org/${{ N: "node", W: "way", R: "relation" }[t.id[0]!] ?? "node"}/${t.id.slice(1)}` };
    });
    show();
  };
  const lookUp = async () => {
    if (known) return;
    const nat = q.country && !q.abroad ? base : await fetchBase(q.country ? { ...q, abroad: undefined } : { ...q, place: undefined, counties: undefined, states: ALL_STATES }, ctx);
    const unit = unitOf(q) === "people" && !q.country ? "people 18 and over" : unitOf(q);
    const f = await kept<FoundShare>("share", async () => { const x = await findShare(search ?? ai.quick, { text, area, unit, base: sum(base), national: sum(nat), nation: q.country ?? "the US", countOnly: only }); return x?.checked || !a.share ? x : null; });
    // The first estimate read the whole sentence, so only a figure seen on its page replaces it.
    if (f) put({ found: f, share: { low: f.low / 100, high: f.high / 100 }, from: f.checked ? "web" : "guess" });
  };
  const meet = async () => {
    if (!search) return;
    const l = await kept("places", async () => { const x = await findPlacesToReach(search, { text, area }); return x.length ? x : null; });
    if (l) { web = l.map(({ checked: _c, ...t }) => t); show(); }
  };
  await Promise.allSettled([around(), lookUp(), meet()]);
  clearTimeout(timer); ctx.signal?.removeEventListener("abort", end);
  stop();
  if (!a.tips.length && (q.segment || q.category)) put({ tips: channelsFor(q) });
  put({ checking: false });
  return a;
}
