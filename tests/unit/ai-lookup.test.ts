import { describe, expect, it } from "vitest";
import { asPlainPrompt, lookupPrompt, readJson } from "@potluck/ai";
import { applyLookup, getPack, lookupLines, ruleFields, toLookUp, type Account } from "@potluck/core";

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
});
