import type { SourceContext } from "../types";
import type { Place, Target } from "./types";

export const sleep = (ms: number, signal?: AbortSignal) => new Promise<void>((ok, no) => {
  if (signal?.aborted) return no(new DOMException("Stopped", "AbortError"));
  const t = setTimeout(() => { signal?.removeEventListener("abort", stop); ok(); }, ms);
  const stop = () => { clearTimeout(t); no(new DOMException("Stopped", "AbortError")); };
  signal?.addEventListener("abort", stop, { once: true });
});

/** Same context, but each try gets `limit` ms, and busy answers (429, 5xx, timeouts, dropped connections) are tried again after each wait. A stop never retries. */
export function withRetry(ctx: SourceContext, waits = [1000, 3000], limit = 12_000): SourceContext {
  const once = async (input: RequestInfo | URL, init?: RequestInit) => {
    const ctl = new AbortController();
    const stop = () => ctl.abort();
    if (ctx.signal?.aborted) ctl.abort();
    ctx.signal?.addEventListener("abort", stop, { once: true });
    const t = setTimeout(stop, limit);
    try {
      const res = await ctx.fetch(input, { ...init, signal: ctl.signal });
      // Read the body inside the time limit too: a server can send headers and then stall.
      const body = await res.arrayBuffer();
      return new Response([204, 304].includes(res.status) ? null : body, { status: res.status, headers: res.headers });
    } finally { clearTimeout(t); ctx.signal?.removeEventListener("abort", stop); }
  };
  const f: typeof fetch = async (input, init) => {
    for (let i = 0; ; i++) {
      const last = i >= waits.length;
      try {
        const res = await once(input, init);
        if (last || !(res.status === 429 || res.status >= 500)) return res;
      } catch (e) {
        if (last || (e as Error).name === "BlockedError" || ctx.signal?.aborted) throw e;
      }
      await sleep(waits[i]!, ctx.signal);
    }
  };
  return { ...ctx, fetch: f };
}

const EARTH_MI = 3958.8;
export function milesBetween(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_MI * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Square around a place, for sources that filter by latitude and longitude. */
export function box(p: Place, miles: number) {
  const dLat = miles / 69, dLon = miles / (69 * Math.max(0.1, Math.cos((p.lat * Math.PI) / 180)));
  const f = (n: number) => Number(n.toFixed(4));
  return { south: f(p.lat - dLat), north: f(p.lat + dLat), west: f(p.lon - dLon), east: f(p.lon + dLon) };
}

export function near(t: Target, p: Place, miles: number): Target | null {
  if (t.lat === undefined || t.lon === undefined || !Number.isFinite(t.lat) || !Number.isFinite(t.lon)) return t;
  const m = milesBetween(p, { lat: t.lat, lon: t.lon });
  return m <= miles ? { ...t, miles: Math.round(m * 10) / 10 } : null;
}

/** US numbers as (401) 555-0123; others as listed. The first number when several are given. */
export function cleanPhone(v?: string | null): string | undefined {
  // "+49 (0) 7157/97-0" and "004971579700" are both +49 7157 970.
  const all = v?.trim().replace(/^00(?=[2-9])/, "+").replace(/^\+\s+/, "+");
  if (all && /^\+(?!1\b|1[\s.(-]|1\d{10}\b)/.test(all)) {
    const n = all.split(/[;,]|\s\/\s*\+/)[0]!.replace(/\(0\)/, " ").replace(/(?:ext|x).*$/i, "").replace(/[^\d+]+/g, " ").trim(), d = n.replace(/\D/g, "");
    return d.length < 8 || d.length > 15 ? undefined : n.includes(" ") ? n : `+${d.replace(/^(7|2[1-69]\d|3[578]\d|42\d|5[09]\d|6[789]\d|8[0578]\d|9[679]\d|\d\d)/, "$1 ")}`;
  }
  const one = all?.split(/[;,/]/)[0]?.trim();
  if (!one) return undefined;
  const d = one.replace(/(?:ext|x).*$/i, "").replace(/\D/g, "");
  const us = d.length === 11 && d[0] === "1" ? d.slice(1) : d;
  if (us.length === 10 && !/^\+(?!1)/.test(one)) return `(${us.slice(0, 3)}) ${us.slice(3, 6)}-${us.slice(6)}`;
  return d.length >= 7 ? one : undefined;
}

/** Host name only ("www.acme.com/x" -> "acme.com"). Social pages aren't a company's own site. */
export function cleanSite(v?: string | null): string | undefined {
  const one = v?.trim().split(/[;,\s]/)[0];
  if (!one) return undefined;
  try {
    const h = new URL(/^https?:\/\//i.test(one) ? one : `https://${one}`).hostname.toLowerCase().replace(/^www\./, "");
    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(h) || /(^|\.)(facebook|instagram|yelp|twitter|x|linkedin|tiktok|google|linktr)\.(com|ee)$/.test(h)) return undefined;
    return h;
  } catch { return undefined; }
}

/** "MAIN STREET DENTAL, LLC" -> "Main Street Dental, LLC". Mixed-case names stay as they are. */
export function niceName(n: string): string {
  if (n !== n.toUpperCase()) return n.trim();
  return n.trim().toLowerCase().replace(/(^|[\s\-/&(.])(\p{L})/gu, (_m, a: string, b: string) => a + b.toUpperCase())
    .replace(/\b(O|D)'(\p{L})(?=\p{L}{2})/gu, (_m, a: string, b: string) => `${a}'${b.toUpperCase()}`) // O'Fallon, D'Angelo, but Denny's
    .replace(/\b(llc|pc|pllc|llp|lp|dds|dmd|md|od|dc|ri|usa|ii|iii)\b/gi, (m) => m.toUpperCase())
    // Initials have no vowels: CDW, KFC, CVS. Shortened words don't either: St, Mt, Dr.
    .replace(/\b[b-df-hj-np-tv-xz]{2,4}\b/gi, (m) => (/^(?:st|mt|ft|dr|mr|mrs|ms|jr|sr|rd|ltd|ctr|cntr|pt|nd|th|bldg|mfg|mgmt|mktg|svc|svcs|tr|sq|blvd|hwy|plc|grp|ntl|intl|dept)$/i.test(m) ? m : m.toUpperCase()));
}

/** Nominatim's rule: one request a second. The queue is shared by every search in this tab. */
let lane: Promise<unknown> = Promise.resolve();
let lastCall = 0;
export const NOMINATIM_GAP_MS = 1100;
export function politely(ctx: SourceContext): SourceContext {
  const f: typeof fetch = (input, init) => {
    const run = lane.then(async () => {
      const wait = lastCall + NOMINATIM_GAP_MS - Date.now();
      if (wait > 0) await sleep(wait, ctx.signal);
      lastCall = Date.now();
      return ctx.fetch(input, init);
    });
    lane = run.catch(() => undefined);
    return run;
  };
  return { ...ctx, fetch: f };
}
