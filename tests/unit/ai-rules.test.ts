import { describe, expect, it } from "vitest";
import { asPlainPrompt, readJson, rulesPrompt } from "@potluck/ai";
import { autoCuts, buildMatcher, getPack, readRules, ruleFields, scoreAll, withRules, type Account } from "@potluck/core";

const accounts: Account[] = Array.from({ length: 10 }, (_, i) => ({
  id: `a${i}`, name: `Secret Co ${i}`, domain: `secret${i}.example`,
  fields: { country: i < 7 ? "US" : "DE", employees: 10 * (i + 1), "Company Email": `x${i}@secret.example`, "Account Manager": "Pat Doe", "Outstanding Balance": 5, City: `Town ${i}`, owner_x: "Jo", tag: i < 2 ? "Secret Co 1" : "ok" },
  lists: { tech: i % 2 ? ["Shopify"] : ["Shopify", "Stripe"] },
}));
const pack = getPack("infra-network");
const fields = ruleFields(accounts, pack, new Set(["a0", "a1"]));
const fact = (f: string) => fields.find((x) => x.field === f)?.facts;

describe("AI ranking rules", () => {
  it("shows the AI totals, never names, contacts, money or one-off values", () => {
    const all = asPlainPrompt(rulesPrompt({ want: "", seller: { product: "Cable" }, fields, current: [] }));
    expect(all).not.toMatch(/Secret|secret|Pat Doe|Balance|Manager|Email|Town|\bJo\b/);
    expect(fact("country")).toBe("10 of 10 companies; US (7, 2 customers), DE (3)");
    expect(fact("employees")).toBe("staff; 10 of 10 companies; number, middle half 30 to 80");
    expect(fact("tech")).toBe("software it uses; list, 10 of 10 companies; Shopify (10, 2 customers), Stripe (5, 1 customers)");
    expect(fact("max_port_g")).toBe("fastest exchange port in Gbps; not filled in yet, for example 100");
    expect(fact("personal")).toBeDefined();
  });

  it("skips columns that can't rank, and keeps Country apart from country", () => {
    const l = ruleFields(accounts.map((a, i) => ({ ...a, lists: {}, fields: { Country: i % 2 ? "US" : "DE", same: "x", when: `2026-01-0${i}`, empty: "" } })), getPack("generic-b2b"));
    const names = l.map((f) => f.field);
    expect(names).toContain("Country");
    for (const n of ["same", "when", "empty", "country"]) expect(names).not.toContain(n);
    expect(readRules([{ field: "country", op: "eq", value: "US", points: 5 }], l)![0]!.field).toBe("Country");
  });

  it("reads a chat answer, repairs small slips and drops what can't work", () => {
    const rules = readRules(readJson('Here you go:\n```json\n{"rules":[{"label":"US","field":"Country","op":"eq","value":["US","CA"],"points":"20"},{"label":"Stack","field":"tech","op":"in","value":"Stripe","points":10},{"field":"employees","op":"between","value":[500,20],"points":999},{"field":"made_up","op":"exists","points":5},{"field":"employees","op":"gte","value":"lots","points":5},{"field":"employees","op":"nope","value":1,"points":5},{"label":"Hobby","field":"personal","op":"truthy","points":-80}]}\n```'), fields)!;
    expect(rules.map(({ id: _, ...r }) => r)).toEqual([
      { label: "US", field: "country", op: "in", value: ["US", "CA"], points: 20 },
      { label: "Stack", field: "tech", op: "listHas", value: ["Stripe"], points: 10 },
      { label: "employees", field: "employees", op: "between", value: [20, 500], points: 50 },
      { label: "Hobby", field: "personal", op: "truthy", points: -50 },
    ]);
    const c = withRules(pack.scoring, rules);
    expect(c.overrides).toEqual(pack.scoring.overrides);
    expect(c.tiers.A).toBeGreaterThan(c.tiers.B);
    expect(new Set(scoreAll(accounts, c).map((s) => s.tier))).toEqual(new Set(["A", "B"]));
  });

  it("drops 'minus for not X' unless it is already a rule", () => {
    const a = [{ field: "country", op: "neq", value: "US", points: -20 }, { field: "tech", op: "exists", points: 5 }];
    expect(readRules(a, fields)!.map((r) => r.op)).toEqual(["exists"]);
    expect(readRules(a, fields, [{ id: "1", label: "x", field: "country", op: "neq", value: "US", points: -30 }])!.map((r) => r.op)).toEqual(["neq", "exists"]);
  });

  it("says no to answers without a usable rule", () => {
    for (const t of ["", "Sorry, I can't.", "{}", "[1,null]", '{"rules":[{"field":"country","op":"eq","value":"US","points":-5}]}', '{"rules":[{"field":"country","op":"eq","value":{},"points":5}]}']) expect(readRules(readJson(t), fields)).toBeNull();
  });

  it("a name with a slash matches itself", () => {
    const m = buildMatcher([{ name: "Blue Harbor / BHS" }]);
    expect(["Blue Harbor / BHS", "BHS", "Blue Harbor Inc"].map((n) => m(n)?.kind)).toEqual(["exact", "exact", "exact"]);
  });
});

describe("automatic cutoffs", () => {
  const cfg = { name: "t", overrides: [], tiers: { A: 999, B: 500 }, rules: [1, 2, 3, 4].map((n) => ({ id: `r${n}`, label: "x", field: "n", op: "gte" as const, value: n, points: 10 })) };
  const list = (ns: number[]): Account[] => ns.map((n, i) => ({ id: String(i), name: `C${i}`, fields: { n }, updatedAt: "" }));
  const split = (ns: number[]) => { const a = list(ns), t = autoCuts(a, cfg)!; const r = scoreAll(a, { ...cfg, tiers: t }); return ["A", "B", "C"].map((g) => r.filter((x) => x.tier === g).length); };
  it("spreads a list over A, B and C", () => {
    expect(split([...Array(3).fill(4), ...Array(9).fill(2), ...Array(18).fill(0)])).toEqual([3, 9, 18]);
    expect(split([4, ...Array(29).fill(1)])).toEqual([1, 29, 0]);
    expect(split([4, 3, ...Array(28).fill(0)])).toEqual([1, 1, 28]); // nobody with zero points gets into B
    expect(split([...Array(25).fill(4), ...Array(5).fill(1)])).toEqual([25, 5, 0]);
  });
  it("leaves the cutoffs alone when there is too little to go on", () => {
    expect(autoCuts(list([1, 2, 3]), cfg)).toBeNull();
    expect(autoCuts(list(Array(40).fill(2)), cfg)).toBeNull();
    expect(autoCuts(list(Array(40).fill(0)), cfg)).toBeNull();
  });
});
