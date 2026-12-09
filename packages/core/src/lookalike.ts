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
      for (const item of a.lists?.[d.field] ?? []) out.push(`${d.field}=${item.toLowerCase()}`);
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

/** Smoothed log-lift: how much more common a feature is among customers than among everyone else. */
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
    const lift = Math.log(((cc + 1) / (nc + 2)) / ((oc + 1) / (no + 2)));
    out.push({ feature: k, customers: cc, others: oc, lift: Math.round(lift * 1000) / 1000 });
  }
  return out.sort((a, b) => b.lift - a.lift || a.feature.localeCompare(b.feature));
}

/** Adds lookalikePct (0-100 percentile of summed lift) and blend = score + round((pct-50)*0.4). */
export function applyLookalike(scored: ScoredAccount[], lifts: Lift[], defs: FeatureDef[], weight = 0.4): ScoredAccount[] {
  const map = new Map(lifts.map((l) => [l.feature, l.lift]));
  const raw = scored.map((s) => features(s.account, defs).reduce((sum, f) => sum + (map.get(f) ?? 0), 0));
  const sorted = [...raw].sort((a, b) => a - b);
  return scored.map((s, i) => {
    const r = raw[i]!;
    let below = 0;
    while (below < sorted.length && sorted[below]! < r) below++;
    const pct = sorted.length > 1 ? Math.round((below / (sorted.length - 1)) * 100) : 50;
    return { ...s, lookalikePct: pct, blend: s.score + Math.round((pct - 50) * weight) };
  });
}
