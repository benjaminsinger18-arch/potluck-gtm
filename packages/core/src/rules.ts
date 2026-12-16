import type { Account, FieldValue, Rule } from "./types";

export function getField(a: Account, field: string): FieldValue {
  if (field === "name") return a.name;
  if (field === "domain") return a.domain;
  return a.fields[field];
}

const num = (v: FieldValue): number | null => {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string" && v.trim() !== "") {
    const t = v.trim();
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

export function describeRule(r: Pick<Rule, "field" | "op" | "value">): string {
  const v = Array.isArray(r.value) ? r.value.join(", ") : r.value;
  const ops: Record<string, string> = {
    eq: "is", neq: "is not", in: "is one of", gte: "≥", lte: "≤", between: "between",
    exists: "is present", missing: "is missing", contains: "contains", truthy: "is yes",
    listHas: "includes", listCount: "has at least",
  };
  return ["exists", "missing", "truthy"].includes(r.op) ? `${r.field} ${ops[r.op]}` : `${r.field} ${ops[r.op]} ${v}`;
}
