import { describe, expect, it } from "vitest";
import { applyLookalike, computeLift, dedupe, scoreAll, validateConfig, type Account, type ScoringConfig } from "@potluck/core";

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
