import { describe, expect, it } from "vitest";
import type { Account } from "@potluck/core";
import { addNew, enrich, SOURCES, type Source } from "@potluck/sources";
import { isCommon } from "../../packages/sources/src/records";

const acct = (name: string, domain = "acme.com", fields: Account["fields"] = {}): Account => ({ id: name, name, domain, fields, lists: {} });
const json = (x: unknown) => new Response(JSON.stringify(x), { status: 200 });
const run = (id: string, a: Account, answer: (url: string, init?: RequestInit) => unknown) => SOURCES.find((s) => s.id === id)!.run(a, { fetch: (async (u: string, i?: RequestInit) => json(answer(String(u), i))) as typeof fetch });

describe("public records", () => {
  it("knows names too common to trust", () => { expect(isCommon("First State Bank")).toBe(true); expect(isCommon("Axos Bank")).toBe(false); });
  it("takes a legal entity only with the same name and state", async () => {
    const lei = (name: string, region: string) => ({ attributes: { lei: "1", entity: { legalName: { name }, status: "ACTIVE", headquartersAddress: { city: "San Diego", region, country: "US" } } } });
    const data = { data: [lei("Acme Bank", "US-CA"), lei("Acme Bank Holdings", "US-CA"), lei("ACME BANK", "US-NY")] };
    expect((await run("gleif", acct("Acme Bank", "acme.com", { state: "CA" }), () => data)).fields).toMatchObject({ legal_name: "Acme Bank", state: "CA" });
    expect(await run("gleif", acct("Acme Bank"), () => data)).toEqual({}); // two of them, no state to choose by
  });
  it("counts an app only when it names the company's website", async () => {
    const app = (sellerUrl: string) => ({ results: [{ trackName: "Acme", sellerUrl, averageUserRating: 4.66, userRatingCount: 90, currentVersionReleaseDate: "2026-11-02T00:00:00Z" }] });
    expect((await run("app-store", acct("Acme"), () => app("https://www.acme.com/app"))).fields).toEqual({ app_name: "Acme", app_rating: 4.7, app_ratings: 90, app_updated: "2026-11-02" });
    expect(await run("app-store", acct("Acme"), () => app("https://acme.io"))).toEqual({});
  });
  it("adds up contracts for the same name only", async () => {
    const r = await run("contracts", acct("Acme Robotics"), (u) => ({ results: u.includes("agency") ? [{ name: "NASA", amount: 5 }] : [{ name: "ACME ROBOTICS INC", amount: 100.4 }, { name: "ACME ROBOTICS EUROPE", amount: 900 }] }));
    expect(r).toEqual({ fields: { fed_contracts_usd: 100 }, lists: { agencies: ["NASA"] } });
  });
  it("asks the FDA only about health and food companies", async () => { let n = 0; expect(await run("fda", acct("Acme Robotics"), () => { n++; return {}; })).toEqual({}); expect(n).toBe(0); });
});

describe("a long lookup", () => {
  it("drops a source that keeps failing and keeps the others", async () => {
    let asked = 0;
    const src = (id: string, f: () => Promise<object>) => ({ id, label: id, run: f } as unknown as Source);
    const r = await enrich(Array.from({ length: 40 }, (_, i) => acct(`A${i}`)), [src("down", async () => { asked++; throw new Error("429"); }), src("up", async () => ({ fields: { ok: true } }))], { fetch }, undefined, 2);
    expect(asked).toBeLessThan(8); expect(r.errors).toHaveLength(asked); expect(r.accounts.every((a) => a.fields.ok)).toBe(true);
  });
  it("ranks a website and says which way it is going", async () => {
    const day = (n: number, rank: number) => ({ date: `2026-12-${String(n).padStart(2, "0")}`, rank });
    expect((await run("web-rank", acct("Acme"), () => ({ ranks: [day(27, 900), day(10, 1000), day(1, 1300)] }))).fields).toEqual({ web_rank: 900, web_trend: "Going up" });
    expect((await run("web-rank", acct("Acme"), () => ({ ranks: [day(27, 900), day(26, 1300)] }))).fields).toEqual({ web_rank: 900 }); // two days say nothing about a month
    expect(await run("web-rank", acct("Acme"), () => ({ ranks: [] }))).toEqual({});
  });
  it("asks a national register only about its own companies, and takes one sure match", async () => {
    let asked = 0;
    const fr = (n: string, o = {}) => ({ nom_raison_sociale: n, etat_administratif: "A", tranche_effectif_salarie: "42", date_creation: "2013-07-15", nombre_etablissements_ouverts: 3, finances: { 2023: { ca: 1 }, 2024: { ca: 311448000 } }, ...o });
    const data = { results: [fr("DOCTOPLUS"), fr("LH DOCTOPLUS")] };
    expect((await run("france", acct("Doctoplus", "doctoplus.fr"), () => data)).fields).toEqual({ staff_band: "1,000 to 1,999", sales_eur: 311448000, sales_year: 2024, founded: 2013, open_offices: 3 });
    expect(await run("france", acct("Doctoplus", "doctoplus.com"), () => { asked++; return data; })).toEqual({});
    expect(await run("france", acct("Doctoplus", "doctoplus.fr", { country: "Germany" }), () => { asked++; return data; })).toEqual({});
    expect(asked).toBe(0);
    expect(await run("france", acct("Doctoplus", "doctoplus.fr"), () => ({ results: [fr("Doctoplus"), fr("Doctoplus")] }))).toEqual({});
    const no = (navn: string, o = {}) => ({ navn, antallAnsatte: 40, stiftelsesdato: "1972-09-18", forretningsadresse: { poststed: "STAVANGER" }, ...o });
    const list = { _embedded: { enheter: [no("NORDFISK AS", { hjemmeside: "www.nordfisk.no", antallAnsatte: 210 }), no("NORDFISK AS")] } };
    expect((await run("norway", acct("Nordfisk", "nordfisk.no"), () => list)).fields).toEqual({ employees: 210, founded: 1972, city: "Stavanger" });
    expect(await run("norway", acct("Nordfisk", "other.no"), () => list)).toEqual({});
  });
  it("counts Wikipedia readers in whole months, for one sure article", async () => {
    const ym = (back: number) => { const n = new Date(); return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth() - back, 1)).toISOString().slice(0, 7).replace("-", "") + "0100"; };
    const wiki = (pages: string[], views: number[]) => (u: string) => (u.includes("sparql") ? { results: { bindings: pages.map((p) => ({ a: { value: `https://en.wikipedia.org/wiki/${p}` } })) } } : { items: views.map((v, i) => ({ timestamp: ym(views.length - 1 - i), views: v })) });
    // The last number is this month, which is not over yet.
    expect((await run("wikipedia", acct("Acme"), wiki(["Acme"], [1000, 1000, 1000, 1500, 40]))).fields).toEqual({ wiki_views: 1500, wiki_trend: "Going up" });
    expect(await run("wikipedia", acct("Acme"), wiki(["Acme"], [1000, 1500, 40]))).toEqual({});
    expect(await run("wikipedia", acct("Acme"), wiki(["Acme", "Acme_founder"], [1000, 1000, 1000, 1500, 40]))).toEqual({});
  });
  it("counts a code package only when the company publishes it", async () => {
    const p = (name: string, weekly: number, homepage?: string, email?: string) => ({ downloads: { weekly }, package: { name, links: { homepage }, maintainers: [{ email }] } });
    const objects = [p("acme-node", 50, "https://docs.acme.com/x"), p("@acme/ui", 900, undefined, "dev@acme.com"), p("acme-fan", 9999, "https://fan.io", "x@gmail.com"), p("left-pad", 9999, undefined, "dev@acme.com")];
    expect((await run("npm", acct("Acme"), () => ({ objects }))).fields).toEqual({ npm_packages: 2, npm_top: "@acme/ui", npm_weekly: 900 });
  });
  it("counts a product recall once, and only the company's own", async () => {
    const r = (Title: string, firm?: string) => ({ Title, RecallDate: "2026-05-02T00:00:00", Importers: firm ? [{ Name: firm }] : [] });
    const all = [r("Acme Recalls Toy Trucks Due to Choking Hazard"), r("Zed Recalls Lamps", "Acme Inc., of Akron, Ohio"), r("Acmeville Recalls Hats"), r("Zed Recalls Helmets for Acme")];
    const got = await run("cpsc", acct("Acme"), () => all);
    expect(got.fields).toEqual({ product_recalls_3y: 2, last_product_recall: "2026-05-02" }); expect(got.lists!.product_recalls).toHaveLength(2);
  });
  it("reads the Finnish register for Finnish companies", async () => {
    const co = (name: string, url?: string) => ({ names: [{ name }], website: url ? { url } : null, businessId: { registrationDate: "2010-05-14" }, mainBusinessLine: { descriptions: [{ languageCode: "3", description: "Computer Games" }] }, addresses: [{ type: 1, postOffices: [{ city: "HELSINGFORS", languageCode: "2" }, { city: "HELSINKI", languageCode: "1" }] }], companySituations: [] });
    const data = { companies: [co("Pelikone Oy", "www.pelikone.fi"), co("Pelikone Oy")] };
    expect((await run("finland", acct("Pelikone", "pelikone.fi"), () => data)).fields).toEqual({ industry: "computer games", founded: 2010, city: "Helsinki" });
    expect(await run("finland", acct("Pelikone", "other.fi"), () => data)).toEqual({});
    expect(await run("finland", acct("Pelikone", "pelikone.com"), () => data)).toEqual({});
  });
  it("adds what each slow source found without undoing the others", () => {
    const base = acct("A", "a.com", { x: 1, y: 1 }), one = { ...base, fields: { x: 2, y: 1 } }, two = { ...base, fields: { x: 3, y: 1, z: 1 }, lists: { h: ["n"] } };
    expect(addNew(addNew(base, base, one), base, two)).toMatchObject({ fields: { x: 2, y: 1, z: 1 }, lists: { h: ["n"] } });
  });
});

describe("plants, grants and boards that name the company", () => {
  it("counts a company's own plants, once a town, and adds up fines", async () => {
    const f = (FacName: string, FacCity: string | null, FacState: string | null, n = "1", fine = "$0") => ({ FacName, FacCity, FacState, FacInspectionCount: n, FacTotalPenalties: fine });
    const answer = (u: string) => (u.includes("get_qid") ? { Results: { Facilities: [f("SIERRA NEVADA BREWING CO", "CHICO", "CA", "2", "$1,500"), f("SIERRA NEVADA BREWING CO.", "MILLS RIVER", "NC"), f("SIERRA NEVADA BREWING CO.", "MILLS RIVER", "NC"), f("SIERRA NEVADA BREWING CO.", null, null), f("OLD SIERRA NEVADA BREWING SITE", "RENO", "NV", "9", "$9")] } } : { Results: { QueryID: "7", QueryRows: "5" } });
    expect(await run("epa", acct("Sierra Nevada Brewing"), answer)).toEqual({ fields: { plants: 2, plant_inspections_5y: 5, epa_fines_5y_usd: 1500 }, lists: { plant_towns: ["Chico, CA", "Mills River, NC"] } });
  });
  it("a one-word name has to be the whole name, and a software company is never asked about", async () => {
    let n = 0;
    const answer = (u: string) => { n++; return u.includes("get_qid") ? { Results: { Facilities: [{ FacName: "BOSCH DAIRY", FacCity: "ONTARIO", FacState: "CA" }] } } : { Results: { QueryID: "7", QueryRows: "1" } }; };
    expect(await run("epa", acct("Bosch", "bosch.com", { industry: "Manufacturing" }), answer)).toEqual({});
    n = 0; expect(await run("epa", acct("Acme Robotics", "acme.com", { industry: "Software" }), answer)).toEqual({}); expect(n).toBe(0);
  });
  it("adds up research grants of the same name and state, newest first", async () => {
    const w = (title: string, date: string, awardeeName: string, st = "MA") => ({ title, date, awardeeName, awardeeStateCode: st, fundsObligatedAmt: "250000" });
    const r = await run("nsf", acct("Ginkgo Bioworks", "g.com", { state: "MA" }), () => ({ response: { award: [w("Old", "02/01/2023", "GINKGO BIOWORKS, INC."), w("New", "11/09/2025", "Ginkgo BioWorks"), w("Other", "01/01/2026", "Ginkgo Bioworks Europe"), w("Far", "01/01/2026", "Ginkgo Bioworks", "TX")] } }));
    expect(r).toEqual({ fields: { research_grants_5y: 2, research_grants_usd: 500000, last_grant: "2025-11-09" }, lists: { grants: ["New (2025-11-09)", "Old (2023-02-01)"] } });
  });
  it("job boards that print a name must print the right one", async () => {
    const jobs = (company: string) => (u: string) => (u.includes("smartrecruiters") ? { totalFound: 1, content: [{ name: "Loan Officer", company: { name: company } }] } : u.includes("lever") ? [] : { jobs: [] });
    expect((await run("jobs", acct("Acme"), jobs("Acme Inc"))).fields).toEqual({ open_roles: 1, job_board: "smartrecruiters" });
    expect((await run("jobs", acct("Acme"), jobs("Acme Fishing Tackle")))).toEqual({});
    expect((await run("jobs", acct("Acme", "acme.com", { open_roles: 4 }), jobs("Acme Fishing Tackle"))).fields).toEqual({ open_roles: 0 }); // it had some, so none is news
  });
  it("reads the Czech register for Czech companies", async () => {
    const c = (obchodniJmeno: string, o = {}) => ({ obchodniJmeno, datumVzniku: "2003-08-26", sidlo: { nazevObce: "Praha" }, ...o }), data = { ekonomickeSubjekty: [c("Alzo.cz a.s."), c("Alzo.cz s.r.o.", { datumZaniku: "2010-01-01" }), c("Alzo.cz Plus a.s.")] };
    expect((await run("czechia", acct("Alzo.cz", "alzo.cz"), () => data)).fields).toEqual({ founded: 2003, city: "Praha" });
    expect(await run("czechia", acct("Alzo.cz", "alzo.com"), () => data)).toEqual({});
  });
});
