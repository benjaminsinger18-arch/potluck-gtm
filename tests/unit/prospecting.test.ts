import { describe, expect, it } from "vitest";
import { applyChecks, customerTypes, nameFrom, parked, pickResults, proof, readFound, readResults, readStories, readWords, sameCompany, type Account, type CompanySite } from "@potluck/core";
import { checkCompanies, findNews, hunt, mergeFound, peopleIn, placeOf, readCompany, sellerAccounts, siteFrom, spotsFor, type HuntInput } from "@potluck/sources";

const page = (over: Partial<CompanySite> = {}): CompanySite => ({ title: "Acme AV | Systems integrator", text: `Acme AV designs and installs control rooms in Reno, NV. ${"More about our work. ".repeat(15)}`, people: "Dana Reyes, Director of Engineering", ...over });
const acc = (name: string, domain?: string, fields: Account["fields"] = {}): Account => ({ id: domain ?? name, name, ...(domain ? { domain } : {}), fields, updatedAt: "" });

describe("who to look for", () => {
  it("types your rules reward come first, then what your companies mostly are", () => {
    const config = { name: "", tiers: { A: 1, B: 0 }, overrides: [], rules: [{ id: "a", label: "", field: "segment", op: "eq" as const, value: "AV firms", points: 20 }, { id: "b", label: "", field: "segment", op: "eq" as const, value: "Not these", points: -20 }] };
    expect(customerTypes([acc("1", undefined, { net_type: "NSP" }), acc("2", undefined, { net_type: "NSP" }), acc("3", undefined, { industry: "one-off" })], config)).toEqual(["AV firms", "Network carriers"]);
  });
  it("search words are matched by row, and a missing row stays empty", () => expect(readWords({ types: [{ n: 2, words: ["av integrator", "x"] }] }, 2)).toEqual([[], ["av integrator"]]));
  it("understands places", () => {
    expect(placeOf("")).toMatchObject({ us: true, name: "United States" });
    expect(placeOf("nevada")).toMatchObject({ us: true, state: "NV" });
    expect(placeOf("Germany")).toMatchObject({ us: false });
    expect(new Set(spotsFor("United States")).size).toBe(5);
    expect(spotsFor("Ohio")[0]).toBe("in Ohio");
  });
});

describe("search results", () => {
  const pages = "L1: \u30100\u2020Home | Acme AV\u2020www.acme-av.example\u3011 text\nL2: \u30101\u2020Best AV firms\u2020clutch.co\u3011\u30102\u2020City\u2020reno.gov\u3011\u30103\u2020About us\u2020www.acme-av.example\u3011\u30104\u2020Bolt Sound\u2020bolt.example\u3011";
  const results = readResults(pages);
  it("keeps one company website each, without directories, government or repeats", () => expect(results.map((r) => r.site)).toEqual(["acme-av.example", "bolt.example"]));
  it("takes the website from the result, never from the AI, and mends page titles", () => {
    const l = pickResults({ companies: [{ n: 1, name: "Home", website: "evil.example" }, { website: "bolt.example", name: "Bolt Sound" }, { n: 9, name: "Made Up", website: "madeup.example" }] }, results, "AV firms");
    expect(l.map((a) => [a.name, a.domain])).toEqual([["Acme AV", "acme-av.example"], ["Bolt Sound", "bolt.example"]]);
    expect(nameFrom("Official dealer", "two-words.example")).toBe("Two Words");
  });
  it("a headline counts only for a company it names", () => {
    const s = [{ title: "Acme Fiber breaks ground in Reno", url: "https://news.example/1", date: "2026-12-01" }];
    expect(readStories({ companies: [{ n: 1, name: "Acme Fiber", website: "acmefiber.example" }, { n: 1, name: "Zed", website: "zed.example" }] }, s, "ISP").map((a) => [a.name, a.fields.trigger, a.fields.source])).toEqual([["Acme Fiber", s[0]!.title, s[0]!.url]]);
  });
  it("a chat app's news and headcounts are left out", () => expect(readFound({ companies: [{ name: "Acme", website: "https://acme.example/x", type: "isp", state: "Nevada", employees: 40, trigger: "Raised $5M" }] }, ["ISP"])[0]!.fields).toEqual({ segment: "ISP", found_in: "Web search", state: "NV" }));
});

describe("checking a company on its own website", () => {
  it("knows another company's site and a parked one", () => {
    expect(sameCompany("Acme AV", "acme-av.example", page())).toBe(true);
    expect(sameCompany("Zephyr Networks", "acme-av.example", page())).toBe(false);
    expect(parked(page({ text: "Buy this domain" }))).toBe(true);
  });
  it("drops poor fits, and keeps a contact or city only when the site shows it", () => {
    const b = [acc("Acme AV", "acme-av.example"), acc("Acme AV", "acme-av.example"), acc("Acme AV", "acme-av.example")].map((account) => ({ account, site: page() }));
    const out = applyChecks(b, { companies: [{ n: 1, fits: true, need: "high", contact: "Dana Reyes", title: "Director of Engineering", city: "RENO", state: "NV" }, { n: 2, fits: true, need: "low" }, { n: 3, fits: true, need: "medium", contact: "Made Up", title: "CEO", city: "Chantilly", state: "VA" }] });
    expect(out).toHaveLength(2);
    expect(out[0]!.fields).toMatchObject({ contact: "Dana Reyes", contact_title: "Director of Engineering", city: "Reno", state: "NV", need: "high" });
    expect(out[1]!.fields).toEqual({ need: "medium" });
    expect(proof(out[0]!).fields.strength).toBe(2);
  });
  it("a state's name isn't a city, except New York", () => {
    const at = (city: string) => { const f = applyChecks([{ account: acc("Acme AV", "acme-av.example"), site: page({ text: `Acme AV New York Colorado ${"x ".repeat(120)}` }) }], { companies: [{ n: 1, city, state: "" }] })[0]!.fields; return [f.city, f.state]; };
    expect(at("Colorado")).toEqual([undefined, "CO"]);
    expect(at("New York")).toEqual(["New York", undefined]);
  });
  it("reads people from the team page, not from quotes on the homepage, and respects robots.txt", async () => {
    const files: Record<string, string> = { "robots.txt": "", "": `<title>Acme AV</title><p>"Great" Pat Client, CEO of Other Corp</p><a href="/team">Team</a>`, team: "<p>Dana Reyes, Director of Engineering</p>" };
    const fetch = (async (u: string) => { const p = new URL(u).pathname.slice(1); return new Response(files[p] ?? "", { status: p in files ? 200 : 404 }); }) as unknown as typeof globalThis.fetch;
    const s = await readCompany("acme-av.example", { fetch });
    expect(typeof s === "object" && s.people).toContain("Dana Reyes");
    expect(typeof s === "object" && s.people).not.toContain("Pat Client");
    files["robots.txt"] = "User-agent: *\nDisallow: /";
    expect(await readCompany("acme-av.example", { fetch })).toBe("closed");
    expect(peopleIn("our director of things")).toBe("");
  });
  it("the server's limit is an error, not a reason to drop companies", async () => {
    const fetch = (async () => { throw Object.assign(new Error("Too many lookups."), { name: "LimitError" }); }) as unknown as typeof globalThis.fetch;
    await expect(checkCompanies([acc("A", "a.example")], { seller: { product: "", value: "" }, sites: { fetch }, ai: null })).rejects.toThrow("Too many");
  });
  it("without a way to read sites nothing is dropped", async () => expect(await checkCompanies([acc("A", "a.example")], { seller: { product: "", value: "" }, sites: null, ai: null })).toMatchObject({ dropped: 0, kept: [{ name: "A" }] }));
});

describe("resellers", () => {
  it("finds a website in a contact's address only when it is the company's own", () => {
    expect(siteFrom("Acme Networks, Inc", "pat@acmenetworks.example")).toBe("acmenetworks.example");
    expect(siteFrom("Acme Networks, Inc", "pat@gmail.com")).toBeUndefined();
    expect(siteFrom("Acme Networks, Inc", "pat@consultant.example")).toBeUndefined();
  });
  it("adds up sales per seller, and the newest form wins", () => {
    const line = (n: string, v: string, org: string, q: string, maker = "Cisco") => ({ funding_request_number: n, form_version: v, organization_name: org, state: "NV", form_471_manufacturer_name: maker, model_of_equipment: "SFP", one_time_quantity: q });
    const l = sellerAccounts("Transceiver", [2025, 2026], [line("1", "Original", "School A", "90"), line("1", "Current", "School A", "10"), line("2", "Original", "School B", "5", "ProLabs"), line("3", "Original", "School C", "7")],
      [{ funding_request_number: "1", spin_name: "ACME NETWORKS INC" }, { funding_request_number: "2", spin_name: "Acme Networks, Inc" }, { funding_request_number: "3", spin_name: "Gone LLC", form_471_frn_status_name: "Cancelled" }],
      [{ service_provider_name: "ACME NETWORKS INC", general_contact_name: "PAT DOE", general_contact_email: "Pat@acmenetworks.example", physical_city: "RENO", physical_state: "NV" }]);
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ domain: "acmenetworks.example", fields: { school_buyers: 2, optics_sold: 15, third_party_buyers: 1, contact: "Pat Doe", state: "NV" } });
  });
  it("one row per company across sources", () => {
    const out = mergeFound([acc("Acme", "acme.example", { contact: "Pat" })], [acc("Acme Inc", "acme.example", { asn: 5 }), acc("Bolt", "bolt.example")]);
    expect(out.map((a) => a.name)).toEqual(["Acme", "Bolt"]);
    expect(out[0]!.fields).toMatchObject({ contact: "Pat", asn: 5 });
  });
});

describe("the whole search", () => {
  const input = (over: Partial<HuntInput> = {}): HuntInput => ({ seller: { product: "cable", value: "" }, types: [{ label: "AV firms", words: ["av integrator"] }], where: "", ai: null, open: { fetch: (async () => new Response("no", { status: 500 })) as typeof fetch }, sites: null, use: ["web", "news"], known: () => false, ...over });
  it("says what it needs without an AI", async () => expect((await hunt(input(), () => undefined)).steps.map((s) => [s.state, s.note])).toEqual([["off", "needs an AI"], ["off", "needs an AI"]]));
  it("skips yours, asks again after an empty answer, and one broken source doesn't stop the rest", async () => {
    let asks = 0;
    const pages = Array.from({ length: 12 }, (_, i) => `\u3010${i}\u2020Firm${i}\u2020firm${i}.example\u3011`).join("");
    const ai = { search: async () => ({ text: "", pages }), quick: async () => ({ text: asks++ ? '{"companies":[{"n":1,"name":"Firm0"},{"n":2,"name":"Firm1"}]}' : '{"companies":[]}' }) } as unknown as HuntInput["ai"];
    const out = await hunt(input({ ai, use: ["web", "sellers"], known: (a) => a.domain === "firm0.example" }), () => undefined);
    expect(out.web.map((a) => a.domain)).toEqual(["firm1.example"]);
    expect(out.steps.map((s) => s.state)).toEqual(["ok", "busy"]);
  }, 20_000);
  const page = (n: string) => `<html><head><title>${n}</title></head><body><h1>${n}</h1><p>${`${n} installs sound and video systems for schools and offices. `.repeat(8)}</p></body></html>`;
  const says = '{"companies":[{"name":"Madeup","website":"madeup-firm.com"},{"name":"Realfirm","website":"realfirm.com"}]}';
  const real = { fetch: (async (u: string) => (/\/\/(www\.)?realfirm\.com/.test(String(u)) ? new Response(page("Realfirm"), { headers: { "content-type": "text/html" } }) : Promise.reject(new TypeError("no such site")))) as typeof fetch };
  it("an AI that can't search names companies, and only real websites stay", async () => {
    const ai = { quick: async (p: { system?: string }) => ({ text: p.system?.includes("You know companies") ? says : "{}" }) } as unknown as HuntInput["ai"];
    const out = await hunt(input({ ai, use: ["web"], sites: real }), () => undefined);
    expect(out.web.map((a) => [a.domain, a.fields.found_in])).toEqual([["realfirm.com", "AI"]]);
    expect(out.steps[0]).toMatchObject({ label: "AI", state: "ok", count: 1 });
  }, 20_000);
  it("an AI with its own search runs it next to what it knows, and one failing doesn't stop the other", async () => {
    let known = 0, quiet = true;
    const quick = async (p: { system?: string }) => { const k = p.system?.includes("You know companies"); if (k) known++; return { text: k && !quiet ? says : "{}" }; };
    const good = await hunt(input({ ai: { quick, find: async () => ({ text: says }) } as unknown as HuntInput["ai"], use: ["web"], sites: real }), () => undefined);
    expect([good.steps[0]!.label, good.web[0]?.fields.found_in, known]).toEqual(["Web search", "Web search", 1]);
    quiet = false;
    const busy = await hunt(input({ ai: { quick, find: async () => { throw new Error("Gemini is down (503)"); } } as unknown as HuntInput["ai"], use: ["web"], sites: real }), () => undefined);
    expect([busy.steps[0]!.label, busy.web.length, known]).toEqual(["Web search", 1, 2]);
  }, 20_000);
  it("a used-up web search hands over to what the AI knows", async () => {
    const quick = async (p: { system?: string }) => ({ text: p.system?.includes("You know companies") ? says : "{}" });
    for (const search of [async () => { throw new Error("Free AI is used up"); }, async () => ({ text: "", pages: "" })]) {
      const out = await hunt(input({ ai: { quick, search } as unknown as HuntInput["ai"], use: ["web"], sites: real }), () => undefined);
      expect([out.steps[0]!.state, out.web.map((a) => a.domain)]).toEqual(["ok", ["realfirm.com"]]);
    }
  }, 20_000);
  it("the need check fits any product, and asks nothing when none is given", async () => {
    const asked: string[] = [], quick = async (p: { system?: string; messages: { content: string }[] }) => { if (p.system?.includes("You check")) asked.push(p.messages[0]!.content); return { text: p.system?.includes("You know companies") ? says : "{}" }; };
    for (const product of ["nurse scheduling software", ""]) await hunt(input({ seller: { product, value: "" }, ai: { quick } as unknown as HuntInput["ai"], use: ["web"], sites: real }), () => undefined);
    expect(asked[0]).not.toMatch(/equipment|rents gear/); expect(asked[1]).toContain('always "medium"');
  }, 20_000);
  it("a state is searched city by city", async () => {
    const asked: string[] = [];
    const ai = { quick: async () => ({ text: '{"types":[{"n":1,"words":["school district"]}],"cities":["Houston","Dallas","<script>"]}' }), search: async (p: { messages: { content: string }[] }) => { asked.push(p.messages[0]!.content); return { text: "", pages: "" }; } };
    await hunt(input({ ai: ai as unknown as HuntInput["ai"], use: ["web"], sites: null, spots: undefined, where: "Texas", types: [{ label: "School districts", words: [] }] }), () => undefined);
    expect(asked[0]).toContain("school district Houston Texas"); expect(asked[0]).toContain("Dallas Texas"); expect(asked[0]).not.toContain("script");
  });
  it("a clipped or shouted title comes back whole", () => {
    const account = { id: "a", name: "Oak District", domain: "oak.example", fields: {}, updatedAt: "" }, site = { title: "Oak District", text: "Oak District", people: "Jason Wheeler Superintendent of Safety. Ann Roe CHIEF EXECUTIVE OFFICER" };
    const got = (contact: string, title: string) => applyChecks([{ account, site }], { companies: [{ n: 1, name: "Oak District", fits: true, contact, title }] })[0]!.fields.contact_title;
    expect(got("Jason Wheeler", "perintendent of Safety")).toBe("Superintendent of Safety");
    expect(got("Ann Roe", "CHIEF EXECUTIVE OFFICER")).toBe("Chief Executive Officer");
  });
  it("a name in brackets beats one glued together from the address", () => {
    const site = "galvestonrestaurantgroup.com", r = [{ title: "Home", site }];
    expect(pickResults({ companies: [{ n: 1, name: "GRG (Galveston Restaurant Group)" }] }, r, "x")[0]!.name).toBe("Galveston Restaurant Group");
    expect(pickResults({ companies: [{ n: 1, name: "Galveston Restaurant Group (GRG)" }] }, r, "x")[0]!.name).toBe("Galveston Restaurant Group");
  });
  it("nothing can be checked without a website reader, so nothing is listed", async () => {
    const out = await hunt(input({ ai: { quick: async () => ({ text: says }) } as unknown as HuntInput["ai"], use: ["web"] }), () => undefined);
    expect([out.web.length, out.steps[0]!.note]).toEqual([0, "can't check websites"]);
  });
  it("stops when told to", async () => {
    const c = new AbortController(); c.abort();
    await expect(hunt(input({ open: { fetch, signal: c.signal } }), () => undefined)).rejects.toThrow("Stopped");
  });
  it("news keeps each story once, newest first", async () => {
    const articles = [["Acme Fiber opens a new hub in Reno", "20261101"], ["Acme Fiber opens a new hub in Reno | Daily", "20261102"], ["Bolt Fiber raises $5 million for network", "20261201"]].map(([title, d], i) => ({ title, url: `https://n.example/${i}`, seendate: `${d}T000000Z` }));
    const s = await findNews({ fetch: (async () => new Response(JSON.stringify({ articles }))) as typeof fetch }, ["fiber provider"], "Nevada");
    expect(s.map((x) => x.date)).toEqual(["2026-12-01", "2026-11-01"]);
  });
});
