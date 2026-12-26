import type { Account, LogEntry, ScoredAccount, ScoringConfig, Tier } from "./types";
import { buildMatcher, rootDomain, type MatchEntry } from "./match";
import { describeRule, getField, ruleMatches, amountFit } from "./rules";

export interface ScoreOptions {
  customers?: MatchEntry[];
  excludes?: MatchEntry[];
}

export function tierFor(score: number, t: ScoringConfig["tiers"]): Tier {
  // A is never below B, even if a config says so.
  return score >= Math.max(t.A, t.B) ? "A" : score >= t.B ? "B" : "C";
}

/** Round to at most 2 decimals, so 0.1 + 0.2 shows as 0.3. */
export const round2 = (n: number) => Math.round(n * 100) / 100;

export const MAX_POINTS = 1000;

/** Check an imported or edited config. Throws a short message; returns a clean copy (cutoffs ordered A ≥ B). */
export function validateConfig(x: unknown): ScoringConfig {
  const c = x as Partial<ScoringConfig> | null;
  if (!c || typeof c !== "object" || !Array.isArray(c.rules) || !c.tiers || typeof c.tiers !== "object") throw new Error("needs rules and tiers A/B");
  const A = c.tiers.A as unknown, B = c.tiers.B as unknown;
  if (typeof A !== "number" || typeof B !== "number" || !Number.isFinite(A) || !Number.isFinite(B)) throw new Error("tiers A/B must be numbers");
  if (A < 0 || B < 0 || A > MAX_POINTS * 100 || B > MAX_POINTS * 100) throw new Error("tiers out of range");
  const ids = new Set<string>();
  const rules = c.rules.map((r, i) => {
    if (!r || typeof r !== "object" || typeof r.field !== "string" || !r.field || typeof r.op !== "string") throw new Error(`rule ${i + 1} is incomplete`);
    const points = typeof r.points === "string" && (r.points as string).trim() !== "" ? Number(r.points) : r.points;
    if (typeof points !== "number" || !Number.isFinite(points) || Math.abs(points) > MAX_POINTS) throw new Error(`rule ${i + 1}: points`);
    let id = typeof r.id === "string" && r.id ? r.id : `r${Date.now()}${i}`;
    while (ids.has(id)) id = `${id}-${i}`;
    ids.add(id);
    return { ...r, id, label: typeof r.label === "string" && r.label.trim() ? r.label : r.field, points };
  });
  const overrides = c.overrides == null ? [] : c.overrides;
  if (!Array.isArray(overrides)) throw new Error("overrides must be a list");
  overrides.forEach((o, i) => {
    if (!o || typeof o !== "object" || typeof o.tier !== "string" || !o.tier || !o.rule || typeof o.rule !== "object" || typeof o.rule.field !== "string" || !o.rule.field || typeof o.rule.op !== "string")
      throw new Error(`override ${i + 1} is incomplete`);
  });
  return { ...c, name: typeof c.name === "string" ? c.name : "Custom", rules, tiers: { A: Math.max(A, B), B: Math.min(A, B) }, overrides } as ScoringConfig;
}

export function scoreAccount(a: Account, cfg: ScoringConfig): { score: number; why: string[]; tier: Tier } {
  let score = 0;
  const why: string[] = [];
  for (const r of cfg.rules) {
    if (r.enabled === false) continue;
    if (ruleMatches(a, r)) {
      score += r.points;
      if (r.points !== 0) why.push(`${r.points > 0 ? "+" : ""}${round2(r.points)} ${r.label}`);
    }
  }
  score = round2(score);
  return { score, why, tier: tierFor(score, cfg.tiers) };
}

/** The smallest gap two totals can have with these rules: 5 when every rule is worth 5, 10, 15... */
function stepOf(cfg: ScoringConfig): number {
  const gcd = (x: number, y: number): number => (y ? gcd(y, x % y) : x);
  return cfg.rules.filter((r) => r.enabled !== false).reduce((g, r) => gcd(g, Math.abs(Math.round(r.points * 100)) || 0), 0) / 100;
}

/** 0 to 1: tells companies with the same points apart. The amounts behind the rules count three quarters, how much is known one quarter. */
function detailOf(a: Account, cfg: ScoringConfig): number {
  let sum = 0, weight = 0, known = 0, rules = 0;
  for (const r of cfg.rules) {
    if (r.enabled === false || !r.points) continue;
    rules++;
    const v = getField(a, r.field), has = (v !== undefined && v !== null && v !== "") || !!a.lists?.[r.field]?.length;
    if (has) known++;
    const s = amountFit(a, r);
    if (s === null) continue;
    const w = Math.abs(r.points);
    weight += w;
    if (has) sum += w * (r.points > 0 ? s : 1 - s);
  }
  const filled = rules ? known / rules : 0;
  return weight ? 0.75 * (sum / weight) + 0.25 * filled : filled;
}

/**
 * Real companies bunch up, so those with equal points are also placed against each other. The more of them there are,
 * the more that place counts. Equal facts share a place.
 */
function placed(rows: { points: number; detail: number }[]): number[] {
  const groups = new Map<number, Set<number>>();
  for (const r of rows) groups.set(r.points, (groups.get(r.points) ?? new Set()).add(r.detail));
  const at = new Map([...groups].map(([p, d]) => [p, new Map([...d].sort((x, y) => x - y).map((v, i) => [v, i]))]));
  return rows.map((r) => {
    const g = at.get(r.points)!, n = g.size;
    return n < 2 ? r.detail : r.detail / n + (1 - 1 / n) * (g.get(r.detail)! / (n - 1));
  });
}

/** Points to a 0 to 99 score. The cutoffs land on 80 and 50, so the number always agrees with the letter. */
export function fitFor(points: number, detail: number, step: number, t: ScoringConfig["tiers"], tier: Tier): number {
  const A = Math.max(t.A, t.B), B = t.B, wide = A - B || Math.max(A / 3, 1);
  const x = points + Math.max(0, Math.min(1, detail)) * step * 0.99;
  const clamp = (n: number, lo: number, hi: number) => (Number.isNaN(n) ? lo : Math.max(lo, Math.min(hi, Math.floor(n + 1e-9))));
  if (tier === "A") return clamp(80 + 20 * (1 - Math.exp(-(x - A) / wide)), 80, 99);
  if (tier === "B") return clamp(50 + (30 * (x - B)) / wide, 50, 79);
  return clamp(B > 0 ? (50 * x) / B : 0, 0, 49);
}

const TIER_ORDER: Record<string, number> = { A: 0, B: 1, C: 2, ENTERPRISE: 3, OFFSHORE: 4, CHECK: 5, CUSTOMER: 6, EXCLUDED: 7 };

/** The group a company is listed under: customers go in A, B or C by score, like everyone else. */
export const groupOf = (s: ScoredAccount): ScoredAccount["tier"] => s.grade ?? s.tier;

/** By group, then score. For lists that show customers among the rest. */
export const sortByGroup = (list: ScoredAccount[]): ScoredAccount[] => [...list].sort((x, y) =>
  (TIER_ORDER[groupOf(x)] ?? 9) - (TIER_ORDER[groupOf(y)] ?? 9) || y.fit - x.fit || (y.blend ?? y.score) - (x.blend ?? x.score) || x.account.name.localeCompare(y.account.name) || x.account.id.localeCompare(y.account.id));

/** Deterministic sort: tier, then score (or blend) desc, then name, then id. */
export function sortScored(list: ScoredAccount[]): ScoredAccount[] {
  return [...list].sort((x, y) =>
    (TIER_ORDER[x.tier] ?? 9) - (TIER_ORDER[y.tier] ?? 9) ||
    y.fit - x.fit ||
    (y.blend ?? y.score) - (x.blend ?? x.score) ||
    x.account.name.localeCompare(y.account.name) ||
    x.account.id.localeCompare(y.account.id));
}

/** Score everything. Exclusions and customer matches are re-applied on every run. */
export function scoreAll(accounts: Account[], cfg: ScoringConfig, opts: ScoreOptions = {}): ScoredAccount[] {
  const isCustomer = buildMatcher(opts.customers ?? []);
  const isExcluded = buildMatcher(opts.excludes ?? []);
  const step = stepOf(cfg);
  const base = accounts.map((a) => scoreAccount(a, cfg));
  const detail = placed(accounts.map((a, i) => ({ points: base[i]!.score, detail: detailOf(a, cfg) })));
  const out: ScoredAccount[] = accounts.map((account, i) => {
    const s = base[i]!;
    const row: ScoredAccount = { account, score: s.score, fit: fitFor(s.score, detail[i]!, step, cfg.tiers, s.tier), tier: s.tier, why: s.why };
    const ex = isExcluded(account.name, account.domain);
    if (ex?.kind === "exact") { row.tier = "EXCLUDED"; row.why = [`excluded (${ex.entry.name})`, ...s.why]; return row; }
    const cu = isCustomer(account.name, account.domain);
    if (cu) {
      row.matchedCustomer = cu.entry.name;
      row.grade = s.tier;
      row.tier = cu.kind === "exact" ? "CUSTOMER" : "CHECK";
      row.why = [cu.kind === "exact" ? `existing customer (${cu.entry.name})` : `maybe customer "${cu.entry.name}": a human must confirm`, ...s.why];
      return row;
    }
    for (const o of cfg.overrides) {
      if (ruleMatches(account, o.rule)) {
        row.tier = o.tier;
        row.why = [`${o.tier.toLowerCase()}: ${o.label || describeRule(o.rule)}`, ...s.why];
        break;
      }
    }
    return row;
  });
  return sortScored(out);
}

const normName = (n: string) => n.toLowerCase().replace(/\s+/g, " ").trim();
const filled = (v: unknown) => v !== "" && v != null;

/** Merge b into a. With bWins, b's non-empty values and lists replace a's; otherwise b only fills gaps. */
function mergeTwo(a: Account, b: Account, bWins: boolean): Account {
  const bf = Object.fromEntries(Object.entries(b.fields).filter(([, v]) => filled(v)));
  const af = Object.fromEntries(Object.entries(a.fields).filter(([, v]) => filled(v)));
  const bl = Object.fromEntries(Object.entries(b.lists ?? {}).filter(([, v]) => v?.length));
  const al = Object.fromEntries(Object.entries(a.lists ?? {}).filter(([, v]) => v?.length));
  const contacts = [...(a.contacts ?? []), ...(b.contacts ?? [])];
  const seenC = new Set<string>();
  const uniq = contacts.filter((c) => { const k = (c.email || c.name || JSON.stringify(c)).toLowerCase(); if (seenC.has(k)) return false; seenC.add(k); return true; });
  const lists = bWins ? { ...(a.lists ?? {}), ...bl } : { ...(a.lists ?? {}), ...bl, ...al };
  const out: Account = {
    ...a,
    domain: a.domain || b.domain,
    fields: bWins ? { ...a.fields, ...bf } : { ...a.fields, ...bf, ...af },
  };
  if (Object.keys(lists).length) out.lists = lists;
  if (uniq.length) out.contacts = uniq;
  if (bWins && b.prospect !== undefined) out.prospect = b.prospect;
  return out;
}

/**
 * Dedupe accounts by root domain, then by normalized name (a row without a domain joins the
 * same-named company that has one). Within one list the first non-empty value is kept.
 * Pass `incoming` to merge a new import into existing accounts: its non-empty values and lists win.
 */
export function dedupe(accounts: Account[], incoming?: Account[]): Account[] {
  const out: Account[] = [];
  const byDomain = new Map<string, number[]>(), ids = new Set<string>();
  const byName = new Map<string, number[]>(), noSite = new Map<string, number[]>();
  const put = (m: Map<string, number[]>, k: string, i: number) => { const l = m.get(k); if (l) l.push(i); else m.set(k, [i]); };
  // Rows from Find carry a place: the same name or website in two places is two businesses.
  const place = (a: Account) => String(a.fields.place_id ?? "");
  const samePlace = (a: Account, b: Account) => !place(a) || !place(b) || place(a) === place(b);
  const add = (a: Account, wins: boolean) => {
    const dk = rootDomain(a.domain);
    const nk = normName(a.name);
    let i = dk ? byDomain.get(dk)?.find((j) => samePlace(a, out[j]!)) : undefined;
    // Same name: join when one side has no domain (never merge two different domains).
    if (i === undefined && nk) {
      i = (dk ? noSite : byName).get(nk)?.find((j) => (!dk || !rootDomain(out[j]!.domain)) && samePlace(a, out[j]!));
    }
    const isNew = i === undefined;
    const was = isNew ? "" : rootDomain(out[i!]!.domain), wasName = isNew ? "" : normName(out[i!]!.name);
    if (i === undefined) {
      // Two long names can shorten to the same id. Each company needs its own, or deleting one deletes both.
      let id = a.id;
      for (let n = 2; ids.has(id); n++) id = `${a.id}-${n}`;
      ids.add(id);
      out.push(id === a.id ? a : { ...a, id });
      i = out.length - 1;
    } else out[i] = mergeTwo(out[i]!, a, wins);
    const d = rootDomain(out[i]!.domain);
    if (d && (isNew || d !== was)) put(byDomain, d, i);
    if (nk && (isNew || (nk !== wasName && !byName.get(nk)?.includes(i)))) { put(byName, nk, i); if (!d) put(noSite, nk, i); }
  };
  for (const a of accounts) add(a, false);
  if (incoming) for (const a of dedupe(incoming)) add(a, true);
  return out;
}

/** On the Prospects list. Customers never are, whatever they were saved as. */
export const isProspect = (s: ScoredAccount): boolean => !!s.account.prospect && s.tier !== "CUSTOMER";

/** Diff two configs into dated log entries, so every weight change is on record. */
export function diffConfig(before: ScoringConfig, after: ScoringConfig, at = new Date().toISOString().slice(0, 10)): LogEntry[] {
  const out: LogEntry[] = [];
  const old = new Map(before.rules.map((r) => [r.id, r]));
  for (const r of after.rules) {
    const o = old.get(r.id);
    if (!o) out.push({ at, kind: "weight", text: `Added rule "${r.label}" (${r.points})` });
    else if (o.points !== r.points) out.push({ at, kind: "weight", text: `"${r.label}": ${o.points} → ${r.points}` });
    else if ((o.enabled !== false) !== (r.enabled !== false)) out.push({ at, kind: "weight", text: `"${r.label}" ${r.enabled === false ? "disabled" : "enabled"}` });
  }
  for (const o of before.rules) if (!after.rules.some((r) => r.id === o.id)) out.push({ at, kind: "weight", text: `Removed rule "${o.label}"` });
  if (before.tiers.A !== after.tiers.A || before.tiers.B !== after.tiers.B)
    out.push({ at, kind: "weight", text: `Tier cutoffs A≥${after.tiers.A}, B≥${after.tiers.B} (were A≥${before.tiers.A}, B≥${before.tiers.B})` });
  return out;
}
