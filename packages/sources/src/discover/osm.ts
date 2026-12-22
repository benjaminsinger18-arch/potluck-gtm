import { stateByName } from "@potluck/core";
import type { SourceContext } from "../types";
import { cachedJson } from "../types";
import type { PhotonJson } from "./place";
import type { Discoverer, FindQuery, Target } from "./types";
import { box, cleanPhone, cleanSite, near, politely, sleep, withRetry } from "./util";

const KM = 1.609344;
/** Photon never returns more than this for one circle. */
const CAP = 50;
const MAX_CALLS = 9;
const CIRCLE_GAP_MS = 250;

interface Circle { lat: number; lon: number; km: number }

/** Seven half-size circles that together cover one circle: one in the middle, six around it. */
export function splitCircle(c: Circle): Circle[] {
  const r = c.km / 2, d = (c.km * Math.sqrt(3)) / 2;
  const ring = Array.from({ length: 6 }, (_, i) => {
    const a = (i * Math.PI) / 3;
    return { lat: c.lat + (d * Math.sin(a)) / 111.32, lon: c.lon + (d * Math.cos(a)) / (111.32 * Math.cos((c.lat * Math.PI) / 180)), km: r };
  });
  return [{ lat: c.lat, lon: c.lon, km: r }, ...ring];
}

type PhotonHit = PhotonJson["features"][number] & { properties: { osm_type: string; osm_id: number; street?: string; housenumber?: string } };

function fromPhoton(f: PhotonHit): Target | null {
  const p = f.properties;
  if (!p.name) return null;
  const [lon, lat] = f.geometry.coordinates;
  const street = [p.housenumber, p.street].filter(Boolean).join(" ");
  const state = p.countrycode === "US" ? stateByName(p.state)?.code ?? p.state : p.state;
  return { id: `${p.osm_type}${p.osm_id}`, name: p.name, lat, lon, ...(street ? { address: street } : {}), ...(p.city ? { city: p.city } : {}), ...(state ? { state } : {}), ...(p.postcode ? { zip: p.postcode } : {}), sources: ["osm"] };
}

async function circle(tag: string, c: Circle, ctx: SourceContext): Promise<PhotonHit[]> {
  const j = (await cachedJson(ctx, `https://photon.komoot.io/reverse?lat=${c.lat.toFixed(4)}&lon=${c.lon.toFixed(4)}&radius=${c.km.toFixed(1)}&limit=${CAP}&lang=en&osm_tag=${encodeURIComponent(tag)}`)) as { features?: PhotonHit[] } | null;
  if (!Array.isArray(j?.features)) throw new Error("Unexpected answer");
  return j.features;
}

type Nom = { osm_type: string; osm_id: number; address?: Record<string, string>; extratags?: Record<string, string> | null };

const streetOf = (a: Record<string, string>) => ({ street: [a.house_number, a.road].filter(Boolean).join(" "), city: a.city ?? a.town ?? a.village, zip: a.postcode });

/** Named places of a few kinds, nearest first, taken in turn so one kind doesn't fill the list. */
export async function nearby(tags: string[], c: { lat: number; lon: number }, max: number, ctx: SourceContext): Promise<{ tag: string; t: Target }[]> {
  let down = 0;
  let lists = await Promise.all(tags.map((tag) => circle(tag, { ...c, km: 30 }, withRetry(ctx, [800])).then((l) => l.map(fromPhoton).filter((t): t is Target => !!t && t.name.length > 2), () => { down++; return [] as Target[]; })));
  if (down === tags.length && !ctx.signal?.aborted) lists = await overpassNear(tags, c, ctx).catch(() => lists);
  const out: { tag: string; t: Target }[] = [], names = new Set<string>();
  for (let i = 0; i < 6 && out.length < max; i++) lists.forEach((l, k) => { const t = l[i]; if (t && out.length < max && !names.has(t.name.toLowerCase())) { names.add(t.name.toLowerCase()); out.push({ tag: tags[k]!, t }); } });
  const full = new Map((await addDetails(out.map((x) => x.t), ctx)).map((t) => [t.id, t]));
  return out.map((x) => ({ ...x, t: full.get(x.t.id) ?? x.t }));
}

/** The same places from Overpass, for when Photon is down. One call for all kinds. It is often busy, hence the retries. */
async function overpassNear(tags: string[], c: { lat: number; lon: number }, ctx: SourceContext): Promise<Target[][]> {
  const at = `around:30000,${c.lat.toFixed(4)},${c.lon.toFixed(4)}`;
  const q = `[out:json][timeout:12];(${tags.map((t) => { const [k, v] = t.split(":"); return `nwr["${k}"="${v}"]["name"](${at});`; }).join("")});out tags center 200;`;
  const j = (await cachedJson(withRetry(ctx, [1500, 3000], 13_000), `https://overpass-api.de/api/interpreter?data=${encodeURIComponent(q)}`)) as Over | null;
  const far = (e: { lat?: number; lon?: number; center?: { lat: number; lon: number } }) => { const p = e.center ?? e; return ((p.lat ?? 0) - c.lat) ** 2 + (((p.lon ?? 0) - c.lon) * Math.cos((c.lat * Math.PI) / 180)) ** 2; };
  const all = [...(j?.elements ?? [])].sort((a, b) => far(a) - far(b));
  return tags.map((t) => { const [k, v] = t.split(":"); return all.filter((e) => e.tags?.[k!] === v && (e.tags?.name?.length ?? 0) > 2).map((e): Target => ({ id: `${e.type[0]!.toUpperCase()}${e.id}`, name: e.tags!.name!, sources: ["overpass"] })); });
}

/** Phone, website, chain and full address for up to 50 places per call. Failure only means those stay empty. */
async function addDetails(list: Target[], ctx: SourceContext): Promise<Target[]> {
  const slow = withRetry(politely(ctx));
  const by = new Map(list.map((t) => [t.id, t]));
  for (let i = 0; i < list.length; i += 50) {
    const ids = list.slice(i, i + 50).map((t) => t.id).join(",");
    let rows: Nom[];
    try { rows = (await cachedJson(slow, `https://nominatim.openstreetmap.org/lookup?osm_ids=${ids}&format=jsonv2&extratags=1&addressdetails=1&accept-language=en`)) as Nom[]; }
    catch (e) { if (ctx.signal?.aborted) throw e; break; }
    if (!Array.isArray(rows)) break;
    for (const r of rows) {
      const id = `${r.osm_type[0]!.toUpperCase()}${r.osm_id}`;
      const t = by.get(id);
      if (!t) continue;
      const x = r.extratags ?? {}, a = r.address ?? {};
      by.set(id, details(t, x, streetOf(a)));
    }
  }
  return [...by.values()];
}

function details(t: Target, x: Record<string, string>, a: { street?: string; city?: string; zip?: string }): Target {
  const phone = cleanPhone(x.phone ?? x["contact:phone"] ?? x["contact:mobile"]);
  const website = cleanSite(x.website ?? x["contact:website"] ?? x.url);
  const brand = x.brand ?? (x["brand:wikidata"] ? t.name : undefined);
  return { ...t, ...(phone ? { phone } : {}), ...(website ? { website } : {}), ...(brand ? { brand } : {}),
    ...(!t.address && a.street ? { address: a.street } : {}), ...(!t.city && a.city ? { city: a.city } : {}), ...(!t.zip && a.zip ? { zip: a.zip } : {}) };
}

export const osmFinder: Discoverer = {
  id: "osm",
  label: "OpenStreetMap",
  hosts: ["photon.komoot.io", "nominatim.openstreetmap.org"],
  browser: true,
  supports: (c) => c.osm.length > 0,
  async find(q, raw) {
    // Photon first: fast and covers the whole circle. It turns away bursts, so calls go one at a time.
    const ctx = withRetry(raw, [1500]);
    const start: Circle = { lat: q.place.lat, lon: q.place.lon, km: q.miles * KM };
    const got = new Map<string, Target>();
    const keep = (hits: PhotonHit[]) => { for (const h of hits) { const t = fromPhoton(h); const n = t && near(t, q.place, q.miles); if (n) got.set(n.id, n); } };
    let calls = 0;
    const full: string[] = [];
    try {
      for (const tag of q.category.osm) {
        const h = await circle(tag, start, ctx);
        calls++; keep(h);
        if (h.length >= CAP) full.push(tag);
      }
    } catch (e) {
      if (raw.signal?.aborted) throw e;
      if (!got.size) return viaNominatim(q, raw);
    }
    // A full answer means more are out there: search smaller circles, up to nine calls in all.
    try {
      for (const { tag, c } of full.flatMap((t) => splitCircle(start).map((c) => ({ tag: t, c }))).slice(0, Math.max(0, MAX_CALLS - calls))) {
        await sleep(CIRCLE_GAP_MS, raw.signal);
        keep(await circle(tag, c, withRetry(raw, [])));
      }
    } catch (e) { if (raw.signal?.aborted) throw e; /* keep what we have */ }
    return addDetails([...got.values()], raw);
  },
};

type NomHit = Nom & { lat: string; lon: string; name?: string; category: string; type: string; place_id: number };

/** Backup when Photon is down: up to 80 places per kind, phone and website included. */
async function viaNominatim(q: FindQuery, raw: SourceContext): Promise<Target[]> {
  const ctx = withRetry(politely(raw)), b = box(q.place, q.miles);
  const got = new Map<string, Target>();
  for (const tag of q.category.osm.slice(0, 3)) {
    const [key, value] = tag.split(":") as [string, string];
    const seen: number[] = [];
    for (let page = 0; page < 2; page++) {
      const rows = (await cachedJson(ctx, `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(`[${value}]`)}&viewbox=${b.west},${b.north},${b.east},${b.south}&bounded=1&limit=40&format=jsonv2&extratags=1&addressdetails=1&accept-language=en${seen.length ? `&exclude_place_ids=${seen.join(",")}` : ""}`)) as NomHit[] | null;
      if (!Array.isArray(rows)) throw new Error("Unexpected answer");
      for (const r of rows) {
        seen.push(r.place_id);
        if (!r.name || r.category !== key || r.type !== value) continue;
        const a = r.address ?? {};
        const state = a.country_code === "us" ? stateByName(a.state)?.code ?? a.state : a.state;
        const t = near(details({ id: `${r.osm_type[0]!.toUpperCase()}${r.osm_id}`, name: r.name, lat: Number(r.lat), lon: Number(r.lon), ...(state ? { state } : {}), sources: ["osm"] }, r.extratags ?? {}, streetOf(a)), q.place, q.miles);
        if (t) got.set(t.id, t);
      }
      if (rows.length < 40) break;
    }
  }
  return [...got.values()];
}

type Over = { elements?: { type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }[] };

/** The full OpenStreetMap database. Often overloaded, so it gets one try and only ever adds to the list above. */
export const overpassFinder: Discoverer = {
  id: "overpass",
  label: "OpenStreetMap, full",
  hosts: ["overpass-api.de"],
  browser: true,
  supports: (c) => c.osm.length > 0,
  async find(q: FindQuery, ctx) {
    const m = Math.round(q.miles * KM * 1000);
    const parts = q.category.osm.map((t) => { const [k, v] = t.split(":"); return `nwr["${k}"="${v}"]["name"](around:${m},${q.place.lat.toFixed(4)},${q.place.lon.toFixed(4)});`; }).join("");
    const ctl = new AbortController();
    const stop = () => ctl.abort();
    ctx.signal?.addEventListener("abort", stop, { once: true });
    const timer = setTimeout(stop, 9_000);
    try {
      const j = (await cachedJson({ ...ctx, signal: ctl.signal }, `https://overpass-api.de/api/interpreter?data=${encodeURIComponent(`[out:json][timeout:8];(${parts});out tags center 500;`)}`)) as Over | null;
      if (!Array.isArray(j?.elements)) throw new Error("Unexpected answer");
      return j.elements.flatMap((e) => {
        const x = e.tags ?? {}, lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon;
        if (!x.name) return [];
        const base: Target = { id: `${e.type[0]!.toUpperCase()}${e.id}`, name: x.name, ...(lat !== undefined && lon !== undefined ? { lat, lon } : {}), ...(x["addr:state"] ? { state: x["addr:state"] } : {}), sources: ["overpass"] };
        const t = near(details(base, x, { street: [x["addr:housenumber"], x["addr:street"]].filter(Boolean).join(" "), city: x["addr:city"], zip: x["addr:postcode"] }), q.place, q.miles);
        return t ? [t] : [];
      });
    } finally { clearTimeout(timer); ctx.signal?.removeEventListener("abort", stop); }
  },
};
