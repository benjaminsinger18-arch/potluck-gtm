import { describe, expect, it } from "vitest";
import { jobFit, reachFor, getSource, readContacts } from "@potluck/sources";

const B = "Chief Lending Officer", D = "acme.bank";
const at = (html: string, path = "about/team", buyer = B) => reachFor([{ path, html }], D, buyer);

describe("who to reach, from their own pages", () => {
  it("reads the ways real pages write a name and a title", () => {
    const titles = (h: string) => readContacts(h, D).people.map((p) => `${p.name} | ${p.title}`);
    expect(titles("<p>Dana Fields</p><p>EVP</p><p>Chief Credit Officer</p>")).toEqual(["Dana Fields | EVP, Chief Credit Officer"]);
    expect(titles("<p>Karin Holt</p><p>VP/Commercial</p><p>Loan Officer</p>")).toEqual(["Karin Holt | VP/Commercial Loan Officer"]);
    expect(titles("<li>Joseph E. Ferry- SVP Lending</li>")).toEqual(["Joseph E. Ferry | SVP Lending"]);
    expect(titles("<p>Steven Calder Chief Lending Officer</p>")).toEqual(["Steven Calder | Chief Lending Officer"]);
    expect(titles("<p>Order Checks</p><p>Call (401) 555-0100</p><p>Routing Number</p>")).toEqual([]);
  });
  it("picks the head of your buyer's department over the president, with that person's own number and address", () => {
    const r = at(`<p>Pat Moss</p><p>President &amp; CEO</p><p>(401) 555-0101</p><p>Lee Park</p><p>Executive Vice President &amp; Chief Lending Officer</p><p>Fax: (401) 555-0109</p><p>Direct: (401) 555-0102</p><a href="mailto:Lee.Park@acme.bank">Email Lee</a>`);
    expect(r).toEqual({ contact: expect.objectContaining({ name: "Lee Park" }), phone: "(401) 555-0102", phone_for: "Lee Park", email: "lee.park@acme.bank", email_for: "Lee Park" });
  });
  it("has backups, and says they are backups", () => {
    const r = at(`<p>Pat Moss</p><p>Chief Financial Officer</p><p>Main</p><p>(401) 555-0100</p>`);
    expect(r.contact?.name).toBe("Pat Moss"); expect(r.stand_in).toMatch(/doesn't name a Chief Lending Officer/);
    const staff = `<p>Lee Park</p><p>Chief Lending Officer</p><p>Ann Bell</p><p>Teller Manager</p><p>abell@acme.bank</p><p>Sam Cole</p><p>Vice President</p><p>scole@acme.bank</p>`;
    expect(at(staff)).toMatchObject({ contact: { name: "Lee Park" }, likely: "lpark@acme.bank" });
    expect(at(staff).email_for).not.toBe("Lee Park");
    expect(at(staff.replace("scole@", "sam.cole@")).likely).toBeUndefined();
  });
  it("follows whoever you sell to", () => {
    const page = "<p>Lee Park</p><p>Chief Lending Officer</p><p>Ana Ruiz</p><p>Chief Information Officer</p>";
    expect(at(page, "team", "CIO").contact?.name).toBe("Ana Ruiz");
    expect(at(page).contact?.name).toBe("Lee Park");
  });
  it("never offers a lost-card, fax or phone banking line", () => {
    expect(at(`<p>Lost/Stolen Card</p><a href="tel:8885550100">888-555-0100</a><p>Fax</p><p>(401) 555-0109</p>`, "contact")).toEqual({});
    expect(at(`<p>Lost/Stolen Card</p><a href="tel:8885550100">888-555-0100</a><p>Call Us</p><a href="tel:4015550100">401-555-0100</a>`, "contact")).toMatchObject({ phone: "(401) 555-0100", phone_for: "Main line" });
  });
  it("uses the department's line before the main one, and says which it is", () => {
    expect(at(`<p>Main Office</p><p>(401) 555-0100</p><p>Commercial Lending</p><p>(401) 555-0150</p>`, "contact")).toMatchObject({ phone: "(401) 555-0150", phone_for: "Lending team" });
  });
  it("leaves out other companies' addresses and other desks", () => {
    expect(at(`<p>Our agency</p><a href="mailto:hi@agency.example">hi@agency.example</a><p>Careers</p><a href="mailto:hr@acme.bank">hr@acme.bank</a>`, "contact").email).toBeUndefined();
    expect(jobFit("Mortgage Loan Officer", B)).toBe(0);
    expect(jobFit("President and CEO, Other Company Inc.", B)).toBe(0);
    expect(jobFit("Chief Financial Officer", B)).toBe(0);
  });
  it("reads the department's page behind the menu, and keeps the contact you already have", async () => {
    const pages: Record<string, string> = {
      "": `<a href="/business/commercial-lending">Commercial Lending</a><a href="tel:4015550100">Call us</a>`,
      "business/commercial-lending": `<a href="/business/meet-our-lenders">Meet our lenders</a>`,
      "business/meet-our-lenders": `<p>Lee Park</p><p>Chief Lending Officer</p><p>(401) 555-0102</p>`,
    };
    const f = (async (u: string) => { const p = new URL(u).pathname.slice(1); return p in pages ? new Response(pages[p]) : new Response("", { status: 404 }); }) as typeof fetch;
    const run = (fields = {}) => getSource("website")!.run({ id: "a", name: "Acme", domain: D, fields } as never, { fetch: f, buyer: B });
    expect((await run()).fields).toMatchObject({ contact: "Lee Park", contact_title: B, phone: "(401) 555-0102", phone_for: "Lee Park", contact_source: "https://acme.bank/business/meet-our-lenders" });
    const mine = (await run({ contact: "Sam Yours" })).fields!;
    expect(mine.contact).toBeUndefined(); expect(mine.contact_title).toBeUndefined(); expect(mine.phone).toBeUndefined();
  });
});
