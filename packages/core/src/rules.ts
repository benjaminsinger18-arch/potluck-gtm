import { fieldKey } from "./csv";
import type { Account, FieldValue, Rule } from "./types";

const empty = (v: unknown) => v === undefined || v === null || v === "";

/** A company's value for a field. The exact name first, then the same name written another way: "Total Assets USD" answers total_assets_usd. */
export function getField(a: Account, field: string): FieldValue {
  if (field === "name") return a.name;
  if (field === "domain") return a.domain;
  const v = a.fields[field];
  if (!empty(v)) return v;
  const want = fieldKey(field);
  for (const [k, x] of Object.entries(a.fields)) if (!k.startsWith("_") && !empty(x) && fieldKey(k) === want) return x;
  return v;
}

const RANGE = /^(\d[\d,]*)\s*(?:[-\u2013]|to)\s*(\d[\d,]*)$/i;
const num = (v: FieldValue): number | null => {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string" && v.trim() !== "") {
    const t = v.trim();
    // Headcounts are often exported as "51-200" or "10,001+": the middle, or the number itself.
    const range = t.match(RANGE), int = (x: string) => Number(x.replace(/,/g, ""));
    if (range) { const lo = int(range[1]!), hi = int(range[2]!); return lo <= hi ? Math.round((lo + hi) / 2) : null; }
    if (/^\d[\d,]*\+$/.test(t)) return int(t.slice(0, -1));
    // Only strip real thousands separators ("1,200", "1 200", "1_200"). "50, 1000" is not a number.
    const n = Number(/^[+-]?\d{1,3}([,_ ]\d{3})+(\.\d+)?$/.test(t) ? t.replace(/[,_ ]/g, "") : t);
    return Number.isFinite(n) ? n : null;
  }
  return null;
};

const str = (v: FieldValue) => (v === null || v === undefined ? "" : String(v)).trim().toLowerCase();

export function ruleMatches(a: Account, r: Pick<Rule, "field" | "op" | "value">): boolean {
  const list = a.lists?.[r.field];
  const v = getField(a, r.field);
  switch (r.op) {
    case "eq": return str(v) === str(r.value as FieldValue);
    case "neq": return str(v) !== str(r.value as FieldValue);
    case "in": return Array.isArray(r.value) && r.value.map((x) => str(x)).includes(str(v));
    case "gte": { const n = num(v), t = num(r.value as FieldValue); return n !== null && t !== null && n >= t; }
    case "lte": { const n = num(v), t = num(r.value as FieldValue); return n !== null && t !== null && n <= t; }
    case "between": {
      if (!Array.isArray(r.value)) return false;
      const n = num(v), a = num(r.value[0]), b = num(r.value[1]);
      if (n === null || a === null || b === null) return false;
      return n >= Math.min(a, b) && n <= Math.max(a, b);
    }
    case "exists": return str(v) !== "" || (list?.length ?? 0) > 0;
    case "missing": return str(v) === "" && (list?.length ?? 0) === 0;
    case "contains": return str(v).includes(str(r.value as FieldValue));
    case "truthy": return ["true", "yes", "y", "1", "x"].includes(str(v)) || v === true;
    case "listHas": {
      const want = Array.isArray(r.value) ? r.value.map(str) : [str(r.value as FieldValue)];
      return (list ?? []).some((x) => want.some((w) => x.toLowerCase().includes(w)));
    }
    case "listCount": return (list?.length ?? 0) >= (num(r.value as FieldValue) ?? 1);
  }
}

/** 0 to 1: how strongly a company's own number answers a rule. Null when the rule isn't about an amount. */
export function amountFit(a: Account, r: Pick<Rule, "field" | "op" | "value">): number | null {
  const up = (v: number, t: number) => (v <= 0 ? 0 : v / (v + Math.max(t, 1)));
  if (r.op === "listCount") return up(a.lists?.[r.field]?.length ?? 0, num(r.value as FieldValue) ?? 1);
  if (r.op !== "gte" && r.op !== "lte" && r.op !== "between") return null;
  const v = num(getField(a, r.field));
  if (v === null) return 0;
  if (r.op === "between") {
    if (!Array.isArray(r.value)) return null;
    const x = num(r.value[0]), y = num(r.value[1]);
    if (x === null || y === null) return null;
    // Closest to the middle of the range is strongest. Log scale: 20 to 2,000 staff centers near 200.
    const log = (n: number) => Math.log1p(Math.max(0, n)), lo = log(Math.min(x, y)), hi = log(Math.max(x, y));
    const half = Math.max((hi - lo) / 2, 0.01), off = Math.abs(log(v) - (lo + hi) / 2) / half;
    return off <= 1 ? 1 - off / 2 : Math.exp(1 - off) / 2;
  }
  const t = num(r.value as FieldValue);
  if (t === null) return null;
  return r.op === "gte" ? up(v, t) : 1 - up(v, t);
}

export function describeRule(r: Pick<Rule, "field" | "op" | "value">): string {
  const v = Array.isArray(r.value) ? r.value.join(", ") : r.value;
  const ops: Record<string, string> = {
    eq: "is", neq: "is not", in: "is one of", gte: "≥", lte: "≤", between: "between",
    exists: "is present", missing: "is missing", contains: "contains", truthy: "is yes",
    listHas: "includes", listCount: "has at least",
  };
  return ["exists", "missing", "truthy"].includes(r.op) ? `${r.field} ${ops[r.op]}` : `${r.field} ${ops[r.op]} ${v}`;
}
