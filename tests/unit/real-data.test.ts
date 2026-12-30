import { describe, expect, it } from "vitest";
import { accountsFromCsv, computeLift, detectDelimiter, draftFor, readTypes, features, getField, getPack, ruleMatches, scoreAll, type Account } from "@potluck/core";
import { detectTech, findNews, getSource, type SourceContext } from "@potluck/sources";

/** Problems that only showed up with real companies and real services (found 2026-12-25). */
const acct = (o: Partial<Account> = {}): Account => ({ id: "x", name: "Acme", domain: "acme.com", fields: {}, ...o });
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status });
const ctx = (answer: (url: string) => Response | Promise<Response>): SourceContext => ({ fetch: (async (u: RequestInfo | URL) => answer(String(u))) as typeof fetch });

describe("import", () => {
  const score = (csv: string) => scoreAll(accountsFromCsv(csv).accounts, getPack("generic-b2b").scoring)[0]!;
  it("a CRM export with capital headers ranks the same as a plain one", () => {
    const plain = score("company,domain,employees,industry,country\nAcme,acme.com,200,software,us");
    expect(plain.tier).toBe("A");
    for (const csv of ["Company,Website,Employees,Industry,Country\nAcme,acme.com,200,Software,US", "Company,Website,# Employees,Industry,Company Country\nAcme,acme.com,200,Software,United States"]) {
      const s = score(csv);
      expect([s.tier, s.score]).toEqual(["A", plain.score]);
    }
  });
  it("columns that mean the same keep the first value; other headers stay as typed", () => {
    const [a] = accountsFromCsv("Company,Employees,Company Size,Deal Owner\nAcme,200,,Sam").accounts;
    expect(a!.fields.employees).toBe(200);
    expect(a!.fields["Deal Owner"]).toBe("Sam");
    expect(accountsFromCsv("Company,Employees,Company Size\nAcme,,51-200").accounts[0]!.fields.employees).toBe("51-200");
  });
  it("two websites in one cell: the first one counts", () => {
    expect(accountsFromCsv('company,domain\nFidelity,bankfidelity.com; www.bankfidelity.bank\nB,"b.com, c.com"').accounts.map((a) => a.domain)).toEqual(["bankfidelity.com", "b.com"]);
  });
  it("a comma inside quotes doesn't decide the delimiter", () => {
    expect(detectDelimiter('company;"notes, with, commas"\nAcme;42')).toBe(";");
    expect(detectDelimiter("company,domain\na,b")).toBe(",");
  });
});

describe("rules", () => {
  it("finds a field whatever its capitals, exact name first", () => {
    expect(getField(acct({ fields: { "Total Assets USD": 5 } }), "total_assets_usd")).toBe(5);
    expect(getField(acct({ fields: { Employees: 9, employees: 7 } }), "employees")).toBe(7);
    expect(getField(acct({ fields: { employees: "", Employees: 9 } }), "employees")).toBe(9);
    expect(getField(acct(), "employees")).toBeUndefined();
  });
  it("reads headcount ranges", () => {
    const hit = (v: string, value: [number, number]) => ruleMatches(acct({ fields: { employees: v } }), { field: "employees", op: "between", value });
    expect(hit("51-200", [50, 1000])).toBe(true);
    expect(hit("1,001-5,000", [50, 1000])).toBe(false);
    expect(hit("1,001-5,000", [2000, 4000])).toBe(true);
    expect(hit("10,001+", [10001, 10001])).toBe(true);
    for (const v of ["50, 1000", "2026-10-01", "abc", "200-51"]) expect(hit(v, [0, 1e9])).toBe(false);
  });
  it("a repeated list item counts once", () => {
    expect(features(acct({ lists: { tech: ["React", "react"] } }), [{ field: "tech", list: true }])).toEqual(["tech=react"]);
  });
});

describe("search words", () => {
  it("are never cut in the middle of a word", () => {
    expect(readTypes([{ label: "x", words: ["community development financial institution", "credit union"] }])[0]!.words).toEqual(["community development financial", "credit union"]);
  });
});

describe("similar and drafts", () => {
  it("one customer in a state isn't a pattern, two are", () => {
    const at = (state: string, i: number) => acct({ id: `${state}${i}`, fields: { state } }), rest = Array.from({ length: 20 }, (_, i) => at(i < 3 ? "FL" : "TX", i));
    const top = (...c: string[]) => computeLift(c.map(at), rest, [{ field: "state" }]).filter((l) => l.lift > 0).map((l) => l.feature);
    expect(top("FL", "IN", "TX")).toEqual([]);
    expect(top("FL", "FL", "TX")).toEqual(["state=fl"]);
  });
  it("a first email never says the company already uses the product", () => {
    const s = scoreAll([acct()], getPack("financial-services").scoring)[0]!;
    const d = draftFor(s, getPack("financial-services").templates, { company: "P", product: "Parlay", valueProp: "screens loans", senderName: "S", postalAddress: "", optOutLine: "", euWarning: false }, 1, {});
    expect(d.body).toMatch(/How does Acme handle that today\?|I ask because Parlay screens loans\./);
    expect(d.body).not.toMatch(/teams like|outcome/i);
  });
});

describe("connectors", () => {
  it("Search Console isn't Google Workspace, and HubSpot isn't Outreach", () => {
    expect(detectTech(["google-site-verification=abc", "MS=ms1"], [])).toEqual(["Microsoft 365"]);
    expect(detectTech(["v=spf1 include:_spf.google.com ~all"], [])).toEqual(["Google Workspace"]);
    expect(detectTech(["v=spf1 include:123.spf04.hubspotemail.net ~all"], [])).toEqual(["HubSpot"]);
    expect(detectTech(["dropbox-domain-verification=x1"], [])).toEqual(["Dropbox"]);
    expect(detectTech(["google-site-verification=aWixGongOkta9", "notional-finance=1"], [])).toEqual([]);
    expect(detectTech(["docusign=05958488-4752"], [])).toEqual(["DocuSign"]);
  });
  it("jobs: the fullest board wins, leftovers go, no board is not zero roles", async () => {
    const run = (f: (u: string) => Response) => getSource("jobs")!.run(acct(), ctx(f));
    const r = await run((u) => (u.includes("greenhouse") ? json({ jobs: [{ title: "Copy of Chief Legal Officer" }] }) : u.includes("ashby") ? json({ jobs: [{ title: "Engineer" }, { title: "Designer" }] }) : json(null, 404)));
    expect(r.fields).toMatchObject({ open_roles: 2, job_board: "ashby" });
    expect(await run(() => json(null, 404))).toEqual({});
    expect((await run((u) => (u.includes("greenhouse") ? json({ jobs: [] }) : json(null, 404))))).toEqual({}); // an empty board may be one they left behind
    await expect(run(() => json({}, 500))).rejects.toThrow(/did not answer/);
  });
  it("GitHub: only an organization with the company's own website", async () => {
    const run = (blog?: string) => getSource("github")!.run(acct({ domain: "app.com", name: "App" }), ctx((u) => (u.includes("/repos") ? json([]) : json({ login: "app", public_repos: 3, blog }))));
    expect((await run("https://www.app.com/about")).fields).toMatchObject({ github_org: "app" });
    for (const b of [undefined, "", "https://myapp.com"]) expect(await run(b)).toEqual({});
  });
  it("Hacker News: only links to the company's website", async () => {
    let asked = "";
    const hit = (title: string, url: string | null) => ({ title, url, created_at: "2026-12-01T00:00:00Z", points: 1 });
    const r = await getSource("hn")!.run(acct(), ctx((u) => { asked = u; return json({ hits: [hit("Ours", "https://blog.acme.com/x"), hit("Other", "https://news.com/acme.com"), hit("Ask", null)] }); }));
    expect(asked).toContain("restrictSearchableAttributes=url");
    expect(r.fields).toEqual({ hn_mentions: 1 });
  });
  it("Wikidata: a bare Q-number is not a name", async () => {
    const r = await getSource("wikidata")!.run(acct(), ctx(() => json({ results: { bindings: [{ item: { value: "x" }, parentLabel: { value: "Q140991293" }, industryLabel: { value: "Fintech" } }] } })));
    expect(r.fields).toEqual({ industry: "fintech" });
    expect(r.notes).toEqual([]);
  });
  it("SEC: the same start isn't the same company", async () => {
    const run = (name: string) => getSource("edgar")!.run(acct({ name }), ctx((u) => (u.includes("tickers") ? json({ 0: { cik_str: 1, ticker: "FBT", title: "FIRST BANKERS TRUST" }, 1: { cik_str: 2, ticker: "AAPL", title: "Apple Inc." }, 2: { cik_str: 3, ticker: "BAC", title: "BANK OF AMERICA CORP /DE/" } }) : json({}))));
    expect(await run("First Bank")).toEqual({});
    expect((await run("Apple")).fields).toMatchObject({ ticker: "AAPL" });
    expect((await run("Bank of America, National Association")).fields).toMatchObject({ ticker: "BAC" });
  });
  it("website: a Careers link alone isn't hiring", async () => {
    const run = (html: string) => getSource("website")!.run(acct(), ctx((u) => (u.endsWith("robots.txt") ? new Response("", { status: 404 }) : new Response(html))));
    expect((await run('<a href="/careers">Careers</a> Welcome')).fields!.site_hiring).toBeUndefined();
    expect((await run("We're hiring")).fields!.site_hiring).toBe(true);
  });
  it("crt.sh: one request at a time, and it stops asking once it is busy", async () => {
    let now = 0, most = 0, calls = 0;
    const c = ctx(async () => { calls++; most = Math.max(most, ++now); await new Promise((r) => setTimeout(r, 5)); now--; return json([]); });
    await Promise.all([1, 2, 3].map((i) => getSource("crtsh")!.run(acct({ domain: `a${i}.com` }), c)));
    expect([calls, most]).toEqual([3, 1]);
  }, 20_000);
  it("news: an answer that isn't JSON is never kept as 'no news'", async () => {
    const kept: string[] = [];
    const c: SourceContext = { ...ctx(() => new Response("Please limit requests to one every 5 seconds")), cache: { get: async () => undefined, set: async (k) => { kept.push(k); } } };
    await expect(findNews(c, ["community bank"], "")).rejects.toThrow(/busy/);
    expect(kept).toEqual([]);
  }, 60_000);
});

describe("company names with dotted or bank endings", () => {
  it("match the plain spelling", async () => {
    const { norm } = await import("@potluck/core");
    for (const n of ["Acme L.L.C.", "Acme LLC", "Acme S.A.", "Acme B.V.", "Acme, N.A.", "Acme, National Association", "Acme Inc."]) expect(norm(n)).toBe("acme");
    expect(norm("U.S. Bank")).toBe(norm("US Bank"));
    expect(norm("Banana Republic")).toBe("banana republic");
  });
});
