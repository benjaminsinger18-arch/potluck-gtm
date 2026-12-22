import type { Account } from "@potluck/core";
import type { Target } from "./types";
import { milesBetween } from "./util";

const norm = (s?: string) => (s ?? "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
  .replace(/\b(the|llc|inc|ltd|co|corp|pc|pllc|llp|dds|dmd|dvm|and)\b/g, " ").replace(/[^\p{L}\p{N}]+/gu, "");
/** Street without the suite or the ending, so "5 Main Street" equals "5 Main St Ste 2". "St James" keeps its "St". */
const street = (s?: string) => (s ?? "").toLowerCase().replace(/[,#].*$/, "").replace(/\b(suite|ste|unit|apt|floor|fl)\b.*$/, "").replace(/[.\s]+$/, "")
  .replace(/\s(street|avenue|road|boulevard|drive|lane|highway|st|ave|rd|blvd|dr|ln|hwy)$/, "").replace(/[^a-z0-9]+/g, "");

/** Same business? Never on the name alone: two towns can each have an "Animal Hospital". */
export function sameTarget(a: Target, b: Target): boolean {
  if (a.id === b.id) return true;
  const sameName = !!norm(a.name) && norm(a.name) === norm(b.name);
  const sameStreet = !!street(a.address) && street(a.address) === street(b.address) && (!a.zip || !b.zip || a.zip.slice(0, 5) === b.zip.slice(0, 5));
  const located = [a.lat, a.lon, b.lat, b.lon].every((n) => n !== undefined);
  const gap = located ? milesBetween({ lat: a.lat!, lon: a.lon! }, { lat: b.lat!, lon: b.lon! }) : null;
  const close = gap !== null && gap < 0.3;
  const apart = gap !== null && gap > 1;
  // Without map points, two different streets with one phone are two offices.
  const offices = gap === null && !!street(a.address) && !!street(b.address) && !sameStreet;
  if (a.phone && a.phone === b.phone && !apart && !offices) return true;
  if (a.website && a.website === b.website && (close || sameStreet || (sameName && !apart && (!a.address || !b.address)))) return true;
  if (!sameName) return false;
  if (sameStreet || close) return true;
  // One side has no street or map point: the town has to settle it.
  const thin = (!a.address && a.lat === undefined) || (!b.address && b.lat === undefined);
  return thin && !!a.city && a.city.toLowerCase() === b.city?.toLowerCase();
}

const rank = (t: Target) => (t.miles !== undefined ? 1 : 0);

function join(a: Target, b: Target): Target {
  const [x, y] = rank(b) > rank(a) ? [b, a] : [a, b];
  const filled = Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined && v !== ""));
  return { ...y, ...filled, sources: [...new Set([...a.sources, ...b.sources])] } as Target;
}

export function mergeTargets(lists: Target[][]): Target[] {
  const out: Target[] = [];
  for (const t of lists.flat()) {
    const i = out.findIndex((o) => sameTarget(o, t));
    if (i >= 0) out[i] = join(out[i]!, t); else out.push({ ...t });
  }
  return out;
}

/** Best guess: no chain tag, and the name isn't repeated three or more times in this list. */
export function independents(all: Target[]): Set<string> {
  const n = new Map<string, number>();
  for (const t of all) n.set(norm(t.name), (n.get(norm(t.name)) ?? 0) + 1);
  return new Set(all.filter((t) => !t.brand && n.get(norm(t.name))! < 3).map((t) => t.id));
}

export interface FitWeights { phone: number; website: number; near: number; independent: number; sources: number }
export const DEFAULT_FIT: FitWeights = { phone: 30, website: 20, near: 20, independent: 20, sources: 10 };

/** 0-100 from facts on screen. Each reason names one that counted. */
export function fitOf(t: Target, w: FitWeights, miles: number, independent: boolean): { score: number; why: string[] } {
  const total = w.phone + w.website + w.near + w.independent + w.sources;
  if (total <= 0) return { score: 0, why: [] };
  const why: string[] = [];
  let n = 0;
  const add = (pts: number, label: string) => { if (pts > 0) { n += pts; why.push(label); } };
  if (t.phone) add(w.phone, "Phone");
  if (t.website) add(w.website, "Website");
  if (t.miles !== undefined) add(w.near * Math.max(0, 1 - t.miles / miles), `${t.miles} mi`);
  if (independent) add(w.independent, "Independent");
  const lists = new Set(t.sources.map((s) => (s === "overpass" ? "osm" : s))).size;
  if (lists > 1) add(w.sources, `${lists} sources`);
  return { score: Math.round((n / total) * 100), why };
}

const slug = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");

export const placeId = (t: Target) => [`${slug(t.name)}@${slug(t.zip ?? t.city ?? (t.lat !== undefined && t.lon !== undefined ? `${t.lat.toFixed(2)},${t.lon.toFixed(2)}` : t.id))}`, street(t.address)].filter(Boolean).join("-");

/** Row for Companies. `place_id` keeps same-named businesses in different places apart there. */
export function targetToAccount(t: Target, category: string): Account {
  const place_id = placeId(t);
  const fields: Account["fields"] = { industry: category.toLowerCase(), place_id };
  const put = (k: string, v: string | number | undefined) => { if (v !== undefined && v !== "") fields[k] = v; };
  put("phone", t.phone); put("address", t.address); put("city", t.city); put("state", t.state); put("zip", t.zip); put("distance_mi", t.miles);
  put("found_in", t.sources.join(", "));
  Object.assign(fields, t.extra?.fields);
  const lists = Object.fromEntries(Object.entries(t.extra?.lists ?? {}).filter(([, v]) => v.length));
  return { id: place_id, name: t.name, ...(t.website ? { domain: t.website } : {}), fields, ...(Object.keys(lists).length ? { lists } : {}), updatedAt: new Date().toISOString() };
}
