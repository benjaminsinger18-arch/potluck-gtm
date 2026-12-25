import { stateByCode, stateByName, type Story } from "@potluck/core";
import type { SourceContext } from "../types";
import { sleep } from "./util";

export const NEWS_HOSTS = ["api.gdeltproject.org"];
/** GDELT asks for one search every 5 seconds, and answers 429 for a while when they come faster. */
const GAP = 8000;
let last = 0;
const EVENTS = "(expansion OR expands OR opens OR \"breaks ground\" OR raises OR funding OR awarded OR wins OR contract OR upgrade OR \"new facility\")";

const clean = (t: string) => t.replace(/\s+([,.:;!?)%])/g, "$1").replace(/([($])\s+/g, "$1").replace(/(\w) - (?=[a-z])/gi, "$1-").replace(/(\d)([,.]) (?=\d)/g, "$1$2").replace(/\s*\|.*$/, "").replace(/\s+/g, " ").trim();

/** Where to look: a US state, the whole US, or somewhere else by name. */
export function placeOf(where: string): { us: boolean; state?: string; name: string } {
  const w = where.trim(), s = stateByCode(w) ?? stateByName(w);
  if (s) return { us: true, state: s.code, name: s.name };
  return { us: !w || /^(the )?(us|u\.s\.a?\.?|usa|united states( of america)?|america)$/i.test(w), name: w || "United States" };
}

/** Headlines of the last six months about a kind of company growing or building, newest first, each story once. */
export async function findNews(ctx: SourceContext, words: string[], where: string): Promise<Story[]> {
  const terms = [...new Set(words.map((w) => w.replace(/["()]/g, "").trim()).filter((w) => w.length > 3))].slice(0, 4).map((w) => `"${w}"`);
  if (!terms.length) return [];
  const p = placeOf(where);
  const q = [terms.length > 1 ? `(${terms.join(" OR ")})` : terms[0], EVENTS, "sourcelang:eng", p.us ? "sourcecountry:US" : `"${p.name.replace(/"/g, "")}"`, p.state ? `"${p.name}"` : ""].filter(Boolean).join(" ");
  const url = `https://api.gdeltproject.org/api/v2/doc/doc?${new URLSearchParams({ query: q, mode: "artlist", format: "json", maxrecords: "100", timespan: "6m", sort: "hybridrel" })}`;
  const hit = await ctx.cache?.get(`news:${url}`);
  if (hit) return hit as Story[];
  let list: { title?: string; url?: string; seendate?: string }[] | null = null;
  for (let i = 0; i < 2 && !list; i++) {
    const pause = Math.max(0, last + GAP * (i + 1) - Date.now());
    last = Date.now() + pause;
    if (pause) await sleep(pause, ctx.signal);
    // In a browser "too fast" looks like a dropped connection: that answer lacks the header that lets a page read it.
    const res = await ctx.fetch(url, { signal: ctx.signal ? AbortSignal.any([ctx.signal, AbortSignal.timeout(20_000)]) : AbortSignal.timeout(20_000) })
      .catch((e: Error) => { if (ctx.signal?.aborted || e.name === "BlockedError") throw e; return null; });
    last = Date.now();
    if (!res || res.status === 429 || res.status >= 500) continue;
    if (!res.ok) throw new Error(`News returned ${res.status}`);
    // Refusals come back as a sentence, not as JSON.
    const text = await res.text();
    try { list = (JSON.parse(text) as { articles?: typeof list }).articles ?? []; } catch { /* asked too fast, most likely: try again, and keep nothing */ }
  }
  if (!list) throw new Error("News is busy");
  const seen = new Set<string>();
  const out = list.flatMap((a): Story[] => {
    const title = clean(a.title ?? ""), key = title.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 40), d = a.seendate ?? "";
    if (title.length < 20 || !/^https?:\/\//.test(a.url ?? "") || seen.has(key)) return [];
    seen.add(key);
    return [{ title: title.slice(0, 200), url: a.url!, date: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` }];
  }).sort((a, b) => b.date.localeCompare(a.date));
  await ctx.cache?.set(`news:${url}`, out);
  return out;
}
