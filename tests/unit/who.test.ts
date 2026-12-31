import fs from "node:fs";
import { describe, expect, it } from "vitest";
import type { Account } from "@potluck/core";
import { getSource, mergeResult, reachFor } from "@potluck/sources";
import { findUnion } from "../../packages/sources/src/credit-unions";
import { isName } from "../../packages/sources/src/people";
import { emailWay, phoneWay } from "../../apps/web/src/lib/reach";
import { reachable, wants, wasChecked } from "../../apps/web/src/lib/contacts";
import { contactLine } from "../../apps/web/src/components/ContactCell";
import { OPEN, POST } from "../../api/open";
import { PATH } from "../../api/site";
import { OPENABLE, pageWorth } from "../../packages/sources/src/crawl";

const co = (name: string, fields: Account["fields"] = {}, domain = "acme.com"): Account => ({ id: name, name, domain, fields, lists: {} });
const run = (id: string, a: Account, answer: (url: string) => unknown, buyer?: string) => getSource(id)!.run(a, { buyer, fetch: (async (u: string) => new Response(JSON.stringify(answer(String(u))))) as typeof fetch });

describe("whose number and address it is", () => {
  it("believes the company first, and never mixes two sources' halves", () => {
    let a = mergeResult(co("Acme"), { fields: { phone: "(401) 555-0100", phone_for: "Head office" } }, "wikidata");
    a = mergeResult(a, { fields: { phone: "(401) 555-0102", phone_for: "Lee Park", contact: "Lee Park" } }, "website");
    a = mergeResult(a, { fields: { phone: "(401) 555-0109", phone_for: "Map listing" } }, "mapphone");
    a = mergeResult(a, { fields: { contact: "Old Boss", contact_title: "CEO", contact_backup: "Check." } }, "wikidata");
    expect(a.fields).toMatchObject({ phone: "(401) 555-0102", phone_for: "Lee Park", contact: "Lee Park" });
    expect(a.fields.contact_title).toBeUndefined(); expect(a.fields.contact_backup).toBeUndefined();
  });
  it("puts a person's own number before one you brought, and keeps yours as the main line", () => {
    const got = { fields: { phone: "(401) 555-0100", phone_for: "Lee Park" } }, b = mergeResult(co("Acme", { phone: "(401) 555-0111" }), got, "website");
    expect([b.fields.phone, b.fields.main_phone]).toEqual(["(401) 555-0100", "(401) 555-0111"]);
    expect(mergeResult(co("Acme", { phone: "(401) 555-0111", contact: "Jan Roe" }), got, "website").fields.phone).toBe("(401) 555-0111"); // the number you have for your own contact
  });
  it("leaves your own number alone and doesn't say it is somebody's", () => {
    const a = mergeResult(co("Acme", { phone: "(401) 555-0111" }), { fields: { phone: "(401) 555-0100", phone_for: "Main line" } }, "website");
    expect(a.fields.phone).toBe("(401) 555-0111"); expect(a.fields.phone_for).toBeUndefined();
    expect(phoneWay(a).whose).toBe("Company number");
  });
  it("always has words for whose it is", () => {
    expect(phoneWay(co("A", { phone: "(888) 555-0100" })).whose).toBe("Main line, toll-free");
    expect(phoneWay(co("A", { phone: "(401) 555-0100", contact: "Lee Park" })).whose).toBe("Listed for Lee Park");
    expect(emailWay(co("A", { email: "lpark@a.com", contact: "Lee Park" }), "").whose).toBe("Lee Park");
    expect(emailWay(co("A", { email: "info@a.com", contact: "Lee Park" }), "").whose).toBe("Shared inbox");
    expect(emailWay(co("A", { email: "zz9@a.com", contact: "Lee Park" }), "").whose).toBe("Company address");
  });
  it("says no contact was found only after every place was asked", () => {
    expect(contactLine(co("A"))).toBe(""); expect(wants(co("A"))).toBe(true);
    const done = co("A", { contact_checked: "2026-12-29 v2" });
    expect(contactLine(done)).toBe("No contact found"); expect(wants(co("A", { contact_checked: "2026-12-29" }))).toBe(true); // an older mark is asked again
     expect(wasChecked(done)).toBe(true); expect(wants(done)).toBe(false);
    expect(reachable(co("A", { contact_page: "https://a.com/contact" }))).toBe(true);
  });
});

describe("second choices on their own site", () => {
  const at = (html: string) => reachFor([{ path: "contact", html }], "acme.com", "Head of Operations");
  it("gives a colleague's or another department's address, and says so", () => {
    expect(at("<p>Ann Bell</p><p>Vice President, Sales</p><p>abell@acme.com</p>")).toMatchObject({ email: "abell@acme.com" });
    expect(at("<p>Newsroom</p><p>press@acme.com</p>")).toMatchObject({ email: "press@acme.com", email_for: "Press team" });
    expect(at("<p>Apply</p><p>careers@acme.com</p><p>privacy@acme.com</p>").email).toBeUndefined();
  });
  it("doesn't send you to a founder from another century", () => {
    expect(at("<p>In 1945 she mixed the first blend.</p><p>Ruth Bell</p><p>Founder</p>").contact).toBeUndefined();
    expect(at("<p>Ruth Bell</p><p>Founder</p>").contact?.name).toBe("Ruth Bell");
  });
  it("only follows links the server will open", () => {
    for (const p of ["about/our-story", "contact-us", "pages/our-team", "products/tea", "knowledge-center/", "company/leadership.html"]) expect(PATH.test(p), p).toBe(OPENABLE.test(p));
    expect(OPENABLE.test("about/our-story")).toBe(true); expect(OPENABLE.test("products/tea")).toBe(false);
  });
  it("doesn't read headlines and page furniture as people", () => {
    for (const n of ["King Named", "Announces Next", "Shape Up Playbook", "Finance Office", "Microsoft Azure Arc", "Kim Langley Admission", "Explore Columbus Grove"]) expect(isName(n), n).toBe(false);
    for (const n of ["Kim Langley", "Eduardo M. Peñalver", "Cindi Bigelow", "Tina Call"]) expect(isName(n), n).toBe(true);
  });
  it("keeps what it read when one page of the site breaks", async () => {
    const pages: Record<string, string> = { "": `<a href="/team">Our team</a><a href="/contact">Contact</a>`, contact: "<p>Main</p><p>(401) 555-0100</p>" };
    const f = (async (u: string) => { const p = new URL(u).pathname.slice(1); return p in pages ? new Response(pages[p]) : new Response("", { status: p === "team" ? 502 : 404 }); }) as typeof fetch;
    expect((await getSource("website")!.run(co("Acme"), { fetch: f })).fields).toMatchObject({ phone: "(401) 555-0100", phone_for: "Main line" });
  });
});

describe("official registers with a phone or a name", () => {
  const { rows } = JSON.parse(fs.readFileSync("apps/web/public/credit-unions.json", "utf8")) as { rows: Parameters<typeof findUnion>[1] };
  it("knows a credit union by any of its names, and not when it can't be sure", () => {
    expect(rows.length).toBeGreaterThan(4000);
    for (const n of ["Navy Federal Credit Union", "Navy FCU"]) expect(findUnion(co(n, { state: "VA" }), rows)?.[0], n).toBe(5536);
    expect(findUnion(co("PenFed", {}, "penfed.org"), rows)?.[0]).toBe(227);
    expect(findUnion(co("Community First Credit Union"), rows)).toBeUndefined();
  });
  it("names a hospital's official, but not one franchise owner for a whole chain", async () => {
    const org = (first: string, last: string, title: string, city = "Rochester") => ({ basic: { organization_name: "ACME CLINIC", authorized_official_first_name: first, authorized_official_last_name: last, authorized_official_title_or_position: title, authorized_official_telephone_number: "4015550101" }, addresses: [{ address_purpose: "LOCATION", city, state: "MN", telephone_number: "401-555-0100" }], taxonomies: [{ desc: "Clinic/Center", primary: true }] });
    expect((await run("npi", co("Acme Clinic", { state: "MN" }), () => ({ results: [org("DANA", "FIELDS", "CFO")] }))).fields).toMatchObject({ contact: "Dana Fields", contact_title: "CFO", phone: "(401) 555-0100", phone_for: "Main line", care_type: "Clinic/Center" });
    const chain = await run("npi", co("Acme Clinic", { state: "MN" }), () => ({ results: [org("A", "ONE", "OWNER"), org("B", "TWO", "OWNER", "Duluth"), org("C", "THREE", "OWNER", "Winona")] }));
    expect(chain.fields?.contact).toBeUndefined(); expect(chain.fields).toMatchObject({ care_sites: 3 });
    let asked = 0; expect(await run("npi", co("Acme Robotics"), () => { asked++; return {}; })).toEqual({}); expect(asked).toBe(0);
  });
  it("takes a vehicle maker's contact only when it is the same company", async () => {
    const m = (o = {}) => ({ Mfr_Name: "ACME TRAILERS, INC.", City: "Pella", ContactEmail: "jroe@acme.com", ContactPhone: "(401) 555-0100", PrincipalFirstName: "Jan", PrincipalLastName: "Roe", PrincipalPosition: "President", VehicleTypes: [{ Name: "Trailer" }], ...o });
    expect(await run("nhtsa", co("Acme Trailers"), () => ({ Results: [m()] }))).toMatchObject({ fields: { contact: "Jan Roe", email: "jroe@acme.com", email_for: "Vehicle safety contact" }, lists: { builds: ["Trailer"] } });
    expect(await run("nhtsa", co("Acme Trailers", { city: "Tulsa" }), () => ({ Results: [m({ ContactEmail: "x@other.com" })] }))).toEqual({});
  });
});

describe("companies that run trucks", () => {
  const year = new Date().getFullYear(), row = (o = {}) => ({ legal_name: "ACME BREWING CO INC", phy_city: "PELLA", phy_state: "IA", phone: "4015550100", email_address: "JROE@acme.com", company_officer_1: "KIM VALE", company_officer_2: "JAN ROE", power_units: "17", total_drivers: "15", carrier_operation: "A", mcs150_date: `${year - 1}0617`, ...o });
  const ask = (a: Account, ...rows: object[]) => run("trucks", a, () => rows), us = { city: "Pella", state: "IA" };
  it("gives the person whose address it is, and says what they do", async () => {
    const got = await ask(co("Acme Brewing", us), row());
    expect(got).toMatchObject({ fields: { contact: "Jan Roe", phone: "(401) 555-0100", phone_for: "Truck fleet office", email: "jroe@acme.com", email_for: "Jan Roe, truck fleet", power_units: 17, drivers: 15, interstate: true } });
    const a = mergeResult(co("Acme Brewing", us), got, "trucks");
    expect(emailWay(a, "").whose).toBe("Jan Roe");
    expect(emailWay({ ...a, fields: { ...a.fields, contact: "Lee Park" } }, "").whose).toBe("Jan Roe, truck fleet");
  });
  it("never takes an employee's own trucking business, a namesake elsewhere, or an old filing", async () => {
    const a = co("Acme Brewing", us);
    expect(await ask(a, row({ legal_name: "ROE HAULING LLC" }))).toEqual({ fields: { email_style: "flast@acme.com" } }); // only how they write addresses
    expect(await ask(a, row({ email_address: "x@gmail.com", phy_city: "TULSA", phy_state: "OK" }))).toEqual({});
    expect(await ask(a, row({ mcs150_date: "20110101" }))).toEqual({ fields: { email_style: "flast@acme.com" } });
  });
  it("leaves out an address that isn't the company's, but keeps the phone", async () => {
    const got = await ask(co("Acme Brewing", us), row({ email_address: "acmebeer@gmail.com" }));
    expect(got.fields).toMatchObject({ phone: "(401) 555-0100", contact: "Kim Vale" }); expect(got.fields!.email).toBeUndefined();
  });
  it("asks nothing about companies in other countries", async () => {
    expect(await run("trucks", co("Acme", { country: "Norway" }), () => { throw new Error("asked"); })).toEqual({});
  });
  it("adds people to try without losing the others or saying one twice", () => {
    let a = mergeResult(co("Acme"), { lists: { other_contacts: ["Lee Park, VP: lpark@acme.com"] } }, "website");
    a = mergeResult(a, { lists: { other_contacts: ["Jan Roe, Officer: jroe@acme.com", "Lee Park, Officer: lpark@acme.com"] } }, "trucks");
    expect(a.lists!.other_contacts).toEqual(["Lee Park, VP: lpark@acme.com", "Jan Roe, Officer: jroe@acme.com"]);
  });
  it("puts anybody who works there before the press office", () => {
    const a = mergeResult(co("Acme"), { fields: { email: "press@acme.com", email_for: "Press team" } }, "website");
    expect(mergeResult(a, { fields: { email: "jroe@acme.com", email_for: "Jan Roe, truck fleet" } }, "trucks").fields.email).toBe("jroe@acme.com");
  });
});

describe("who really works there", () => {
  it("skips a customer quoted on the page", () => {
    const say = "<p>“Acme changed how our whole team works, and we would never go back.”</p><p>Andy Reis</p><p>Chief Operating Officer</p>";
    expect(reachFor([{ path: "", html: say }], "acme.com", "Head of Operations").contact).toBeUndefined();
    expect(reachFor([{ path: "", html: say }, { path: "team", html: "<p>Andy Reis</p><p>Chief Operating Officer</p>" }], "acme.com", "Head of Operations").contact?.name).toBe("Andy Reis");
  });
  it("doesn't open pictures or long articles as if they were staff pages", () => {
    for (const p of ["hubfs/about-us.png", "community/vegetation-management/tree-requests", "named-leader-gartner-quadrant-metadata-management-2026", "customers/acme-story"]) expect(pageWorth(p, "", "Head of Operations"), p).toBe(0);
    for (const p of ["about/management", "our-company/leadership", "team", "news/jan-roe-promoted-to-chief-lending-officer"]) expect(pageWorth(p, "", "Head of Operations"), p).toBeGreaterThan(5);
  });
});

describe("the server that asks registers", () => {
  const ok = (u: string) => OPEN.some((re) => re.test(u));
  it("asks only the registers it knows", async () => {
    expect(ok("https://npiregistry.cms.hhs.gov/api/?version=2.1&organization_name=Mayo+Clinic*&limit=50")).toBe(true);
    expect(ok("https://data.sec.gov/submissions/CIK0000073309.json")).toBe(true);
    for (const u of ["https://evil.example/?https://data.sec.gov/submissions/CIK0000073309.json", "https://data.sec.gov.evil.example/submissions/CIK0000073309.json", "https://www.sec.gov/files/other.json", "http://169.254.169.254/latest", "https://npiregistry.cms.hhs.gov@evil.example/api/?a=1"]) expect(ok(u), u).toBe(false);
    const call = (origin: string) => POST(new Request("https://p.example/api/open", { method: "POST", headers: { origin, "x-forwarded-host": "p.example" }, body: JSON.stringify({ url: "https://evil.example/" }) }));
    expect((await call("https://p.example")).status).toBe(400); expect((await call("https://other.example")).status).toBe(403);
  });
});
