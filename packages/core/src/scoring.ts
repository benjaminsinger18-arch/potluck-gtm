import type { Account, LogEntry, ScoredAccount, ScoringConfig, Tier } from "./types";
import { buildMatcher, rootDomain, type MatchEntry } from "./match";
import { describeRule, ruleMatches } from "./rules";

export interface ScoreOptions {
  customers?: MatchEntry[];
  excludes?: MatchEntry[];
}

export function tierFor(score: number, t: ScoringConfig["tiers"]): Tier {
  return score >= t.A ? "A" : score >= t.B ? "B" : "C";
}

export function scoreAccount(a: Account, cfg: ScoringConfig): { score: number; why: string[]; tier: Tier } {
  let score = 0;
  const why: string[] = [];
  for (const r of cfg.rules) {
    if (r.enabled === false) continue;
    if (ruleMatches(a, r)) {
      score += r.points;
      why.push(`${r.points >= 0 ? "+" : ""}${r.points} ${r.label}`);
    }
  }
  return { score, why, tier: tierFor(score, cfg.tiers) };
}

const TIER_ORDER: Record<string, number> = { A: 0, B: 1, C: 2, ENTERPRISE: 3, OFFSHORE: 4, CHECK: 5, CUSTOMER: 6, EXCLUDED: 7 };

/** Deterministic sort: tier, then score (or blend) desc, then name, then id. */
export function sortScored(list: ScoredAccount[]): ScoredAccount[] {
  return [...list].sort((x, y) =>
    (TIER_ORDER[x.tier] ?? 9) - (TIER_ORDER[y.tier] ?? 9) ||
    (y.blend ?? y.score) - (x.blend ?? x.score) ||
    x.account.name.localeCompare(y.account.name) ||
    x.account.id.localeCompare(y.account.id));
}

/** Score everything. Exclusions and customer matches are re-applied on every run. */
export function scoreAll(accounts: Account[], cfg: ScoringConfig, opts: ScoreOptions = {}): ScoredAccount[] {
  const isCustomer = buildMatcher(opts.customers ?? []);
  const isExcluded = buildMatcher(opts.excludes ?? []);
  const out: ScoredAccount[] = accounts.map((account) => {
    const s = scoreAccount(account, cfg);
    const row: ScoredAccount = { account, score: s.score, tier: s.tier, why: s.why };
    const ex = isExcluded(account.name, account.domain);
    if (ex?.kind === "exact") { row.tier = "EXCLUDED"; row.why = [`excluded (${ex.entry.name})`, ...s.why]; return row; }
    const cu = isCustomer(account.name, account.domain);
    if (cu) {
      row.matchedCustomer = cu.entry.name;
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

/** Dedupe accounts by root domain (then normalized name). Keeps the record with the most fields. */
export function dedupe(accounts: Account[]): Account[] {
  const seen = new Map<string, Account>();
  for (const a of accounts) {
    const key = rootDomain(a.domain) || `name:${a.name.toLowerCase().trim()}`;
    const prev = seen.get(key);
    if (!prev) { seen.set(key, a); continue; }
    const merged: Account = {
      ...prev,
      fields: { ...a.fields, ...Object.fromEntries(Object.entries(prev.fields).filter(([, v]) => v !== "" && v != null)) },
      lists: { ...(a.lists ?? {}), ...(prev.lists ?? {}) },
      contacts: [...(prev.contacts ?? []), ...(a.contacts ?? [])],
    };
    seen.set(key, merged);
  }
  return [...seen.values()];
}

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
