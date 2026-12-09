import { describe, expect, it } from "vitest";
import { createProvider, asPlainPrompt, rewriteDraftPrompt, PRESETS } from "@potluck/ai";
import { detectTech, enrich, mergeResult, SOURCES, type Source } from "@potluck/sources";

describe("ai", () => {
  it("mock provider streams and returns text with no network", async () => {
    const p = createProvider({ kind: "mock" })!;
    let streamed = "";
    const out = await p.complete({ messages: [{ role: "user", content: "hi" }], onText: (t) => (streamed += t) });
    expect(out).toBe("MOCK: hi");
    expect(streamed).toBe(out);
  });
  it("no-AI and copy modes make no provider", () => {
    expect(createProvider({ kind: "none" })).toBeNull();
    expect(createProvider({ kind: "copy" })).toBeNull();
  });
  it("every cloud preset declares its hosts for the CSP", () => {
    for (const p of PRESETS) if (p.needsKey) expect(p.hosts.length).toBeGreaterThan(0);
  });
  it("builds a plain prompt for copy-paste mode", () => {
    const t = asPlainPrompt(rewriteDraftPrompt({ draft: "Hello", tone: "warm", product: "X", facts: ["hiring SREs"] }));
    expect(t).toContain("hiring SREs");
    expect(t).toContain("[verify");
  });
});

describe("sources", () => {
  it("detects SaaS tools from DNS records", () => {
    expect(detectTech(["v=spf1 include:_spf.google.com include:mail.zendesk.com ~all", "atlassian-domain-verification=abc", "hubspot-developer-verification=x"], ["1 aspmx.l.google.com."]))
      .toEqual(["Atlassian", "Google Workspace", "HubSpot", "Zendesk"]);
  });
  it("every source says what it sends", () => {
    for (const s of SOURCES) expect(s.sends.length).toBeGreaterThan(10);
  });
  it("user data wins over source data, source data refreshes", () => {
    let a = mergeResult({ id: "a", name: "A", fields: { employees: 10 } }, { fields: { employees: 999, industry: "saas" } }, "wikidata");
    expect(a.fields).toMatchObject({ employees: 10, industry: "saas" });
    a = mergeResult(a, { fields: { industry: "fintech" } }, "wikidata");
    expect(a.fields.industry).toBe("fintech");
  });
  it("enrich collects errors instead of throwing", async () => {
    const boom: Source = { id: "boom", label: "x", emoji: "", blurb: "", sends: "nothing at all", hosts: [], browser: true, run: async () => { throw new Error("down"); } };
    const ok: Source = { ...boom, id: "ok", run: async () => ({ lists: { tech: ["Slack"] } }) };
    const r = await enrich([{ id: "a", name: "A", fields: {} }], [boom, ok], { fetch: (() => { throw new Error("no net"); }) as unknown as typeof fetch });
    expect(r.errors).toEqual([{ account: "A", source: "boom", error: "down" }]);
    expect(r.accounts[0]!.lists?.tech).toEqual(["Slack"]);
  });
});
