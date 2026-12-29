import type { Account, ScoredAccount } from "./types";
import { getField } from "./rules";

export interface FeatureDef {
  field: string;
  label?: string;
  /** Numeric bucket edges, e.g. [10, 50, 200] → "<10", "10-49", "50-199", "200+". */
  buckets?: number[];
  /** Treat as list: one feature per item. */
  list?: boolean;
}

export const MIN_SUPPORT = 3;

function bucket(n: number, edges: number[]): string {
  for (let i = 0; i < edges.length; i++) if (n < edges[i]!) return i === 0 ? `<${edges[0]}` : `${edges[i - 1]}-${edges[i]! - 1}`;
  return `${edges[edges.length - 1]}+`;
}

export function features(a: Account, defs: FeatureDef[]): string[] {
  const out: string[] = [];
  for (const d of defs) {
    if (d.list) {
      for (const item of new Set((a.lists?.[d.field] ?? []).map((x) => x.toLowerCase()))) out.push(`${d.field}=${item}`);
      continue;
    }
    const v = getField(a, d.field);
    if (v === undefined || v === null || v === "") { out.push(`${d.field}=?`); continue; }
    if (d.buckets) {
      const n = Number(v);
      out.push(`${d.field}=${Number.isFinite(n) ? bucket(n, d.buckets) : "?"}`);
    } else out.push(`${d.field}=${String(v).toLowerCase().trim()}`);
  }
  return out;
}

export interface Lift { feature: string; customers: number; others: number; lift: number }

/**
 * Smoothed log-lift: how much more common a feature is among customers than among everyone else.
 * Both rates are shrunk toward the overall rate, so a trait every company has gets lift 0.
 */
export function computeLift(customers: Account[], others: Account[], defs: FeatureDef[]): Lift[] {
  const count = (list: Account[]) => {
    const m = new Map<string, number>();
    for (const a of list) for (const f of new Set(features(a, defs))) m.set(f, (m.get(f) ?? 0) + 1);
    return m;
  };
  const c = count(customers), o = count(others);
  const nc = Math.max(customers.length, 1), no = Math.max(others.length, 1);
  const keys = new Set([...c.keys(), ...o.keys()]);
  const out: Lift[] = [];
  for (const k of keys) {
    const cc = c.get(k) ?? 0, oc = o.get(k) ?? 0;
    if (cc + oc < MIN_SUPPORT || k.endsWith("=?")) continue;
    if (cc === 1 && nc > 1 && cc / nc > oc / no) continue; // one customer isn't a pattern
    const p0 = (cc + oc) / (nc + no), K = 2;
    const lift = Math.log(((cc + p0 * K) / (nc + K)) / ((oc + p0 * K) / (no + K)));
    out.push({ feature: k, customers: cc, others: oc, lift: Math.round(lift * 1000) / 1000 || 0 });
  }
  return out.sort((a, b) => b.lift - a.lift || a.feature.localeCompare(b.feature));
}

/**
 * 0-100: how much of what your customers have in common this company has too. 100 = the best value of every
 * field compared. Traits that set your customers apart more count for more.
 */
export function alike(a: Account, lifts: Lift[], defs: FeatureDef[]): number {
  const good = new Map(lifts.filter((l) => l.lift > 0).map((l) => [l.feature, l.lift]));
  let have = 0, most = 0;
  for (const d of defs) {
    // A list can hold every item; any other field holds one value, so only its best counts.
    const all = [...good].filter(([f]) => f.startsWith(`${d.field}=`)).map(([, l]) => l);
    most += d.list ? all.reduce((x, y) => x + y, 0) : Math.max(0, ...all);
    for (const f of features(a, [d])) have += good.get(f) ?? 0;
  }
  return most ? Math.round((have / most) * 100) : 0;
}

/**
 * Adds lookalikePct and blend = score + round((pct-50)*weight).
 * pct = share of the companies that differ from this one that score lower. Ties get equal values;
 * all-identical gives 50.
 */
export function applyLookalike(scored: ScoredAccount[], lifts: Lift[], defs: FeatureDef[], weight = 0.4): ScoredAccount[] {
  const map = new Map(lifts.map((l) => [l.feature, l.lift]));
  const raw = scored.map((s) => features(s.account, defs).reduce((sum, f) => sum + (map.get(f) ?? 0), 0));
  const key = (n: number) => Math.round(n * 1e6) / 1e6; // ignore float noise when comparing
  const sorted = raw.map(key).sort((a, b) => a - b);
  const lowerBound = (v: number, strict: boolean) => {
    let lo = 0, hi = sorted.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (strict ? sorted[m]! < v : sorted[m]! <= v) lo = m + 1; else hi = m; }
    return lo;
  };
  return scored.map((s, i) => {
    const r = key(raw[i]!);
    const below = lowerBound(r, true), above = sorted.length - lowerBound(r, false);
    const pct = below + above > 0 ? Math.round((below / (below + above)) * 100) : 50;
    const move = Math.round((pct - 50) * weight);
    // The score moves too, inside its group's range: part its own place there, part how alike it is.
    const [lo, hi] = s.fit >= 80 ? [80, 99] : s.fit >= 50 ? [50, 79] : [0, 49];
    const w = Math.max(0, Math.min(1, weight));
    return { ...s, lookalikePct: pct, blend: s.score + move, fit: Math.round(lo + (1 - w) * (s.fit - lo) + (w * (hi - lo) * pct) / 100) };
  });
}
