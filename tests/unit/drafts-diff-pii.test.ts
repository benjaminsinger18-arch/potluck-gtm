import * as pii from "@potluck/core";
import { describe, expect, it } from "vitest";
import { diffSnapshots, draftFor, getPack, localDate, quotedPrintable, render, scoreAll, sequenceFor, shield, toEml, unshield, type Account } from "@potluck/core";

const acct = (id: string, name: string, fields: Account["fields"] = {}, lists: Account["lists"] = {}): Account => ({ id, name, domain: id, fields, lists });
const cfg = getPack("generic-b2b").scoring;
const profile = { company: "Testco", product: "Fakeflow", valueProp: "cuts close time", senderName: "Pat Tester", postalAddress: "1 Fake St", optOutLine: "", euWarning: false };
const tpl = (subject: string, body: string) => [{ id: "t", label: "T", subject, body }];
const draft = (subject: string, body: string, p = profile, a = acct("n.example", "Nimbus Test Co")) => draftFor(scoreAll([a], cfg)[0]!, tpl(subject, body), p);
const MARK = /\[(?:verify|hypothesis)[^\]]*\]/;

describe("privacy shield: names in any script", () => {
  const names = ["株式会社テスト", "Harbor, Inc.", "🍀 Lucky Co", "شركة الاختبار", "Nimbus Test Co", "Ångström Lab", "Zeta-Labs (EU)"];
  for (const n of names) {
    it(`masks ${n}`, () => {
      const src = `Write to ${n} today.\n${n}: a fake company. About ${n}'s team, at ${n}.`;
      const s = shield(src, { companies: [n] });
      expect(s.text).not.toContain(n);
      expect(s.counts.COMPANY).toBe(1);
      expect(unshield(s.text, s.map)).toBe(src);
    });
  }
  it("masks the sender's name, also next to CJK text and in other case", () => {
    const s = shield("担当はPat Testerです。pat tester signs off.", { names: ["Pat Tester"] });
    expect(s.text).not.toMatch(/pat tester/i);
  });
  it("keeps word boundaries for Latin names", () => {
    expect(shield("Acmes and Acme.", { companies: ["Acme"] }).text).toBe("Acmes and ⟦COMPANY_1⟧.");
  });
  it("never rewrites a token already in the text", () => {
    const s = shield("Person One at Company", { names: ["Person One"], companies: ["Company", "Person"] });
    expect(unshield(s.text, s.map)).toBe("Person One at Company");
    expect(s.text).toMatch(/^⟦PERSON_1⟧ at ⟦COMPANY_1⟧$/);
  });
  it("ignores blank names", () => {
    expect(shield("Hi", { names: ["", "   "], companies: [" "] }).text).toBe("Hi");
  });
});

describe("drafts: nothing broken passes as ready", () => {
  it("flags malformed merge fields", () => {
    const d = draft("Idea for {{name!}}", "Hi {{}}, about {{name!}} and {{ unclosed.");
    expect(`${d.subject}\n${d.body}`).not.toMatch(/\{\{(?![^\]]*\])/);
    expect(d.subject).toMatch(MARK);
    expect((d.body.match(new RegExp(MARK.source, "g")) ?? []).length).toBe(3);
    expect(d.flags.filter((f) => f.startsWith("verify:")).length).toBeGreaterThan(0);
  });
  it("does not flag braces that come from company data", () => {
    const d = draft("Hi {{name}}", "About {{name}}.", profile, acct("x.example", "{{first_name}} Corp"));
    expect(d.subject).toBe("Hi {{first_name}} Corp");
    expect(d.flags.some((f) => f.startsWith("verify:"))).toBe(false);
  });
  it("flags an empty subject and an empty body", () => {
    const d = draft("", "  ");
    expect(d.subject).toBe("");
    expect(d.flags).toContain("missing-subject");
    expect(d.body).toMatch(/^\[verify: body\]/);
  });
  it("treats spaces-only profile values as missing", () => {
    const d = draft("Hi", "{{product}} {{valueProp}}.", { ...profile, product: "   ", valueProp: " ", postalAddress: "  " });
    expect(d.body).toContain("[verify: product]");
    expect(d.body).toContain("[verify: valueProp]");
    expect(d.body).toContain("[verify: postal address]");
    expect(d.flags).toContain("missing-postal-address");
  });
  it("uses setup's problem, buyer and triggers as {{pain}}, {{buyer}}, {{triggers}}", () => {
    const s = scoreAll([acct("a.example", "Alpha", { employees: 200 }, { jobs: ["SRE"] })], cfg)[0]!;
    const ctx = { pain: " slow fake month-end reports ", buyer: "Fake CFO", triggers: "", summary: "x" };
    const d = draftFor(s, getPack("generic-b2b").templates, profile, 1, ctx);
    expect(d.body).toContain("slow fake month-end reports");
    expect(d.body).not.toContain("[hypothesis: the pain this role exists to fix]");
    expect(render("{{buyer}} / {{triggers | soon}}", s.account, {}, ctx).text).toBe("Fake CFO / soon");
    expect(sequenceFor(s, getPack("generic-b2b").sequence, profile, ctx).some((x) => x.body.includes("slow fake month-end reports"))).toBe(true);
  });
  it("an account's own field wins over setup context", () => {
    expect(render("{{pain}}", acct("a", "A", { pain: "their own" }), {}, { pain: "ours" }).text).toBe("their own");
  });
});

describe(".eml export", () => {
  const base = { accountId: "a", accountName: "A", templateId: "t", step: 1, flags: [] as string[] };
  const decodeQp = (s: string) => Buffer.from(s.replace(/=\r\n/g, "").replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))), "latin1").toString("utf8");
  it("uses CRLF everywhere and keeps every line short", () => {
    const body = `Hi ${"Verylongname".repeat(250)},\nline two 日本語 ✓\n\nend `;
    const eml = toEml({ ...base, subject: "Idea for " + "Verylongname".repeat(250), body });
    expect(eml.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);
    for (const l of eml.split("\r\n")) expect(l.length).toBeLessThanOrEqual(78);
    expect(eml).toContain("Content-Transfer-Encoding: quoted-printable");
    const [, ...rest] = eml.split("\r\n\r\n");
    expect(decodeQp(rest.join("\r\n\r\n"))).toBe(body.replace(/\n/g, "\r\n"));
  });
  it("quoted-printable round-trips =, tabs and trailing spaces", () => {
    const src = "a=b\tc \nx ";
    expect(decodeQp(quotedPrintable(src))).toBe("a=b\tc \r\nx ");
  });
  it("header newlines cannot inject a header", () => {
    const eml = toEml({ ...base, subject: "Hi\r\nBcc: x@evil.example", body: "b" }, "to@x.example\r\nBcc: y@evil.example");
    const head = eml.split("\r\n\r\n")[0]!;
    expect(head).not.toMatch(/^Bcc/im);
  });
});

describe("changes", () => {
  const one = (v: unknown) => [{ id: "f.example", name: "Fake", domain: "f.example", fields: { x: v as never } }];
  it("true ↔ false is 'changed', never increased/decreased", () => {
    expect(diffSnapshots(one(true), one(false), "2026-12-15").map((e) => e.kind)).toEqual(["changed"]);
    expect(diffSnapshots(one(false), one(true), "2026-12-15").map((e) => e.kind)).toEqual(["changed"]);
    expect(diffSnapshots(one(0), one(true), "2026-12-15").map((e) => e.kind)).toEqual(["changed"]);
  });
  it("'05' vs '5' is a change, not hidden", () => {
    const ev = diffSnapshots(one("05"), one("5"), "2026-12-15");
    expect(ev.map((e) => `${e.kind}:${e.detail}`)).toEqual(["changed:x: 05 → 5"]);
  });
  it("real numbers still go up and down", () => {
    expect(diffSnapshots(one(250), one(900), "d")[0]!.kind).toBe("increased");
    expect(diffSnapshots(one("900"), one("250"), "d")[0]!.kind).toBe("decreased");
    expect(diffSnapshots(one(5), one("5"), "d")).toEqual([]);
  });
  it("removed accounts get a short label", () => {
    const ev = diffSnapshots([acct("g.example", "Gone")], [], "d");
    expect(ev[0]!.detail).toBe("Removed");
  });
  it("localDate uses the local calendar day", () => {
    const d = new Date(2026, 11, 15, 0, 30);
    expect(localDate(d)).toBe("2026-12-15");
  });
});

describe("found by running odd inputs", () => {
  it("hides phone numbers and emails from other countries", () => {
    for (const x of ["+33 6 12 34 56 78", "+47 22 12 34 56", "+49 (0)30 1234567", "+44 20 7946 0958", "0033 6 12 34 56 78", "contact@société.fr"]) {
      const r = pii.shield(`Reach me at ${x}, thanks`);
      expect(r.text).toMatch(/^Reach me at ⟦(PHONE|EMAIL)_1⟧, thanks$/);
      expect(Object.values(r.map)).toEqual([x]);
    }
    for (const x of ["In 2024 we sold 12 34 units", "Sales of €311,448,000", "Grew +40% in 2025"]) expect(pii.shield(x).text).toBe(x);
  });
  it("says a company's name without its foreign ending or extra spaces", () => {
    expect(["Equinor ASA", "Société Générale S.A.", "DOCTOLIB SAS", "Siemens AG", "  Acme   Bank, National Association ", "Texas AS One", "SAS"].map(pii.sayName))
      .toEqual(["Equinor", "Société Générale", "DOCTOLIB", "Siemens", "Acme Bank", "Texas AS One", "SAS"]);
  });
  it("doesn't call a new way of writing the same thing a change", () => {
    const d = (a: unknown, b: unknown) => pii.diffSnapshots([{ id: "1", name: "A", fields: { x: a } }] as never, [{ id: "1", name: "A", fields: { x: b } }] as never, "2026-01-01").map((e) => e.kind);
    expect([d("1,000", "1000"), d("yes", "Yes "), d("1,000", "1,200"), d("Ohio", "Iowa"), d("05", "5")]).toEqual([[], [], ["increased"], ["changed"], ["changed"]]);
  });
  it("leaves out daily drift, and knows a lower website rank is better", () => {
    const d = (f: string, a: unknown, b: unknown) => pii.diffSnapshots([{ id: "1", name: "A", fields: { [f]: a } }] as never, [{ id: "1", name: "A", fields: { [f]: b } }] as never, "2026-01-01").map((e) => e.kind);
    expect([d("wiki_views", 1000, 1100), d("wiki_views", 1000, 1500), d("web_rank", 900, 950), d("web_rank", 900, 400), d("web_rank", 400, 900), d("employees", 100, 101), d("filing_year", 2024, 2025)]).toEqual([[], ["increased"], [], ["increased"], ["decreased"], ["increased"], []]);
  });
  it("reads quoted words to avoid", () => expect(pii.avoidList({ avoid: "leverage; 'pain point', \"circle back\"" } as never)).toEqual(["leverage", "pain point", "circle back"]));
});

it("a line break in a subject or address can't add a header to an email file", () => {
  const eml = pii.toEml({ subject: "Hello\r\nBcc: victim@evil.example", body: "Hi" } as never, "a@b.example\nCc: victim@evil.example"), head = eml.split("\r\n\r\n")[0]!;
  expect(head).not.toMatch(/^\s*(?:Bcc|Cc):/im);
  expect(head.split(/\r\n(?![ \t])/).map((l) => l.split(":")[0])).toEqual(["X-Unsent", "To", "Subject", "MIME-Version", "Content-Type", "Content-Transfer-Encoding"]);
});
