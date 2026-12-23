import { describe, expect, it } from "vitest";
import { asPlainPrompt, lookupPrompt, readJson } from "@potluck/ai";
import { applyApollo, applyLookup, getPack, lookupLines, ruleFields, toLookUp, type Account } from "@potluck/core";

const a = (id: string, name: string, fields: Account["fields"] = {}, domain?: string): Account => ({ id, name, fields, ...(domain ? { domain } : {}) });
const list = [a("1", "Alpha Fiber, Inc.", { City: "Reno", "State/Province": "NV", Country: "US", "Company Email": "pat@alpha.example", "Outstanding Balance": 9 }), a("2", "Beta Net", { employees: 40 }), a("3", "Gamma")];

describe("AI company lookup", () => {
  it("sends name, website and place only", () => {
    expect(lookupLines(list)).toEqual(["1. Alpha Fiber, Inc. | Reno, NV, US", "2. Beta Net", "3. Gamma"]);
    const p = asPlainPrompt(lookupPrompt({ lines: lookupLines(list), netTypes: ["NSP"] }));
    expect(p).not.toMatch(/pat@|Balance/);
    expect(p).toContain('"net_type":"one of: NSP"');
  });

  it("fills blanks, keeps what is there, skips guesses and mix-ups", () => {
    const r = applyLookup(list, readJson('Sure:\n```json\n[{"n":1,"name":"Alpha Fiber Inc","website":"https://www.alpha.example/about","employees":"1,200+","industry":"Fiber ISP","net_type":"cable/dsl/isp","city":"Las Vegas","state":"Nevada","expanding":"Yes","news":"Opened a  Reno site","source":"https://alpha.example/news"},{"n":2,"website":"unknown","employees":99,"net_type":"Made up","industry":"N/A","expanding":"no","source":"javascript:alert(1)"},{"n":3,"name":"Other Company","website":"other.example"},{"n":9,"website":"x.example"}]\n```'), "2026-12-23")!;
    expect(r.found).toBe(1);
    const [x, y, z] = r.accounts;
    expect(x).toMatchObject({ domain: "alpha.example", fields: { City: "Reno", employees: 1200, industry: "fiber isp", net_type: "Cable/DSL/ISP", state: "NV", expanding: "yes", news: "Opened a Reno site", source: "https://alpha.example/news", _src_ai: "2026-12-23", _src_employees: "ai" } });
    expect(x!.fields.city).toBeUndefined();
    expect(y!.fields).toEqual({ employees: 40, _src_ai: "2026-12-23" });
    expect(y!.domain).toBeUndefined();
    expect(z).toEqual(list[2]); // asked again next time
    expect(toLookUp(r.accounts).map((q) => q.id)).toEqual(["3"]);
    expect(ruleFields(r.accounts, getPack("infra-network")).map((f) => f.field)).not.toContain("news");
  });

  it("says no to answers without a company", () => {
    for (const t of ["", "I can't browse", "{}", "[]", "[null]", '[{"n":7}]']) expect(applyLookup(list, readJson(t), "x")).toBeNull();
  });

  it("Apollo: matches by website or name, whatever the order, and drops strangers", () => {
    const l = [a("1", "Alpha Fiber, Inc."), a("2", "Beta Net", {}, "beta.example"), a("3", "Gamma")];
    const r = applyApollo(l, [null, { name: "Totally Different", primary_domain: "td.example", estimated_num_employees: 9 }, { name: "BN Holdings", primary_domain: "beta.example", estimated_num_employees: 30, state: "Texas" }, { name: "Alpha Fiber", primary_domain: "alpha.example", industry: "Telecommunications", estimated_num_employees: null }], "d");
    expect(r.found).toBe(2);
    expect(r.accounts[0]).toMatchObject({ domain: "alpha.example", fields: { industry: "telecommunications", _src_apollo: "d" } });
    expect(r.accounts[1]!.fields).toMatchObject({ employees: 30, state: "TX" });
    expect(r.accounts[2]).toMatchObject({ name: "Gamma", fields: { _src_apollo: "d" } });
    expect(r.accounts[2]!.domain).toBeUndefined();
    expect(toLookUp(r.accounts).map((x) => x.id)).toEqual(["3"]);
  });
});
