import { tiersFor } from "./industry-packs";
import type { Pack } from "./packs";
import { MAX_POINTS, scoreAccount } from "./scoring";
import type { Account, Op, Rule, ScoringConfig } from "./types";

export interface RuleField { field: string; list: boolean; facts: string }

/** Columns about people, contact details, accounts or money never go to an AI. */
const PRIVATE = /^(news|source)$|mail|phone|fax|address|street|contact|people|_cert$|admin|manager|owner|partner|person(?!al$)|gender|\bvat\b|\btax\b|(^|[\s_])id$|name|comment|note|url|link|zip|postcode|place|balance|credit|payment/i;
/** What Potluck's own fields mean, so the AI doesn't guess. */
const MEANS: Record<string, string> = {
  net_type: "kind of network; NSP is a carrier, Content is hosting or streaming", footprint: "how many exchanges and data centers it is in", new_ports: "exchange ports added in the last 6 months",
  max_port_g: "fastest exchange port in Gbps", total_port_g: "all fast exchange ports in Gbps", traffic: "traffic range as text; Tbps means very large", personal: "yes for a hobby network",
  home_port_share: "share of ports in the home market, 0 to 1", ix_count: "exchanges it is in", fac_count: "data centers it is in", data_centers: "data centers it runs",
  employees: "staff", expanding: "yes when it recently opened a site, upgraded, raised money or is hiring a lot", jobs: "open roles", tech: "software it uses",
};
const MIN_GROUP = 2, MAX_VALUES = 12;

const show = (n: number) => String(Math.round(n * 100) / 100);
const count = (vals: string[]) => { const m = new Map<string, number>(); for (const v of vals) m.set(v, (m.get(v) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])); };

/**
 * What the AI may build rules from: field names with totals, never a row, a company or a contact.
 * A value is shown only when several companies share it.
 */
export function ruleFields(accounts: Account[], pack: Pick<Pack, "scoring" | "lookalike">, customers: ReadonlySet<string> = new Set()): RuleField[] {
  const own = new Set(accounts.map((a) => a.name.trim().toLowerCase()));
  const safe = (v: string) => v.length <= 40 && !own.has(v.toLowerCase()) && !/[@]|https?:|\d{7,}/.test(v);
  const lists = new Set([...accounts.flatMap((a) => Object.keys(a.lists ?? {})), ...pack.scoring.rules.filter((r) => r.op === "listHas" || r.op === "listCount").map((r) => r.field), ...pack.lookalike.filter((d) => d.list).map((d) => d.field)]);
  const known = [...pack.scoring.rules, ...pack.scoring.overrides.map((o) => o.rule)];
  const names = [...new Set([...accounts.flatMap((a) => [...Object.keys(a.fields), ...Object.keys(a.lists ?? {})]), ...known.map((r) => r.field), ...pack.lookalike.map((d) => d.field)])];
  const out: RuleField[] = [];
  const filled = new Set<string>();
  const add = (field: string, list: boolean, facts: string) => { const m = Object.hasOwn(MEANS, field) ? MEANS[field] : ""; out.push({ field, list, facts: m ? `${m}; ${facts}` : facts }); };
  for (const field of names) {
    if (field === "domain") { out.push({ field, list: false, facts: "website; use exists or missing" }); continue; }
    if (field.startsWith("_src_") || field === "name" || PRIVATE.test(field)) continue;
    const list = lists.has(field);
    const have = accounts.filter((a) => (list ? a.lists?.[field]?.length : a.fields[field] !== undefined && a.fields[field] !== null && a.fields[field] !== ""));
    const example = known.find((r) => r.field === field && r.value !== undefined)?.value;
    if (!have.length) {
      if (!known.some((r) => r.field === field) || filled.has(field.toLowerCase())) continue;
      add(field, list, `${list ? "list, " : ""}not filled in yet${example === undefined ? "" : `, for example ${Array.isArray(example) ? example.join(", ") : example}`}`);
      continue;
    }
    filled.add(field.toLowerCase());
    const vals = have.map((a) => a.fields[field]);
    const nums = vals.filter((v): v is number => typeof v === "number" && Number.isFinite(v)).sort((a, b) => a - b);
    // The same everywhere: it can't tell companies apart.
    if (!list && !known.some((r) => r.field === field) && have.length > 1 && have.length === accounts.length && new Set(vals.map(String)).size === 1) continue;
    const parts = [`${list ? "list, " : ""}${have.length} of ${accounts.length} companies`];
    if (!list && nums.length >= vals.length * 0.8) {
      if (nums.length >= 5) parts.push(`number, middle half ${show(nums[Math.floor(nums.length / 4)]!)} to ${show(nums[Math.floor((nums.length * 3) / 4)]!)}`);
      else parts.push("number");
    } else {
      const each = list ? have.flatMap((a) => [...new Set(a.lists![field]!)]) : vals.map((v) => String(v).trim());
      const top = count(each).filter(([v, n]) => n >= MIN_GROUP && safe(v)).slice(0, MAX_VALUES);
      if (top.length) parts.push(top.map(([v, n]) => {
        const c = customers.size && customers.size < accounts.length ? have.filter((a) => customers.has(a.id) && (list ? a.lists![field]!.includes(v) : String(a.fields[field]).trim() === v)).length : 0;
        return `${v} (${n}${c ? `, ${c} customers` : ""})`;
      }).join(", "));
      else if (!known.some((r) => r.field === field) && have.length === accounts.length) continue; // all different, like a date
    }
    add(field, list, parts.join("; "));
  }
  return out;
}

const OPS: Op[] = ["eq", "neq", "in", "gte", "lte", "between", "exists", "missing", "contains", "truthy", "listHas", "listCount"];
const MAX_RULES = 15, TOP = 50;
const text = (v: unknown) => (typeof v === "string" || typeof v === "number" || typeof v === "boolean" ? String(v).trim() : "");
const number = (v: unknown) => { const t = text(v).replace(/,/g, ""); const n = t === "" ? NaN : Number(t); return Number.isFinite(n) ? n : null; };

/** Turns the AI's answer into rules that work. Anything unusable is dropped; null when no rule adds points. `now` is the rules in use. */
export function readRules(answer: unknown, fields: RuleField[], now: Rule[] = []): Rule[] | null {
  const raw = Array.isArray(answer) ? answer : (answer as { rules?: unknown } | null)?.rules;
  if (!Array.isArray(raw)) return null;
  const find = (n: string) => fields.find((f) => f.field === n) ?? fields.find((f) => f.field.toLowerCase() === n.toLowerCase());
  const rules: Rule[] = [];
  for (const x of raw as Record<string, unknown>[]) {
    if (!x || typeof x !== "object" || rules.length >= MAX_RULES) continue;
    const f = find(text(x.field)), points = Math.round(number(x.points) ?? 0);
    let op = OPS.find((o) => o.toLowerCase() === text(x.op).toLowerCase());
    if (!f || !op || !points) continue;
    const items = (Array.isArray(x.value) ? x.value : text(x.value).split(",")).map(text).filter(Boolean);
    if (f.list) op = op === "gte" ? "listCount" : ["eq", "in", "contains"].includes(op) ? "listHas" : op;
    else if (op === "listHas") op = "in";
    else if (op === "eq" && Array.isArray(x.value) && items.length > 1) op = "in";
    if (f.list ? !["listHas", "listCount", "exists", "missing"].includes(op) : op === "listCount") continue;
    // "missing: Ohio" means "isn't in Ohio", but it would match every company with that field empty.
    if (op === "missing" && items.some((v) => !/^(?:true|0|1|null)$/i.test(v))) continue;
    // "Minus points for not X" hits nearly everyone and is almost always a slip. Kept only when it's already in use.
    if (op === "neq" && points < 0 && !now.some((r) => r.op === "neq" && r.field === f.field && text(r.value).toLowerCase() === items.join(",").toLowerCase())) continue;
    let value: Rule["value"];
    if (["gte", "lte", "listCount"].includes(op)) { const n = number(Array.isArray(x.value) ? x.value[0] : x.value); if (n === null) continue; value = n; }
    else if (op === "between") { const n = Array.isArray(x.value) ? x.value.map(number) : []; if (n.length !== 2 || n[0] == null || n[1] == null) continue; value = [Math.min(n[0], n[1]), Math.max(n[0], n[1])]; }
    else if (op === "in" || op === "listHas") { if (!items.length) continue; value = items; }
    else if (["eq", "neq", "contains"].includes(op)) { value = Array.isArray(x.value) ? items[0] : text(x.value); if (!value) continue; }
    rules.push({
      id: `ai${rules.length + 1}`, label: text(x.label).replace(/\s+/g, " ").slice(0, 60) || f.field, field: f.field, op,
      ...(value === undefined ? {} : { value }), points: Math.max(-TOP, Math.min(TOP, points, MAX_POINTS)),
    });
  }
  return rules.some((r) => r.points > 0) ? rules : null;
}

const ENOUGH = 20;
/** Cutoffs that fit these companies: about the top 10% in A and the next 30% in B. Null when there are too few, or their scores are too alike. */
export function autoCuts(accounts: Account[], rules: ScoringConfig): ScoringConfig["tiers"] | null {
  if (accounts.length < ENOUGH) return null;
  const s = accounts.map((a) => scoreAccount(a, rules).score).sort((x, y) => y - x);
  const up = [...new Set(s)].filter((v) => v > 0).reverse(); // positive scores, lowest first
  if (up.length < 2) return null;
  const at = (part: number) => s[Math.ceil(s.length * part) - 1]!;
  const B = Math.min(Math.max(at(0.4), up[0]!), up[up.length - 2]!);
  return { A: Math.max(at(0.1), up.find((v) => v > B)!), B };
}

/** New rules with cutoffs to match. The "Always" groups stay. */
export function withRules(c: ScoringConfig, rules: Rule[], accounts: Account[] = []): ScoringConfig {
  const t = tiersFor(rules), B = Math.max(1, t.B), next = { ...c, rules, tiers: { A: Math.max(B, t.A), B } };
  return { ...next, tiers: autoCuts(accounts, next) ?? next.tiers };
}
