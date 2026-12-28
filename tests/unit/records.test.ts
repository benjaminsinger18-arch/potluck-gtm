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
  it("adds what each slow source found without undoing the others", () => {
    const base = acct("A", "a.com", { x: 1, y: 1 }), one = { ...base, fields: { x: 2, y: 1 } }, two = { ...base, fields: { x: 3, y: 1, z: 1 }, lists: { h: ["n"] } };
    expect(addNew(addNew(base, base, one), base, two)).toMatchObject({ fields: { x: 2, y: 1, z: 1 }, lists: { h: ["n"] } });
  });
});
