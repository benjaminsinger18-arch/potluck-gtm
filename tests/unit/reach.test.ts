import { describe, expect, it } from "vitest";
import { buyerOf, colleagueWay, emailWay, emailWays, likelyWay, linkedinWay, phoneWay, phoneWays } from "../../apps/web/src/lib/reach";
import type { Account } from "../../packages/core/src/index";

const co = (name: string, fields: Account["fields"] = {}, lists: Account["lists"] = {}): Account => ({ id: "x", name, fields, lists, updatedAt: "" });
const words = (h: string) => new URL(h).searchParams.get("q");

describe("where the LinkedIn, phone and email buttons lead", () => {
  it("opens a colleague's own LinkedIn, never the contact's profile", () => {
    const a = co("Acme, Inc.", { contact: "Jo Park", contact_linkedin: "https://www.linkedin.com/in/jopark" });
    expect(colleagueWay(a, "Jo Park").href).toBe("https://www.linkedin.com/in/jopark");
    expect(words(colleagueWay(a, "Ann Lee").href)).toBe('!ducky site:linkedin.com/in "Ann Lee" Acme');
    expect(words(colleagueWay(a, "William K. McGowan").href)).toBe('!ducky site:linkedin.com/in "William McGowan" Acme');
  });
  it("LinkedIn looks for people, with the name people use and the job you sell to", () => {
    const w = linkedinWay(co("Esquire Bank, National Association"), "Chief Lending Officer");
    expect(w.href).toMatch(/^https:\/\/duckduckgo\.com\/\?q=!ducky/);
    expect(words(w.href)).toBe('!ducky site:linkedin.com/in "Esquire Bank" Chief Lending Officer');
    expect(words(linkedinWay(co("The Juniata Valley Bank"), "CFO").href)).toBe('!ducky site:linkedin.com/in "Juniata Valley Bank" CFO');
  });
  it("goes to the person when we know them", () => {
    expect(words(linkedinWay(co("Acme, Inc.", { contact: "Jo Park" }), "CFO").href)).toBe('!ducky site:linkedin.com/in "Jo Park" Acme');
    expect(linkedinWay(co("Acme", { linkedin: "https://www.linkedin.com/in/jopark" }), "CFO").href).toBe("https://www.linkedin.com/in/jopark");
    // A company page is not a person.
    expect(linkedinWay(co("Acme", { linkedin: "https://www.linkedin.com/company/acme" }), "CFO").href).toContain("duckduckgo.com");
  });
  it("uses the reader's own buyer, then the usual one in their field", () => {
    expect(buyerOf({ icp: { buyer: "Head of Ops, COO" }, packId: "financial-services" } as never)).toBe("Head of Ops");
    expect(buyerOf({ icp: {}, packId: "financial-services" } as never).length).toBeGreaterThan(1);
  });
  it("says whose each way is, and puts the person before the switchboard", () => {
    const a = co("Acme", { contact: "Pat Moss", contact_title: "President", contact_backup: "Their site doesn't name a CFO.", phone: "(401) 555-0100", phone_for: "Main line", email: "info@acme.com", email_for: "Shared inbox", email_likely: "pmoss@acme.com" });
    expect(phoneWay(a).whose).toBe("Main line");
    expect(emailWays(a, "CFO").map((w) => [w.text, w.whose])).toEqual([["pmoss@acme.com", "Pat Moss, likely address"], ["info@acme.com", "Shared inbox"]]);
    expect(phoneWays(co("Acme", { contact: "Jo Park", phone: "(401) 555-0102", phone_for: "Jo Park", main_phone: "(401) 555-0100" })).map((w) => w.whose)).toEqual(["Jo Park", "Main line"]);
    expect(likelyWay(co("Acme", { contact: "Jo Park", email_style: "first.last@acme.com" }))!.text).toBe("jo.park@acme.com");
    expect(words(linkedinWay(a, "CFO").href)).toBe('!ducky site:linkedin.com/in "Pat Moss" Acme'); // a person, always
    const direct = co("Acme", { contact: "Jo Park", phone: "(401) 555-0102", phone_for: "Jo Park", email: "jo@acme.com", email_for: "Jo Park" });
    for (const w of [phoneWay(direct), emailWay(direct, "CFO")]) expect(w.whose).toBe("Jo Park");
  });
  it("never makes up a number or an address", () => {
    for (const w of [phoneWay(co("Acme")), phoneWay(co("Acme", { phone: "n/a" })), emailWay(co("Acme", {}, { role_emails: ["noc@acme.com"] }), "CFO"), emailWay(co("Acme", { email: "none" }), "CFO")]) {
      expect(w.known).toBe(false);
      expect(w.href).toMatch(/^https:\/\/www\.google\.com\/search\?q=Acme/);
    }
    expect(phoneWay(co("Acme", { phone: "(401) 555-0123 ext. 9" })).href).toBe("tel:4015550123");
    expect(emailWay(co("Acme", { email: "jo@acme.com" }), "CFO", { subject: "Hi & bye", body: "A\nB" }).href).toBe("mailto:jo@acme.com?subject=Hi%20%26%20bye&body=A%0AB");
    expect(emailWay(co("Acme", {}, { role_emails: ["info@acme.com"] }), "CFO").href).toBe("mailto:info@acme.com");
  });
});
