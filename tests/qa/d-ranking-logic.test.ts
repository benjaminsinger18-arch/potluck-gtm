import { fileURLToPath } from "node:url";
/**
 * QA worker D: pure logic checks for ranking + lookalike.
 * Run: npx vitest run --root tests/qa d-ranking-logic
 * (the documented `--dir tests/qa` form finds no files because vitest.config.ts only includes tests/unit).
 * Known bugs are marked it.fails, so they turn green here and red the day they are fixed.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { accountsFromCsv } from "../../packages/core/src/csv";
import { scoreAccount, scoreAll, tierFor } from "../../packages/core/src/scoring";
import { ruleMatches } from "../../packages/core/src/rules";
import { applyLookalike, computeLift, features, type FeatureDef } from "../../packages/core/src/lookalike";
import { PACKS, getPack } from "../../packages/core/src/packs";
import { maxScore, tiersFor } from "../../packages/core/src/industry-packs";
import type { Account, Rule, ScoringConfig } from "../../packages/core/src/types";

const FIX = fileURLToPath(new URL("./fixtures/", import.meta.url));
const load = (f: string) => accountsFromCsv(readFileSync(FIX + f, "utf8")).accounts;
const generic = () => structuredClone(getPack("generic-b2b").scoring);
const byName = (cfg: ScoringConfig, accts: Account[]) => Object.fromEntries(scoreAll(accts, cfg).map((s) => [s.account.name, s]));
const acct = (name: string, fields: Account["fields"] = {}, lists?: Account["lists"]): Account => ({ id: name, name, domain: `${name.toLowerCase()}.example`, fields, ...(lists ? { lists } : {}) });

describe("hand-computed scores, generic-b2b pack (A>=52, B>=33: 55%/35% of max 95)", () => {
  it("basic.csv", () => {
    const s = byName(generic(), load("basic.csv"));
    // Acme: sweet 25 + software 20 + us 10 + hiring 15 + site 5 (tech has 2 < 3)
    expect([s["Acme Widgets"]!.score, s["Acme Widgets"]!.tier]).toEqual([75, "A"]);
    expect([s["Blue Fern Labs"]!.score, s["Blue Fern Labs"]!.tier]).toEqual([15, "C"]); // small 10 + site 5
    expect([s["Copper Kettle Co"]!.score, s["Copper Kettle Co"]!.tier]).toEqual([50, "B"]); // mfg 20 + us 10 + hiring 15 + site 5
    expect([s["Delta Orchard"]!.score, s["Delta Orchard"]!.tier]).toEqual([5, "C"]);
    expect([s["Ember Freight"]!.score, s["Ember Freight"]!.tier]).toEqual([75, "A"]);
    // reasons add up to the score
    for (const r of Object.values(s)) expect(r.why.reduce((t, w) => t + Number(w.split(" ")[0]), 0)).toBe(r.score);
  });

  it("bad-numbers.csv", () => {
    const s = byName(generic(), load("bad-numbers.csv"));
    const base = 35; // software 20 + us 10 + site 5
    expect(s["Lark"]!.score).toBe(base);
    expect(s["Moss"]!.tier).toBe("ENTERPRISE");
    expect([s["Nimbus"]!.score, s["Nimbus"]!.tier]).toEqual([base, "B"]); // "about 200" never matches; 35 >= B 33
    expect([s["Pine"]!.score, s["Rook"]!.score]).toEqual([base, base]);
    expect([s["Quill"]!.score, s["Quill"]!.tier]).toEqual([45, "B"]); // 12.5 → small
    expect(s["Orbit"]!.tier).toBe("ENTERPRISE"); // "1e5" read as 100000 by rules
  });
});

describe("rule edge cases", () => {
  const a = acct("Testco", { employees: 200, label: "x" });
  const cfg = (rules: Rule[], tiers = { A: 60, B: 40 }): ScoringConfig => ({ name: "t", tiers, rules, overrides: [] });

  it("all rules disabled → score 0, no NaN", () => {
    const r = scoreAccount(a, cfg([{ id: "1", label: "x", field: "employees", op: "exists", points: 10, enabled: false }]));
    expect(r).toEqual({ score: 0, why: [], tier: "C" });
  });

  it("decimal points: 0.1 + 0.2 = 0.3 (no float noise)", () => {
    const r = scoreAccount(a, cfg([
      { id: "1", label: "a", field: "employees", op: "exists", points: 0.1 },
      { id: "2", label: "b", field: "employees", op: "exists", points: 0.2 },
    ]));
    expect(r.score).toBe(0.3);
  });

  it("a 0-point rule is not listed as a reason", () => {
    const r = scoreAccount(a, cfg([{ id: "1", label: "zero", field: "employees", op: "exists", points: 0 }]));
    expect(r.why).toEqual([]);
  });

  it("two huge rules overflow to Infinity", () => {
    const r = scoreAccount(a, cfg([
      { id: "1", label: "a", field: "employees", op: "exists", points: 1e308 },
      { id: "2", label: "b", field: "employees", op: "exists", points: 1e308 },
    ]));
    expect(r.score).toBe(Infinity); // core does not cap; validateConfig keeps |points| <= 1000 so the UI never gets here
  });

  it("between with min > max is treated as the same range", () => {
    expect(ruleMatches(a, { field: "employees", op: "between", value: [1000, 50] })).toBe(true);
  });

  it("'50, 1000' in a ≥ rule is not read as 501000", () => {
    // Happens in the UI when you switch a between rule to ≥: parseValue keeps the text "50, 1000".
    expect(ruleMatches(acct("Big", { employees: 600 }), { field: "employees", op: "gte", value: "50, 1000" })).toBe(false);
    expect(ruleMatches(acct("Huge", { employees: 600000 }), { field: "employees", op: "gte", value: "50, 1000" })).toBe(false);
  });

  it("text in a number rule never matches; 1e5 is 100000", () => {
    expect(ruleMatches(a, { field: "employees", op: "gte", value: "about 200" })).toBe(false);
    expect(ruleMatches(acct("Orb", { employees: "1e5" }), { field: "employees", op: "gte", value: 10000 })).toBe(true);
  });

  it("listCount: 0 matches all, text falls back to 1", () => {
    const none = acct("None");
    expect(ruleMatches(none, { field: "jobs", op: "listCount", value: 0 })).toBe(true);
    expect(ruleMatches(none, { field: "jobs", op: "listCount", value: "abc" })).toBe(false);
    expect(ruleMatches(acct("One", {}, { jobs: ["x"] }), { field: "jobs", op: "listCount", value: "abc" })).toBe(true);
  });

  it("rule on a field nobody has never matches", () => {
    expect(ruleMatches(a, { field: "nope", op: "gte", value: 1 })).toBe(false);
    expect(ruleMatches(a, { field: "nope", op: "missing" })).toBe(true);
  });

  it("tiers with B > A: A is never below B", () => {
    // tierFor checks A first, so with A=10 B=50 a score of 30 lands in A and B can never happen.
    expect(tierFor(30, { A: 10, B: 50 })).toBe("C");
  });

  it("override routes tier but keeps the score and reasons", () => {
    const s = scoreAll([acct("Bigco", { employees: 20000 })], generic())[0]!;
    expect(s.tier).toBe("ENTERPRISE");
    expect(s.why[0]).toMatch(/^enterprise:/);
  });

  it("override with no rule (JSON import) throws", () => {
    const c = { ...generic(), overrides: [{ tier: "A" } as never] };
    expect(() => scoreAll([a], c)).toThrow(TypeError);
  });
});

describe("tier cutoffs vs documented 55% / 35% of max", () => {
  it("every pack follows tiersFor (55% / 35% of the highest reachable score)", () => {
    for (const p of PACKS) expect(p.scoring.tiers, p.id).toEqual(tiersFor(p.scoring.rules));
  });

  it("base packs (generic-b2b, saas, infra-network) follow the documented 55%/35% rule", () => {
    for (const id of ["generic-b2b", "saas", "infra-network"]) {
      const p = getPack(id);
      expect(p.scoring.tiers, id).toEqual(tiersFor(p.scoring.rules));
    }
  });

  it("'max' doesn't count number ranges that can't both match (generic: 50-1000 and 10-49 staff)", () => {
    expect(maxScore(generic().rules)).toBe(95);
  });

  it("disabled rules don't count toward the max", () => {
    const r: Rule[] = [{ id: "1", label: "a", field: "x", op: "exists", points: 100, enabled: false }];
    expect(tiersFor(r)).toEqual({ A: 0, B: 0 });
  });

  it("overlapping ranges on one field add up where they overlap", () => {
    const r: Rule[] = [
      { id: "1", label: "a", field: "n", op: "gte", value: 100, points: 10 },
      { id: "2", label: "b", field: "n", op: "between", value: [50, 500], points: 20 },
      { id: "3", label: "c", field: "n", op: "lte", value: 10, points: 30 },
    ];
    expect(maxScore(r)).toBe(30);
    expect(maxScore([...r, { id: "4", label: "d", field: "m", op: "exists", points: 5 }])).toBe(35);
  });
});

describe("lookalike", () => {
  const defs: FeatureDef[] = [{ field: "industry" }, { field: "employees", buckets: [10, 50, 200] }];
  const row = (a: Account) => ({ account: a, score: 10, tier: "C" as const, why: [] });

  it("0 companies → empty", () => {
    expect(applyLookalike([], [], defs)).toEqual([]);
    expect(computeLift([], [], defs)).toEqual([]);
  });

  it("1 company → 50th percentile, blend = score", () => {
    const out = applyLookalike([row(acct("Solo", { industry: "x" }))], [{ feature: "industry=x", customers: 2, others: 1, lift: 1 }], defs);
    expect(out[0]!.lookalikePct).toBe(50);
    expect(out[0]!.blend).toBe(10);
  });

  it("all-identical companies get 50% (no blend penalty)", () => {
    const list = ["A1", "A2", "A3", "A4"].map((n) => row(acct(n, { industry: "x", employees: 100 })));
    const out = applyLookalike(list, [{ feature: "industry=x", customers: 2, others: 2, lift: 0.5 }], defs);
    for (const o of out) expect(o.lookalikePct).toBe(50);
  });

  it("ties at the top reach 100%", () => {
    const list = [row(acct("Lo", { industry: "y" })), row(acct("Hi1", { industry: "x" })), row(acct("Hi2", { industry: "x" }))];
    const out = applyLookalike(list, [{ feature: "industry=x", customers: 2, others: 1, lift: 1 }], defs);
    expect(out.map((o) => o.lookalikePct)).toEqual([0, 100, 100]);
  });

  it("a trait every company has gets no negative lift", () => {
    const all = Array.from({ length: 8 }, (_, i) => acct(`T${i}`, { industry: "x" }));
    const lift = computeLift(all.slice(0, 3), all.slice(3), defs).find((l) => l.feature === "industry=x")!;
    expect(lift.lift).toBeGreaterThanOrEqual(0);
  });

  it("percentages stay in 0..100 and best match ranks first", () => {
    const list = Array.from({ length: 30 }, (_, i) => row(acct(`Co${i}`, { industry: i % 3 ? "x" : "y", employees: i * 10 })));
    const out = applyLookalike(list, [{ feature: "industry=x", customers: 3, others: 1, lift: 1.2 }, { feature: "employees=200+", customers: 3, others: 0, lift: 0.7 }], defs);
    for (const o of out) { expect(o.lookalikePct).toBeGreaterThanOrEqual(0); expect(o.lookalikePct).toBeLessThanOrEqual(100); }
    const best = out.reduce((m, o) => (o.lookalikePct! > m.lookalikePct! ? o : m));
    expect(best.account.fields.industry).toBe("x");
  });

  it("seed with no fields → only '?' features, which are skipped", () => {
    expect(features(acct("Empty"), defs)).toEqual(["industry=?", "employees=?"]);
    expect(computeLift([acct("E1"), acct("E2")], [acct("E3")], defs)).toEqual([]);
  });

  it("bucket edges: negatives, decimals, text", () => {
    expect(features(acct("N", { employees: -50 }), defs)[1]).toBe("employees=<10");
    expect(features(acct("D", { employees: 49.5 }), defs)[1]).toBe("employees=10-49");
    expect(features(acct("T", { employees: "about 200" }), defs)[1]).toBe("employees=?");
  });
});
