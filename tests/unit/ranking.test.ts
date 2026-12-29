import { describe, expect, it } from "vitest";
import { alike, applyLookalike, computeLift, dedupe, scoreAll, validateConfig, type Account, type ScoringConfig } from "@potluck/core";

const acct = (id: string, name: string, fields: Account["fields"], lists?: Account["lists"]): Account => ({ id, name, domain: id, fields, lists });

describe("ranking + similar fixes", () => {
  const a: Account = { id: "t", name: "T", domain: "t.example", fields: { employees: 600 } };
  const c = (rules: ScoringConfig["rules"], tiers = { A: 60, B: 40 }): ScoringConfig => ({ name: "t", tiers, rules, overrides: [] });

  it("rounds scores and reasons to 2 decimals, skips 0-point reasons", () => {
    const s = scoreAll([a], c([
      { id: "1", label: "a", field: "employees", op: "exists", points: 0.1 },
      { id: "2", label: "b", field: "employees", op: "exists", points: 0.2 },
      { id: "3", label: "z", field: "employees", op: "exists", points: 0 },
    ]))[0]!;
    expect(s.score).toBe(0.3);
    expect(s.why).toEqual(["+0.1 a", "+0.2 b"]);
  });

  it("between accepts min > max; '50, 1000' is not a number", () => {
    expect(scoreAll([a], c([{ id: "1", label: "r", field: "employees", op: "between", value: [1000, 50], points: 10 }]))[0]!.score).toBe(10);
    expect(scoreAll([a], c([{ id: "1", label: "r", field: "employees", op: "gte", value: "50, 1000", points: 10 }]))[0]!.score).toBe(0);
    expect(scoreAll([{ ...a, fields: { employees: "1,200" } }], c([{ id: "1", label: "r", field: "employees", op: "gte", value: 1000, points: 10 }]))[0]!.score).toBe(10);
  });

  it("validateConfig: rejects bad points, cutoffs and overrides; orders A >= B", () => {
    const ok = c([{ id: "1", label: "r", field: "employees", op: "exists", points: 10 }]);
    expect(validateConfig(ok).tiers).toEqual({ A: 60, B: 40 });
    expect(validateConfig({ ...ok, tiers: { A: 10, B: 50 } }).tiers).toEqual({ A: 50, B: 10 });
    expect(() => validateConfig({ ...ok, rules: [{ ...ok.rules[0]!, points: 1e308 }] })).toThrow();
    expect(() => validateConfig({ ...ok, rules: [{ ...ok.rules[0]!, points: 1001 }] })).toThrow();
    expect(() => validateConfig({ ...ok, tiers: { A: Infinity, B: 40 } })).toThrow();
    expect(() => validateConfig({ ...ok, tiers: { A: null, B: 40 } })).toThrow();
    expect(() => validateConfig({ ...ok, tiers: { A: 60, B: -1 } })).toThrow();
    expect(() => validateConfig({ ...ok, overrides: [{ tier: "ENTERPRISE" }] })).toThrow();
    expect(() => validateConfig({ ...ok, overrides: [{ tier: "ENTERPRISE", rule: { op: "exists" } }] })).toThrow();
    expect(() => validateConfig(null)).toThrow();
  });

  it("dedupe: same name with and without a domain merges; different domains do not", () => {
    const d = dedupe([
      { id: "n-solo", name: "Solo Co", fields: { x: 1 } },
      { id: "solo.example", name: "solo  co", domain: "solo.example", fields: { y: 2 } },
      { id: "solo.de", name: "Solo Co", domain: "solo.de", fields: {} },
    ]);
    expect(d).toHaveLength(2);
    expect(d[0]!.domain).toBe("solo.example");
    expect(d[0]!.fields).toEqual({ x: 1, y: 2 });
  });

  it("dedupe(existing, incoming): newer non-empty values and lists win; first wins inside one file", () => {
    const old: Account = { id: "acme.example", name: "Acme", domain: "acme.example", fields: { employees: 250, city: "Austin" }, lists: { jobs: ["Engineer"] } };
    const d = dedupe([old], [
      { id: "acme.example", name: "Acme", domain: "acme.example", fields: { employees: 900, city: "" }, lists: { jobs: ["Engineer", "Recruiter"] } },
      { id: "acme.example", name: "Acme", domain: "acme.example", fields: { employees: 5 } },
    ]);
    expect(d).toHaveLength(1);
    expect(d[0]!.fields).toEqual({ employees: 900, city: "Austin" });
    expect(d[0]!.lists!.jobs).toEqual(["Engineer", "Recruiter"]);
  });

  it("lookalike: ties share a percentile, all-identical is 50, shared traits are not rare", () => {
    const defs = [{ field: "industry" }];
    const mk = (n: string, ind: string) => ({ account: acct(n, n, { industry: ind }), score: 10, tier: "C" as const, why: [] });
    const lifts = [{ feature: "industry=x", customers: 2, others: 1, lift: 1 }];
    expect(applyLookalike([mk("a", "y"), mk("b", "x"), mk("c", "x")], lifts, defs).map((s) => s.lookalikePct)).toEqual([0, 100, 100]);
    const same = applyLookalike([mk("a", "x"), mk("b", "x"), mk("c", "x")], lifts, defs);
    expect(same.map((s) => [s.lookalikePct, s.blend])).toEqual([[50, 10], [50, 10], [50, 10]]);
    const all = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => acct(`t${i}`, `T${i}`, { industry: "x" }));
    expect(computeLift(all.slice(0, 3), all.slice(3), defs)[0]!.lift).toBe(0);
  });
});

describe("fit score", () => {
  const rule = (id: string, field: string, op: "gte" | "between" | "eq", value: unknown, points: number) => ({ id, label: id, field, op, value: value as never, points });
  const cfg = { name: "t", overrides: [], tiers: { A: 50, B: 30 }, rules: [rule("us", "country", "eq", "US", 20), rule("sites", "sites", "gte", 3, 20), rule("staff", "staff", "between", [20, 2000], 15)] };
  const list = Array.from({ length: 120 }, (_, i) => ({ id: `c${i}`, name: `C${String(i).padStart(3, "0")}`, fields: { country: i % 3 ? "US" : "DE", sites: (i * 7) % 60, staff: 5 + i * 40 } }));

  it("agrees with the letter, spreads out, and never uses chance", () => {
    const s = scoreAll(list, cfg);
    for (const x of s) {
      expect(Number.isInteger(x.fit)).toBe(true);
      const [lo, hi] = x.tier === "A" ? [80, 99] : x.tier === "B" ? [50, 79] : [0, 49];
      expect(x.fit).toBeGreaterThanOrEqual(lo!); expect(x.fit).toBeLessThanOrEqual(hi!);
    }
    expect(new Set(s.map((x) => x.fit)).size).toBeGreaterThan(3 * new Set(s.map((x) => x.score)).size);
    expect(scoreAll(list, cfg)).toEqual(s);
    // More points never means a lower score.
    const by = [...s].sort((a, b) => a.score - b.score || a.fit - b.fit);
    for (let i = 1; i < by.length; i++) if (by[i]!.score > by[i - 1]!.score) expect(by[i]!.fit).toBeGreaterThanOrEqual(by[i - 1]!.fit);
  });
  it("same facts give the same score; a bigger network beats a smaller one", () => {
    const [a, b, c] = ["a", "b", "c"].map((id, i) => ({ id, name: id, fields: { country: "US", sites: i === 2 ? 40 : 4, staff: 200 } }));
    const s = Object.fromEntries(scoreAll([a!, b!, c!], cfg).map((x) => [x.account.id, x.fit]));
    expect(s.a).toBe(s.b); expect(s.c).toBeGreaterThan(s.a!);
  });
  it("survives odd cutoffs and points", () => {
    for (const tiers of [{ A: 0, B: 0 }, { A: 10, B: 10 }, { A: 5, B: 50 }, { A: 52, B: 31 }])
      for (const points of [-1000, -0.1, 0, 0.3, 1000])
        for (const x of scoreAll(list, { ...cfg, tiers, rules: [...cfg.rules, rule("odd", "country", "eq", "DE", points)] })) { expect(x.fit).toBeGreaterThanOrEqual(0); expect(x.fit).toBeLessThanOrEqual(99); }
    expect(scoreAll([{ id: "x", name: "x", fields: {} }], { ...cfg, rules: [] })[0]!.fit).toBe(0);
  });
});

it("alike: how much of what customers share a company has", () => {
  const defs = [{ field: "charter" }, { field: "state" }, { field: "tools", list: true }];
  const l = (feature: string, lift: number) => ({ feature, customers: 3, others: 3, lift });
  const lifts = [l("charter=national", 2), l("charter=state", 1), l("state=tx", 1), l("tools=a", 0.5), l("tools=b", 0.5), l("state=ca", -1)];
  expect(alike(acct("1", "All", { charter: "National", state: "TX" }, { tools: ["a", "b"] }), lifts, defs)).toBe(100);
  expect(alike(acct("2", "Half", { charter: "national", state: "CA" }), lifts, defs)).toBe(50);
  expect(alike(acct("3", "Second best charter", { charter: "state" }), lifts, defs)).toBe(25);
  expect(alike(acct("4", "None", {}), lifts, defs)).toBe(0);
  expect(alike(acct("5", "Nothing learned", { charter: "national" }), [], defs)).toBe(0);
});

it("likeness spreads companies inside their group instead of piling them up at 99", () => {
  const list = Array.from({ length: 200 }, (_, i) => ({ account: { id: `n${i}`, name: `N${i}`, fields: { n: i } }, score: 70, fit: 80 + (i % 20), tier: "A" as const, why: [] }));
  const defs = [{ field: "n", buckets: [20, 40, 60, 80, 100, 120, 140, 160, 180] }];
  const lifts = [20, 40, 60, 80, 100, 120, 140, 160, 180].map((b, i) => ({ feature: `n=${b}+`, customers: 5, others: 5, lift: (i + 1) / 10 }));
  const out = applyLookalike(list, lifts, defs);
  expect(out.filter((s) => s.fit === 99).length).toBeLessThan(10);
  expect(new Set(out.map((s) => s.fit)).size).toBeGreaterThan(12);
  for (const s of out) { expect(s.fit).toBeGreaterThanOrEqual(80); expect(s.fit).toBeLessThanOrEqual(99); }
});
