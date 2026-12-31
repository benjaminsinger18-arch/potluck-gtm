import { describe, expect, it } from "vitest";
import { reachFor, readContacts } from "../../packages/sources/src/contacts";
import { profileOf, sameCompany } from "../../packages/sources/src/bridge";
import { pageWorth } from "../../packages/sources/src/crawl";
import { cleanPhone } from "../../packages/sources/src/discover/util";
import { composeTo, telFor, voiceFor } from "../../apps/web/src/lib/motion-out";

const page = (path: string, ...l: string[]) => ({ path, html: l.map((x) => `<p>${x}</p>`).join("") });

describe("companies outside the US", () => {
  it("reads who runs it, the number and the address from the legal page", () => {
    const r = reachFor([page("impressum", "Muster GmbH", "Musterstr. 1", "70565 Stuttgart", "Telefon: 0711 / 123-0", "Telefax: 0711 / 123-99", "kontakt@muster.de", "Geschäftsführer: Dr.-Ing. Erika Muster, Max Beispiel", "Registergericht: Amtsgericht Stuttgart", "Hosting", "Tel. 030 9999999")], "muster.de", "Head of Operations");
    expect(r.contact).toMatchObject({ name: "Erika Muster", title: "Managing Director" }); expect(r.contact!.phone).toBeUndefined();
    expect([r.phone, r.phone_for, r.email]).toEqual(["+49 711 123 0", "Main line", "kontakt@muster.de"]);
  });
  it("takes names on the lines below, with what each one does", () => {
    const names = (...l: string[]) => readContacts(page("", ...l).html, "acme.com", undefined, false, true).people.map((p) => `${p.name}, ${p.title}`);
    expect(names("Represented by:", "Erik Jacobsen, CEO", "Phone: +47 46 40 40 00")).toEqual(["Erik Jacobsen, CEO"]);
    expect(names("Managing Directors:", "Greg Rinn", "Acme is a registered trademark")).toEqual(["Greg Rinn, Managing Director"]);
    expect(names("Business executive", "Tim Hoppe (CEO),", "Franky Das,")).toEqual(["Tim Hoppe, CEO", "Franky Das, Managing Director"]);
  });
  it("doesn't take one person's title for a heading over the next", () => {
    expect(readContacts(page("", "Rosa Lund", "CEO", "Koen Berg", "Chief Risk Officer").html, "acme.com", undefined, false, true).people.map((p) => p.title)).toEqual(["CEO", "Chief Risk Officer"]);
  });
  it("puts job titles in English", () => {
    expect(readContacts(page("", "Ola Berg", "Administrerende direktør", "Anne Petit", "Directrice générale").html, "acme.no").people.map((p) => p.title)).toEqual(["CEO", "CEO"]);
  });
  it("writes numbers one way, and never takes a tax number for one", () => {
    expect(cleanPhone("+49 (0) 71 57/97-0")).toBe("+49 71 57 97 0"); expect(cleanPhone("004998315050")).toBe("+49 98315050"); expect(cleanPhone("+1 401 555 0102")).toBe("(401) 555-0102");
    expect(readContacts(page("", "P.IVA 00465840031").html, "acme.it").lines).toEqual([]);
  });
  it("opens the legal page, and not a shop's contact grills", () => {
    expect(pageWorth("de/impressum", "Impressum", "")).toBeGreaterThan(8); expect(pageWorth("contactgrills/tefal", "", "")).toBe(0);
  });
});

describe("what a page tells search engines", () => {
  it("reads its people and lines, not the author of an article", () => {
    const ld = (x: unknown) => `<script type="application/ld+json">${JSON.stringify(x)}</script>`;
    const r = readContacts(ld({ "@type": "Organization", contactPoint: { "@type": "ContactPoint", contactType: "sales", telephone: "+1-401-555-0100" }, employee: [{ "@type": "Person", name: "Lee Park", jobTitle: "Chief Operating Officer", email: "lpark@acme.com" }] }) + ld({ "@type": "Article", author: { "@type": "Person", name: "Sam Guest", jobTitle: "CEO" } }), "acme.com");
    expect(r.people).toEqual([{ name: "Lee Park", title: "Chief Operating Officer", email: "lpark@acme.com" }]); expect(r.lines).toEqual([{ label: "sales", phone: "(401) 555-0100" }]);
  });
  it("skips a customer's boss, named with their own company", () => {
    expect(readContacts(page("", "Rafael Carton", "Chief Financial Officer - Wizville").html, "acme.com").people).toEqual([]);
  });
});

describe("the same company, the same person", () => {
  it("follows a company that moved, not one that was bought", () => {
    expect(sameCompany("www.beumergroup.com", { name: "Beumer Group", domain: "beumer.com" })).toBe(true); expect(sameCompany("www.hp.com", { name: "Polycom", domain: "polycom.com" })).toBe(false);
  });
  it("finds the person's own LinkedIn page, not a colleague's", () => {
    const h = `<a href="https://uk.linkedin.com/in/jane-park-9">x</a><a href="https://www.linkedin.com/in/lee-park-0a1">y</a>`;
    expect(profileOf(h, "Lee Park")).toBe("https://www.linkedin.com/in/lee-park-0a1"); expect(profileOf(h, "Omar Diaz")).toBeUndefined();
  });
});

describe("what a press opens", () => {
  it("fills in the whole email", () => {
    const u = new URL(composeTo("gmail", "lee@acme.com", { subject: "Hi & bye", body: "One\nTwo" }));
    expect([u.host, u.searchParams.get("to"), u.searchParams.get("su"), u.searchParams.get("body")]).toEqual(["mail.google.com", "lee@acme.com", "Hi & bye", "One\nTwo"]);
  });
  it("dials with the country, and the extension after a pause", () => {
    expect(telFor("(847) 468-1214 ext. 1320")).toBe("tel:+18474681214,1320"); expect(telFor("+49 711 1230")).toBe("tel:+497111230"); expect(voiceFor("(401) 555-0102")).toContain("a=nc,%2B14015550102");
  });
});
