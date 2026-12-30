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
    expect(r).toEqual({ contact: expect.objectContaining({ name: "Lee Park" }), phone: "(401) 555-0102", phone_for: "Lee Park", email: "lee.park@acme.bank", email_for: "Lee Park", style: "first.last@acme.bank", others: ["Pat Moss, President & CEO: (401) 555-0101"] });
  });
  it("takes neither page furniture for people nor a neighbour's address", () => {
    const lenders = (h: string) => reachFor([{ path: "business/our-lenders", html: h }], D, B);
    expect(lenders("<h2>Meet our lenders</h2><p>Ida Grove</p><p>(401) 555-0111</p><p>kweber@acme.bank</p>").contact).toBeUndefined();
    expect(lenders("<p>Log In</p><p>(401) 555-0111</p>").contact).toBeUndefined();
    expect(lenders("<h2>Meet our lenders</h2><p>Rick Strand</p><p>(401) 555-0111</p><p>rick.strand@acme.bank</p>").contact).toMatchObject({ name: "Rick Strand", email: "rick.strand@acme.bank" });
    expect(lenders("<p>Ray Ford</p><p>SVP, Commercial Lending</p><p>jnova@acme.bank</p>")).not.toMatchObject({ email_for: "Ray Ford" });
  });
  it("ends a person's lines at 'Call us', and keeps a surname that is also a verb", () => {
    const r = readContacts("<p>Jan Brander</p><p>Director</p><p>Call Us</p><p>866-555-0119</p><p>Tina Call</p><p>President &amp; CEO Learn More about Tina</p>", D);
    expect(r.people).toEqual([{ name: "Jan Brander", title: "Director" }, { name: "Tina Call", title: "President & CEO" }]);
    expect(r.lines.map((l) => l.phone)).toEqual(["(866) 555-0119"]);
  });
  it("skips card and voice-banking lines, and reads a job from a sentence", () => {
    const r = readContacts("<p>Lost or Stolen Debit Card?</p><p>Visit your branch or call 1-800-555-0144 anytime</p><p>Voice Banking</p><p>1-866-555-0161</p><p>Sam Gallo was named Executive Vice President Chief Lending Officer of Acme Bank in 2019 after ten years.</p>", D);
    expect(r.lines).toEqual([]);
    expect(r.people[0]).toMatchObject({ name: "Sam Gallo", title: "Executive Vice President Chief Lending Officer" });
  });
  it("puts the head of commercial lending before the credit officer", () => {
    expect(jobFit("Executive Vice President, Director of Commercial Lending", B)).toBeGreaterThan(jobFit("Chief Credit Officer", B));
    expect(jobFit("Chief Lending Officer", B)).toBeGreaterThan(jobFit("Executive Vice President, Director of Commercial Lending", B));
  });
  it("doesn't take a customer in a success story for staff", () => {
    const names = (h: string) => readContacts(h, D).people.map((p) => p.name);
    expect(names("<p>Karen Reski</p><p>Founder of Mason Jars Company</p><p>Al Dorn</p><p>Owner, Dorn Bakery</p>")).toEqual([]);
    expect(names("<p>Pat Moss</p><p>President of Acme Bank</p><p>Lee Park</p><p>President of Commercial Banking</p><p>Jo Lind</p><p>Founder, President and CEO</p><p>Di Ross</p><p>Director of Commercial Lending,</p>")).toEqual(["Pat Moss", "Lee Park", "Jo Lind", "Di Ross"]);
  });
  it("has backups, and says they are backups", () => {
    const r = at(`<p>Pat Moss</p><p>Chief Financial Officer</p><p>Main</p><p>(401) 555-0100</p>`);
    expect(r.contact?.name).toBe("Pat Moss"); expect(r.stand_in).toMatch(/doesn't name a Chief Lending Officer/);
    const staff = `<p>Lee Park</p><p>Chief Lending Officer</p><p>Ann Bell</p><p>Teller Manager</p><p>abell@acme.bank</p><p>Sam Cole</p><p>Vice President</p><p>scole@acme.bank</p>`;
    expect(at(staff)).toMatchObject({ contact: { name: "Lee Park" }, likely: "lpark@acme.bank" });
    expect(at(staff).email_for).not.toBe("Lee Park");
    expect(at(staff.replace("scole@", "sam.cole@")).likely).toBeUndefined();
  });
  it("doesn't call the CEO a backup when you sell to founders", () => {
    const r = at("<p>Pat Moss</p><p>President and CEO</p>", "team", "Founder");
    expect(r.contact?.name).toBe("Pat Moss"); expect(r.stand_in).toBeUndefined();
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
  it("puts named people before the main line, and keeps the main line", () => {
    const page = `<p>Main Office</p><p>(401) 555-0100</p><p>Pat Moss</p><p>Chief Lending Officer</p><p>Lee Park</p><p>Vice President, Commercial Lending</p><p>(401) 555-0102</p><p>lee.park@acme.bank</p>`;
    expect(at(page, "contact")).toMatchObject({ contact: { name: "Pat Moss" }, phone: "(401) 555-0102", phone_for: "Lee Park, Vice President, Commercial Lending", main: "(401) 555-0100", likely: "pat.moss@acme.bank" });
  });
  it("reads a title above the name, and one that starts with a comma", () => {
    const cards = "<p>Loan Officer</p><p>Cody Hanne</p><p>NMLS MLO# 27460</p><p>(401) 555-0111</p><p>Nic Achee</p><p>, Senior Vice President/Commercial Lending Officer NMLS1180010</p><p>nic.achee@acme.bank</p>";
    expect(readContacts(cards, D).people).toEqual([{ name: "Cody Hanne", title: "Loan Officer", phone: "(401) 555-0111" }, { name: "Nic Achee", title: "Senior Vice President/Commercial Lending Officer", email: "nic.achee@acme.bank" }]);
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

describe("the public map, when a site gives no number", () => {
  const run = (rows: unknown[], fields = {}, domain = "acme.bank") => getSource("mapphone")!.run({ id: "a", name: "Acme Bank, National Association", domain, fields: { city: "Salina", state: "KS", ...fields } } as never, { fetch: (async () => new Response(JSON.stringify(rows))) as never });
  const spot = (name: string, phone: string, website?: string) => ({ name, display_name: `${name}, Main St, Salina, Kansas`, extratags: { phone, ...(website ? { website } : {}) } });
  it("takes only the same company, and never replaces a number", async () => {
    expect((await run([spot("Acme Bank", "+1-785-555-0100")])).fields).toEqual({ phone: "(785) 555-0100", phone_for: "Map listing" });
    expect((await run([spot("Acme Bank", "+1-785-555-0100", "https://other.example")])).fields).toBeUndefined();
    expect((await run([spot("Acme Bakery", "+1-785-555-0100")])).fields).toBeUndefined();
    expect((await run([spot("Acme Bank", "+1-785-555-0100")], { phone: "(785) 555-0111" })).fields).toBeUndefined();
  }, 15_000);
});
