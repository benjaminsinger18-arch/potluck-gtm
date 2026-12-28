import { describe, expect, it, test } from "vitest";
import { accountsFromCsv, accountsFromDomains, applyLookalike, buildMatcher, computeLift, dedupe, emailsFor, emptyPlan, fieldOf, openerFor, diffConfig, diffSnapshots, draftFor, exportVault, render, getPack, groupOf, importVault, nextBatch, norm, parseCsv, rootDomain, scoreAll, shield, toCsv, toEml, unshield, type Account, type ScoringConfig, isProspect } from "@potluck/core";

const cfg: ScoringConfig = {
  name: "t", tiers: { A: 60, B: 40 },
  rules: [
    { id: "size", label: "Size", field: "employees", op: "between", value: [50, 1000], points: 40 },
    { id: "hiring", label: "Hiring", field: "jobs", op: "listCount", value: 1, points: 25 },
    { id: "us", label: "US", field: "country", op: "in", value: ["us"], points: 10 },
    { id: "free", label: "Free mail", field: "domain", op: "eq", value: "gmail.com", points: -50 },
  ],
  overrides: [{ tier: "ENTERPRISE", label: "huge", rule: { field: "employees", op: "gte", value: 10000 } }],
};

const acct = (id: string, name: string, fields: Account["fields"], lists?: Account["lists"]): Account => ({ id, name, domain: id, fields, lists });

describe("scoring", () => {
  const accounts = [
    acct("alpha.com", "Alpha", { employees: 200, country: "US" }, { jobs: ["SRE"] }),
    acct("beta.com", "Beta", { employees: 200 }),
    acct("gamma.com", "Gamma", { employees: 20 }),
    acct("mega.com", "Mega", { employees: 50000 }),
    acct("cust.com", "Customer Robotics Inc", { employees: 200 }),
    acct("maybe.io", "Customer Robotics Labs", { employees: 200 }),
    acct("nope.com", "Nope", { employees: 200 }),
  ];
  const scored = scoreAll(accounts, cfg, {
    customers: [{ name: "Customer Robotics, Inc.", domain: "cust.com" }],
    excludes: [{ name: "Nope LLC" }],
  });
  const by = (id: string) => scored.find((s) => s.account.id === id)!;

  it("assigns tiers from points", () => {
    expect(by("alpha.com")).toMatchObject({ score: 75, tier: "A" });
    expect(by("beta.com")).toMatchObject({ score: 40, tier: "B" });
    expect(by("gamma.com")).toMatchObject({ score: 0, tier: "C" });
  });
  it("explains every point", () => {
    expect(by("alpha.com").why).toEqual(["+40 Size", "+25 Hiring", "+10 US"]);
  });
  it("applies overrides, customers and exclusions", () => {
    expect(by("mega.com").tier).toBe("ENTERPRISE");
    expect(by("cust.com").tier).toBe("CUSTOMER");
    expect(["A", "B", "C"]).toContain(groupOf(by("cust.com"))); // listed by score too
    expect(by("maybe.io").tier).toBe("CHECK");
    expect(by("nope.com").tier).toBe("EXCLUDED");
  });
  it("sorts deterministically", () => {
    const again = scoreAll([...accounts].reverse(), cfg, { customers: [{ name: "Customer Robotics, Inc.", domain: "cust.com" }], excludes: [{ name: "Nope LLC" }] });
    expect(again.map((s) => s.account.id)).toEqual(scored.map((s) => s.account.id));
    expect(scored[0]!.account.id).toBe("alpha.com");
  });
  it("logs weight changes with a date", () => {
    const after = { ...cfg, rules: cfg.rules.map((r) => (r.id === "size" ? { ...r, points: 30 } : r)), tiers: { A: 70, B: 40 } };
    expect(diffConfig(cfg, after, "2026-12-08")).toEqual([
      { at: "2026-12-08", kind: "weight", text: '"Size": 40 → 30' },
      { at: "2026-12-08", kind: "weight", text: "Tier cutoffs A≥70, B≥40 (were A≥60, B≥40)" },
    ]);
  });
  it("ships packs that score", () => {
    const p = getPack("generic-b2b");
    expect(scoreAll([acct("x.com", "X", { employees: 300, industry: "software" })], p.scoring)[0]!.tier).toBe("B");
  });
});

describe("matching", () => {
  it("normalizes legal suffixes and AS numbers", () => {
    expect(norm("ACME Networks, Inc. (AS12345)")).toBe("acme networks");
    expect(norm("Café Holdings GmbH")).toBe("cafe");
  });
  it("finds root domains", () => {
    expect(rootDomain("https://www.shop.acme.co.uk/path")).toBe("acme.co.uk");
    expect(rootDomain("WWW.Acme.com")).toBe("acme.com");
  });
  it("matches exact, likely and not at all", () => {
    const m = buildMatcher([{ name: "Blue Harbor Systems / BHS" }, { name: "Acme", domain: "acme.com" }]);
    expect(m("Blue Harbor Systems LLC")?.kind).toBe("exact");
    expect(m("Totally Different", "acme.com")?.kind).toBe("exact");
    expect(m("Blue Harbor Cloud")?.kind).toBe("likely");
    expect(m("Harbor Freight")).toBeNull();
    const n = buildMatcher([{ name: "Ridge Workers Union 42" }]);
    expect(n("Ridge Workers Union 43")).toBeNull();
    expect(n("Ridge Workers Union")?.kind).toBe("likely");
  });
});

describe("csv", () => {
  it("parses quotes, commas, newlines and BOM", () => {
    expect(parseCsv('﻿a,b\n"x, y","he said ""hi"""\r\n"multi\nline",2\n')).toEqual([["a", "b"], ["x, y", 'he said "hi"'], ["multi\nline", "2"]]);
  });
  it("detects semicolons", () => {
    expect(parseCsv("a;b\n1;2")).toEqual([["a", "b"], ["1", "2"]]);
  });
  it("blocks formula injection on export", () => {
    expect(toCsv([["=HYPERLINK(\"x\")", "+1", "ok"]])).toBe("\"'=HYPERLINK(\"\"x\"\")\",'+1,ok\n");
  });
  it("imports accounts with guessed columns", () => {
    const { accounts, columns } = accountsFromCsv("Company Name,Website,Employees\nAcme,https://www.acme.com/,1,200\nBeta,beta.io,50");
    expect(columns).toEqual({ name: 0, domain: 1 });
    expect(accounts[1]).toMatchObject({ id: "beta.io", name: "Beta", fields: { employees: 50 } });
  });
  it("dedupes by domain and keeps fields", () => {
    const d = dedupe([acct("a.com", "A", { x: 1 }), { id: "a2", name: "A Inc", domain: "www.a.com", fields: { y: 2 } }]);
    expect(d).toHaveLength(1);
    expect(d[0]!.fields).toEqual({ x: 1, y: 2 });
  });
  it("turns pasted domains into accounts", () => {
    expect(accountsFromDomains("https://acme.com, beta.io\nnot a domain").map((a) => a.id)).toEqual(["acme.com", "beta.io"]);
  });
});

describe("lookalike", () => {
  it("computes lift and blends", () => {
    const defs = [{ field: "industry" }];
    const customers = [1, 2, 3, 4].map((i) => acct(`c${i}`, `C${i}`, { industry: "saas" }));
    const others = [1, 2, 3, 4, 5, 6].map((i) => acct(`o${i}`, `O${i}`, { industry: i < 5 ? "retail" : "saas" }));
    const lifts = computeLift(customers, others, defs);
    expect(lifts[0]!.feature).toBe("industry=saas");
    expect(lifts[0]!.lift).toBeGreaterThan(0);
    const scored = scoreAll(others, cfg);
    const blended = applyLookalike(scored, lifts, defs);
    const saas = blended.find((s) => s.account.id === "o5")!;
    const retail = blended.find((s) => s.account.id === "o1")!;
    expect(saas.lookalikePct!).toBeGreaterThan(retail.lookalikePct!);
    expect(saas.blend).toBe(saas.score + Math.round((saas.lookalikePct! - 50) * 0.4));
  });
});

describe("signals", () => {
  it("diffs snapshots into events", () => {
    const prev = [acct("a", "A", { ports: 2, stage: "seed" }, { jobs: ["SRE"] }), acct("gone", "Gone", {})];
    const next = [acct("a", "A", { ports: 4, stage: "series a" }, { jobs: ["SRE", "AE"] }), acct("new", "New", {})];
    const ev = diffSnapshots(prev, next, "2026-12-08");
    expect(ev.map((e) => `${e.accountId}:${e.kind}:${e.detail}`)).toEqual([
      "a:changed:stage: seed → series a",
      "a:increased:ports: 2 → 4",
      "a:list_added:New jobs: AE",
      "gone:removed:Removed",
      "new:new_account:New account appeared",
    ]);
  });
});

describe("drafts", () => {
  const p = { company: "Potluck", product: "Potluck", valueProp: "finds buyers", senderName: "Sam", postalAddress: "", optOutLine: "", euWarning: true };
  it("renders, flags missing facts and adds a compliance footer", () => {
    const s = scoreAll([acct("alpha.com", "Alpha", { employees: 200 }, { jobs: ["SRE", "AE"] })], cfg)[0]!;
    const d = draftFor(s, getPack("generic-b2b").templates, p);
    expect(d.templateId).toBe("hiring");
    expect(d.subject).toBe("Alpha is hiring: SRE, AE");
    expect(d.body).toContain("[hypothesis: the pain this role exists to fix]");
    expect(d.body).toContain("[verify: postal address]");
    expect(d.flags).toEqual(expect.arrayContaining(["missing-postal-address", "eu-check-lawful-basis"]));
  });
  it("never targets technical-only contacts", () => {
    const a = { ...acct("n.com", "N", {}), contacts: [{ email: "noc@n.com", kind: "technical" as const }] };
    const d = draftFor(scoreAll([a], cfg)[0]!, getPack("generic-b2b").templates, p);
    expect(d.flags.some((f) => f.startsWith("only-technical"))).toBe(true);
  });
  it("picks a batch: tiers A then B, one per domain, skips drafted, capped", () => {
    const list = scoreAll([
      acct("a.com", "A", { employees: 100 }, { jobs: ["x"] }), acct("b.com", "B", { employees: 100 }),
      acct("c.com", "C", { employees: 100 }, { jobs: ["x"] }), acct("d.com", "D", {}),
    ], cfg);
    expect(nextBatch(list, new Set(["a.com"]), 2).map((s) => s.account.id)).toEqual(["c.com", "b.com"]);
  });
  it("writes unsent .eml files", () => {
    const eml = toEml({ accountId: "a", accountName: "A", templateId: "t", step: 1, subject: "Héllo", body: "Hi", flags: [] });
    expect(eml).toContain("X-Unsent: 1");
    expect(eml).toContain("Subject: =?UTF-8?B?");
  });
});

describe("privacy", () => {
  it("shields and restores PII", () => {
    const src = "Email jane.doe@acme.com or call +1 415-555-0132. Jane Doe at Acme says hi.";
    const s = shield(src, { names: ["Jane Doe"], companies: ["Acme"] });
    expect(s.text).not.toMatch(/jane\.doe|555|Jane Doe|Acme/);
    expect(s.counts).toMatchObject({ EMAIL: 1, PHONE: 1, PERSON: 1, COMPANY: 1 });
    expect(unshield(s.text, s.map)).toBe(src);
  });
  it("round-trips an encrypted vault and rejects a wrong passphrase", async () => {
    const v = await exportVault("correct horse battery staple", { secret: [1, 2, 3] });
    expect(JSON.stringify(v)).not.toContain("secret");
    expect(await importVault("correct horse battery staple", v)).toEqual({ secret: [1, 2, 3] });
    await expect(importVault("wrong", v)).rejects.toThrow();
  }, 20000);
});

import { render as renderTpl } from "@potluck/core";
it("empty profile values become [verify] instead of blank", () => {
  const r = renderTpl("{{product}} {{valueProp}}.", { id: "a", name: "A", fields: {} }, { product: "", valueProp: "" });
  expect(r.text).toBe("[verify: product] [verify: valueProp].");
  expect(r.missing).toEqual(["product", "valueProp"]);
});

import { PACKS as ALL_PACKS, scoreAll as scoreAllPacks } from "@potluck/core";
describe("packs", () => {
  it("every pack has unique id, rules and sane tiers", () => {
    const ids = new Set(ALL_PACKS.map((p) => p.id));
    expect(ids.size).toBe(ALL_PACKS.length);
    expect(ALL_PACKS.length).toBeGreaterThanOrEqual(19);
    for (const p of ALL_PACKS) {
      expect(p.scoring.rules.length).toBeGreaterThan(3);
      expect(p.scoring.tiers.A).toBeGreaterThan(p.scoring.tiers.B);
      expect(p.templates.length).toBeGreaterThan(0);
      expect(() => scoreAllPacks([{ id: "x", name: "X", fields: { employees: 100 } }], p.scoring)).not.toThrow();
    }
  });
});

import { accountsFromCsv as fromCsv, toCsv as csvOut } from "@potluck/core";
describe("csv lists and numbers", () => {
  it("reads list columns and leaves negative numbers alone", () => {
    const { accounts } = fromCsv("name,domain,jobs\nA,a.example,Engineer; Designer\n");
    expect(accounts[0]!.lists?.jobs).toEqual(["Engineer", "Designer"]);
    expect(csvOut([[-35, "-35", "=1+1"]])).toBe("-35,'-35,'=1+1\n");
  });
});

import { whyNow } from "../../packages/core/src/drafts";
describe("whyNow", () => {
  const acc = (fields: Account["fields"]): Account => ({ id: "x", name: "Acme Networks", fields });
  const me = { company: "Testco", product: "Fakeflow", valueProp: "cuts close time", senderName: "Pat Tester", postalAddress: "1 Fake St, Reno, NV 89501", optOutLine: "", euWarning: false };
  const tpl = [{ id: "port", label: "New port", when: { field: "new_ports", present: true }, subject: "{{name}}'s new ports", body: "Hi {{first_name | there}}, {{why}}." }, { id: "default", label: "Default", subject: "Idea for {{name}}", body: "Hi {{first_name | there}}." }];
  const draft = (fields: Account["fields"], step = 1) => draftFor({ account: acc(fields), score: 5, fit: 90, tier: "A", why: ["+25 Carrier or ISP"] }, tpl, me, step);
  it("uses the company's own reason, never rule names or points", () => {
    expect(whyNow(acc({ trigger: "New 100G port" }))).toBe("New 100G port");
    expect(whyNow(acc({}))).toBe("[hypothesis: why now]");
    const d = draft({ new_ports: 2, trigger: "New 100G port", contact: "Dana Example" });
    expect(d.subject).toBe("Acme Networks' new ports");
    expect(d.body).toContain("Hi Dana, New 100G port.");
    expect(draft({ new_ports: 2 }).body).not.toMatch(/carrier|\+\d/i);
  });
  it("no new ports is not a new-port email, and an inbox is not a first name", () => {
    expect(draft({ new_ports: 0 }).subject).toBe("Idea for Acme Networks");
    for (const contact of ["info@acme.example", "Sales", ""]) expect(draft({ contact }).body).toContain("Hi there.");
    expect(draft({ contact: "Dr. Dana Example" }).body).toContain("Hi Dana.");
  });
  it("an email written for the company is used as it is, signed once", () => {
    const own = draft({ email_subject: "Your step", email_body: "Hi Dana,\n\nHello." });
    expect(own).toMatchObject({ templateId: "own", subject: "Your step", flags: [] });
    expect(own.body).toMatch(/^Hi Dana,\n\nHello\.\n\nPat Tester, Testco\n1 Fake St/);
    const signed = "Hi Dana,\n\nHello.\n\nPat\n1 Fake St, Reno, NV, 89501\nReply no";
    expect(draft({ email_body: signed }).body).toBe(signed);
    expect(draft({ email_body: signed }).flags).toContain("missing-subject");
    expect(draft({ email_body: signed }, 2).templateId).toBe("default");
  });
  it("prospects: an import can set or clear the mark, enriching keeps it, customers never are", () => {
    const a = { ...acc({}), domain: "acme.example" };
    const p = dedupe([a], [{ ...a, prospect: true }])[0]!;
    expect(p.prospect).toBe(true);
    expect(dedupe([p], [a])[0]!.prospect).toBe(true);
    expect(dedupe([p], [{ ...a, prospect: false }])[0]!.prospect).toBe(false);
    const row = { account: p, score: 1, fit: 1, tier: "A" as const, why: [] };
    expect(isProspect(row)).toBe(true);
    expect(isProspect({ ...row, tier: "CUSTOMER", grade: "A" })).toBe(false);
  });
});

describe("regex safety (CodeQL fixes)", () => {
  const acct: Account = { id: "a", name: "Acme", fields: { city: "Austin" } };
  it("render keeps merge-field behavior", () => {
    expect(render("Hi {{ name }} in {{city}}", acct).text).toBe("Hi Acme in Austin");
    expect(render("{{ region | your area }}", acct).text).toBe("your area");
    expect(render("{{missing}}", acct)).toEqual({ text: "[verify: missing]", missing: ["missing"] });
    expect(render("{{ x }}", acct, { x: "y" }).text).toBe("y");
    expect(render("{{ <bad> }}", acct)).toEqual({ text: "[verify: {{ <bad> }}]", missing: ["{{ <bad> }}"] });
  });
  it("render is fast on hostile input", () => {
    const t = performance.now();
    render("{{{{" + " ".repeat(50_000) + "x", acct);
    render("{{{{|" + "{{{{||".repeat(20_000), acct);
    expect(performance.now() - t).toBeLessThan(200);
  });
  it("csv lists split on ; and | with spaces, fast", () => {
    const { accounts } = accountsFromCsv("name,jobs\nAcme, a ; b|c \n");
    expect(accounts[0]!.lists?.jobs).toEqual(["a", "b", "c"]);
    const t = performance.now();
    accountsFromCsv("name,jobs\nAcme,a" + " ".repeat(50_000) + "b\n");
    expect(performance.now() - t).toBeLessThan(200);
  });
  it("matcher splits 'A / B' aliases only around spaced slashes, fast", () => {
    const m = buildMatcher([{ name: "Blue  Harbor /  BHS" }, { name: "AC/DC Supply" }]);
    expect(m("BHS")?.kind).toBe("exact");
    expect(m("AC/DC Supply")?.kind).toBe("exact");
    const t = performance.now();
    buildMatcher([{ name: "a" + " ".repeat(50_000) + "b" }]);
    expect(performance.now() - t).toBeLessThan(200);
  });
});

describe("agent finds, 2026-12-26", () => {
  test("two long names that shorten to the same id stay two companies", () => {
    const long = "First Community Bank and Trust Company of the Greater Northwest Territory";
    const { accounts } = accountsFromCsv(`company\n${long} East\n${long} West`);
    const all = dedupe([], accounts);
    expect(all).toHaveLength(2);
    expect(new Set(all.map((a) => a.id)).size).toBe(2);
    expect(dedupe(all, accounts)).toHaveLength(2);
  });
  test("a playbook's field comes from who it sells to, and stays open when unclear", () => {
    const plan = (who: string[], icp = {}) => ({ ...emptyPlan(), who, icp });
    expect(fieldOf(plan(["community banks", "credit unions"], { buyer: "Chief Lending Officer" }))).toBe("financial-services");
    expect(fieldOf(plan(["dental clinics"]))).toBe("healthcare");
    expect(fieldOf(plan(["hospitals", "schools"]))).toBeNull();
    expect(fieldOf(plan(["companies with 50 people"]))).toBeNull();
  });
  test("follow-ups come after your first email, and reply to it", () => {
    const [s] = scoreAll([{ id: "a", name: "Lakeside Bank", fields: {} }], getPack("generic-b2b").scoring);
    const first = [{ id: "mine", label: "Yours", subject: "Loan papers at {{name}}", body: "First." }], mine = [{ id: "plan1", label: "Follow-up 1", subject: "Re: {{name}}", body: "Second." }];
    const p = { product: "", company: "Harborlight", valueProp: "", senderName: "", postalAddress: "" };
    expect(emailsFor(s!, first, mine, p).map((d) => [d.step, d.subject, d.body.split("\n")[0]])).toEqual([[1, "Loan papers at Lakeside Bank", "First."], [2, "Re: Loan papers at Lakeside Bank", "Second."]]);
    const std = emailsFor(s!, first, getPack("generic-b2b").sequence, p);
    expect(std.map((d) => d.step)).toEqual([1, 2, 3, 4, 5]);
    expect(std[0]!.body).toContain("First.");
  });
  test("a change becomes an opening line only when it can be said plainly", () => {
    const a = (fields: Record<string, string | number>, lists = {}) => [{ id: "a", name: "Lakeside Bank", fields, lists }];
    const say = (x: ReturnType<typeof a>, y: ReturnType<typeof a>) => diffSnapshots(x, y).map((e) => openerFor(e));
    expect(say(a({ employees: 310 }), a({ employees: 1340 }))).toEqual(["Saw Lakeside Bank grew from 310 to 1,340 people."]);
    expect(say(a({}, { jobs: ["Teller"] }), a({}, { jobs: ["Teller", "Credit Analyst"] }))).toEqual(["Saw Lakeside Bank has a new opening: Credit Analyst."]);
    expect(say(a({ acquired: "" }), a({ acquired: "Bay Savings" }))).toEqual(["Saw Lakeside Bank merged with Bay Savings."]);
    expect(say(a({ employees: 310 }), a({ employees: 200 }))).toEqual([""]);
    expect(diffSnapshots(a({ m: "" }), a({ m: 2 }))[0]!.detail).toBe("m: — → 2");
    expect(diffSnapshots(a({ m: "" }), a({}))).toEqual([]);
  });
});
