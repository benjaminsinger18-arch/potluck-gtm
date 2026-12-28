import { markFigures } from "@potluck/core";
import { describe, expect, it, vi } from "vitest";
import { CALL, LINKEDIN, channelOf, draftFor, factsOf, fromPlain, getPack, hookFor, sayName, scoreAll, shield, templateFrom, toPlain, withPersonal, type Account } from "@potluck/core";
import { peopleFrom, fdicSource, type SourceContext } from "@potluck/sources";

const bank = (o: Partial<Account> = {}): Account => ({ id: "b", name: "Maple Test Bank, National Association", domain: "maple.example", fields: { contact: "Dana Q. Fields", contact_title: "CEO", phone: "(419) 555-0123", loan_growth_pct: 14.2, offices: 6, total_assets_usd: 480e6 }, ...o });
const me = { company: "Parlay", product: "Parlay", valueProp: "screens loan applications", senderName: "Sam", postalAddress: "1 Main St", optOutLine: "", euWarning: false };
const scored = (a: Account) => scoreAll([a], getPack("generic-b2b").scoring)[0]!;

describe("three ways to reach out", () => {
  it("LinkedIn and calls open with a real fact and carry no email footer", () => {
    for (const [channel, t] of [["linkedin", LINKEDIN], ["call", CALL]] as const) {
      const d = draftFor(scored(bank()), t.slice(0, 1), me, 1, {}, channel);
      expect(channelOf(d)).toBe(channel);
      expect(d.body).toContain("Saw Maple Test Bank grew loans 14% in the last year.");
      expect(d.body).toContain("Hi Dana");
      expect(d.body).not.toMatch(/1 Main St|National Association|\{\{|\[verify/);
      expect(d.flags).toEqual([]);
    }
  });
  it("email uses the fact too, and keeps its address line", () => {
    const d = draftFor(scored(bank()), getPack("generic-b2b").templates, me);
    expect(d.subject).toBe("Question for Maple Test Bank");
    expect(d.body).toContain("grew loans 14%");
    expect(d.body).toContain("1 Main St");
    expect(d.channel).toBeUndefined();
  });
  it("nothing known: marked for you, never made up", () => {
    const d = draftFor(scored(bank({ fields: {} })), LINKEDIN.slice(0, 1), me, 1, {}, "linkedin");
    expect(d.body).toContain("[verify: something real about them]");
    expect(hookFor(bank({ fields: { loan_growth_pct: "n/a", months_since_merger: "" } }))).toBe("");
  });
  it("a shrinking or flat bank isn't congratulated", () => expect(factsOf(bank({ fields: { loan_growth_pct: -8, deposit_growth_pct: 1 } })).filter((f) => f.hook)).toEqual([]));
  it("old workspaces get the new first email, changed ones are left alone", () => {
    const old = getPack("generic-b2b").templates.filter((t) => t.id !== "personal");
    expect(withPersonal(old)[0]!.id).toBe("personal");
    expect(withPersonal(withPersonal(old))).toHaveLength(4);
    expect(withPersonal([old[0]!])).toHaveLength(1);
  });
});

describe("plain words", () => {
  it("[blanks] become fields, unknown ones stay for you", () => {
    expect(fromPlain("Hi [first name] at [company] in [city]")).toBe("Hi {{first_name | there}} at {{name}} in {{city}}");
    expect(fromPlain("See [our deck]")).toBe("See [our deck]");
    expect(fromPlain("See [our deck]", true)).toBe("See [verify: our deck]");
    expect(fromPlain("[verify: price] {{name}}", true)).toBe("[verify: price] {{name}}");
  });
  it("reads an AI's answer, tidy or not", () => {
    const t = templateFrom("```\n**Subject:** [something real about them]\n\nHi `[first name]`,\n\n[something real about them].\n\n[my product] [what it does].\n```");
    expect(t.subject).toBe("Question for {{name}}");
    expect(t.body).toBe("Hi {{first_name | there}},\n\n{{hook | [verify: something real about them]}}\n\n{{product}} {{valueProp}}.");
  });
  it("drops a doubled \"I saw\" and a sign-off", () => {
    const t = templateFrom("Subject: Hi\n\nHi [first name],\n\nI saw [something real about them].\n\nWorth a look?\n\nBest,\n[my name]\n[my company]");
    expect(t.body).toBe("Hi {{first_name | there}},\n\n{{hook | [verify: something real about them]}}\n\nWorth a look?");
  });
  it("goes there and back", () => { for (const t of [...LINKEDIN, ...CALL]) expect(fromPlain(toPlain(t.body), true).replace(/ *\| [^}]*\}\}/g, "}}")).toBe(t.body.replace(/ *\| [^}]*\}\}/g, "}}")); });
  it("says a company's name the way people do", () => {
    expect(["Acme, Inc.", "Acme Bank, N.A.", "Transpecos Banks, SSB", "Incline", "Inc."].map(sayName)).toEqual(["Acme", "Acme Bank", "Transpecos Banks", "Incline", "Inc."]);
    expect(shield("Hi Harbor and Harbor, Inc.", { companies: ["Harbor, Inc."] }).text).not.toContain("Harbor");
  });
});

describe("who runs it", () => {
  it("reads names with titles, not menu words", () => {
    const html = `<nav><a>About Our Bank</a><p>President</p></nav><div><h3>Lee Park</h3><p>Vice President, Lending</p></div><div><h3>Dana Q. Fields</h3><span>President &amp; CEO</span></div><p>Maria O’Neil, Chief Credit Officer</p><h3>Commercial Lending</h3><p>Ask a loan officer or manager</p><h3>Jo Smith</h3><p>Loved the service. The manager was great.</p>`;
    expect(peopleFrom(html)).toEqual([{ name: "Dana Q. Fields", title: "President & CEO" }, { name: "Maria O’Neil", title: "Chief Credit Officer" }, { name: "Lee Park", title: "Vice President, Lending" }]);
  });
});

describe("bank facts", () => {
  const ctx = (inst: object[], fin: object[]) => { const f = vi.fn(async (u: RequestInfo | URL) => new Response(JSON.stringify({ data: (String(u).includes("/institutions") ? inst : fin).map((data) => ({ data })) }))); return { ctx: { fetch: f as unknown as typeof fetch } as SourceContext, f }; };
  const q = (d: string, l: number) => ({ REPDTE: d, ASSET: 500000, DEP: 400000, NUMEMP: 79, LNLSNET: l, OFFDOM: 4, EEFFR: 61.234 });
  it("works out a year's growth from the same quarter", async () => {
    const { ctx: c } = ctx([{ CERT: 7, WEBADDR: "www.maple.example", NAME: "Maple" }], [q("20260930", 114), q("20260630", 1), q("20250930", 100)]);
    expect((await fdicSource.run(bank({ fields: {} }), c)).fields).toMatchObject({ fdic_cert: 7, employees: 79, total_assets_usd: 500e6, offices: 4, loan_growth_pct: 14, bank_facts_date: "2026-09-30" });
  });
  it("another bank with the same name isn't used, and other companies aren't asked about", async () => {
    const a = ctx([{ CERT: 7, WEBADDR: "www.other.example", NAME: "Maple Test Bank" }], [q("20260930", 1)]);
    expect(await fdicSource.run(bank({ fields: {} }), a.ctx)).toEqual({});
    const b = ctx([], []);
    expect(await fdicSource.run({ id: "x", name: "Acme Robotics", domain: "acme.example", fields: {} }, b.ctx)).toEqual({});
    expect(b.f).not.toHaveBeenCalled();
  });
});

describe("markFigures", () => {
  const given = ["1,187 open jobs", "Yearly sales, dollars 311448000", "Founded 2013", "We save banks 30% on loan paperwork"];
  const check = (t: string) => markFigures(t, given);
  it("marks figures that nobody gave the AI", () => {
    expect(check("We cut costs 40%.")).toBe("We cut costs [verify: 40%].");
    expect(check("Banks see 3x faster loans, saving $2.5 million, 500+ in all")).toBe("Banks see [verify: 3x] faster loans, saving [verify: $2.5 million], [verify: 500+] in all");
    expect(check("Since 2012, you grew.")).toBe("Since [verify: 2012], you grew.");
  });
  it("leaves known, rounded and small ones alone", () => {
    for (const t of ["About 1,200 open jobs, wow", "Saw you hit $311M", "You started in 2013.", "It saves 30%", "I have 2 ideas. Got 15 minutes? A 10-minute call at 10:30, or 11 am, we're here 24/7", "See https://a.example/500 now", "[verify: 40%] ok"]) expect(check(t)).toBe(t);
  });
  it("doesn't take its own unchecked figure as known", () => {
    expect(markFigures("We cut costs 40%", ["We cut costs [verify: 40%]"])).toBe("We cut costs [verify: 40%]");
  });
});
