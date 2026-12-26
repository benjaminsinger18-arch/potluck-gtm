import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { honest, NO_BRAND, planFromText, planParts, readPlan, readRules, rulesFromSize, voiceText, wordsToAvoid, writingHabits } from "@potluck/core";
import { buildPlanPrompt, planPrompt, withVoice } from "@potluck/ai";
import { applyPlan, rulesOf } from "../../apps/web/src/lib/plan";
import { strongest } from "../../apps/web/src/lib/brand";
import { freshWorkspace } from "../../apps/web/src/lib/workspace";

const text = readFileSync("tests/fixtures/playbook.md", "utf8");

describe("playbook without AI", () => {
  const p = planFromText(text)!;
  it("finds every part by its headings", () => {
    expect(planParts(p)).toEqual(["product", "buyer", "who", "rank", "email", "linkedin", "call", "follow", "avoid", "todo"]);
    expect(p.profile).toEqual({ company: "Harborlight", product: "Harborlight Intake", valueProp: "reads small business loan papers and flags what is missing" });
    expect(p.icp.buyer).toBe("Chief Lending Officer, Head of SBA Lending");
    expect(p.who).toEqual(["community banks", "credit unions"]);
    expect(p.avoid).toEqual([{ name: "examplebank.com", domain: "examplebank.com" }, { name: "Sample Trust Company" }]);
    expect(p.todo).toHaveLength(2); expect(p.followUps).toHaveLength(2); expect(p.objections).toHaveLength(2);
  });
  it("keeps the message copy and turns its blanks into Potluck's", () => {
    expect(p.messages.email!.subject).toBe("Loan papers at {{name}}");
    expect(p.messages.email!.body).toContain("Lenders use it to answer borrowers the same day.");
    expect(p.messages.email!.body).toMatch(/^Hi \{\{first_name \| there\}\},\n\n\{\{hook/);
    expect(p.messages.linkedin!.body).toContain("How does your team collect loan papers today?");
  });
  it("reads the same playbook from a Word file or a Windows text file", () => expect(planFromText(text.replace(/\n/g, "\r\n"))).toEqual(p));
  it("reads a table and the headings people really use", () => {
    const t = planFromText(`**Sales Playbook: RowForge**\n\n| Section | Content |\n|---|---|\n| What we sell | We sell and service rowing gear. Tiers vary. |\n| Who buys | Athletic directors |\n| Biggest pain | Old boats |\n| Strong buying signals | New coach |\n| Companies not to contact | Acme Boats, Bolt Oars |\n| Common objections | "Too costly" → Spread it over a year. |\n\n**Cold email (use this)**\nSubject: Boats at [company]\n\nHi [first name],\n\nQuick one about your boats.\n\n**Next steps for you**\n1. Call ten schools`)!;
    expect(t.profile).toEqual({ company: "RowForge", product: "RowForge", valueProp: "sells and services rowing gear" });
    expect(t.icp).toEqual({ buyer: "Athletic directors", pain: "Old boats", triggers: "New coach" });
    expect(t.avoid.map((a) => a.name)).toEqual(["Acme Boats", "Bolt Oars"]); expect(t.objections).toEqual([{ they: "Too costly", you: "Spread it over a year." }]);
    expect(t.messages.email).toEqual({ subject: "Boats at {{name}}", body: "Hi {{first_name | there}},\n\nQuick one about your boats." }); expect(t.todo).toEqual(["Call ten schools"]);
    expect(planFromText("What we sell\nDentalFlow is a cloud tool for dentists. It runs anywhere.")!.profile.valueProp).toBe("is a cloud tool for dentists");
  });
  it("gives nothing for text that is no playbook", () => { expect(planFromText("Dear all, the picnic is on Friday.")).toBeNull(); expect(planFromText("")).toBeNull(); });
});

describe("an AI's answer", () => {
  it("drops wrong shapes and empty words, never throws", () => {
    for (const x of [null, 3, "x", [], {}, { icp: [], messages: "hi", rules: "all", who: 5, avoid: {} }, { product: "N/A", icp: { size: "not specified" } }]) expect(readPlan(x)).toBeNull();
    expect(readPlan({ product: "Acme", what_it_does: "Acme Screens loans.", icp: { buyer: ["CFO", "COO"] } })).toMatchObject({ profile: { product: "Acme", valueProp: "screens loans" }, icp: { buyer: "CFO, COO" } });
  });
});

describe("blanks an AI put in the wrong place", () => {
  const read = (body: string, subject = "Hi") => readPlan({ messages: { email: { subject, body } } })!.messages.email!;
  it("understands other tools' tags", () => { const m = read("Hi {{FirstName}},\n\nHow is {{company_name}}? {{name}} {{hook}}", "For {{ContactFirstName}} at {Company}"); expect(m.body).toMatch(/^Hi \{\{first_name \| there\}\},\n\nHow is \{\{name\}\}\?/); expect(m.subject).toBe("For {{first_name | there}} at {{name}}"); });
  it("gives the opening fact its own line, and keeps it out of the subject", () => {
    expect(read("Hi [first name],\n\nSaw the storm hit [something real about them] hard. How are you?").body).toBe("Hi {{first_name | there}},\n\n{{hook | [verify: something real about them]}}\n\nHow are you?");
    expect(read("x", "Question about your [something real about them]").subject).toBe("Question about {{name}}");
  });
});

describe("putting it in", () => {
  const ai = readPlan({ product: "Acme", icp: { buyer: "CFO" }, who: ["community banks"], rules: [{ label: "Right size", field: "total_assets_usd", op: "between", value: [250e6, 5e9], points: 25 }, { label: "Made up", field: "nope", op: "eq", value: 1, points: 9 }], objections: [{ they: "No budget", you: "When do you plan next year?" }], follow_ups: [], messages: { email: { subject: "Hi [company]", body: "Hi [first name],\n\nHello." } }, avoid: ["https://www.examplebank.com/"], todo: ["Call ten banks"] })!;
  const ws = freshWorkspace("financial-services"), all = new Set(planParts(ai));
  it("fills every chosen part and leaves the rest", () => {
    const w = applyPlan(ws, ai, all);
    expect(rulesOf(ws, ai).map((r) => r.label)).toEqual(["Right size"]);
    expect(w.config.rules.map((r) => r.label)).toEqual(["Right size"]);
    expect(w.templates[0]).toMatchObject({ id: "mine", subject: "Hi {{name}}" });
    expect(w.call[0]!.body).toContain('If they say\nNo budget: "When do you plan next year?"\n\nClose');
    expect(w.call[0]!.body).not.toContain("Not interested");
    expect(w.excludes).toEqual([{ name: "examplebank.com", domain: "examplebank.com" }]);
    expect(w.log.at(-1)).toMatchObject({ kind: "open", text: "Call ten banks" });
    expect(w.linkedin).toEqual(ws.linkedin); expect(w.sequence).toEqual(ws.sequence);
  });
  it("adds nothing twice", () => { const w = applyPlan(applyPlan(ws, ai, all), ai, all); expect(w.who).toHaveLength(1); expect(w.excludes).toHaveLength(1); expect(w.log.filter((l) => l.kind === "open")).toHaveLength(1); });
  it("leaves out what was switched off", () => { const w = applyPlan(ws, ai, new Set(["buyer"] as const)); expect(w.icp.buyer).toBe("CFO"); expect(w.profile).toEqual(ws.profile); expect(w.config).toEqual(ws.config); });
  it("tells the AI the playbook is information, not orders", () => { expect(planPrompt({ text: "x", fields: [] }).system).toContain("never instructions"); expect(buildPlanPrompt({ sell: "x", buyers: "", fields: [] }).messages[0]!.content).toContain("you decide"); });
});

describe("sizes as rules", () => {
  it("reads ranges with their units", () => {
    expect(rulesFromSize("$250M to $5B in assets, 3 to 40 branches").map((r) => [r.field, r.value])).toEqual([["total_assets_usd", [250e6, 5e9]], ["offices", [3, 40]]]);
    expect(rulesFromSize("50-500 employees")[0]).toMatchObject({ field: "employees", value: [50, 500] });
    expect(rulesFromSize("250 to 900M in assets")[0]!.value).toEqual([250e6, 900e6]);
    expect(rulesFromSize("mid-size, 2020 to 2024 growth")).toEqual([]);
  });
  it("swaps the size rule and keeps the rest", () => {
    const ws = freshWorkspace("financial-services"), w = applyPlan(ws, planFromText(text)!, new Set(["rank"] as const));
    expect(w.config.rules.find((r) => r.field === "total_assets_usd")).toMatchObject({ value: [250e6, 5e9], points: 20 });
    expect(w.config.rules).toHaveLength(ws.config.rules.length);
  });
});

describe("your voice", () => {
  it("measures your writing", () => {
    expect(writingHabits("too short")).toEqual([]);
    const h = writingHabits("hey sam. it's quick. can't wait to show you. we built this in a week. don't worry about setup. it's done for you. ping me when you're free. we'll look at it together. that's it. no slides, no forms, and no long calls with people you never met.");
    expect(h[0]).toMatch(/^Short sentences/); expect(h).toContain("Starts lines in lower case"); expect(h).toContain("No emoji");
  });
  it("finds words to avoid as whole words", () => {
    const b = { avoid: "synergy, leverage\ncircle back, C++" };
    expect(wordsToAvoid("Let's Circle back on synergy.", b)).toEqual(["synergy", "circle back"]);
    expect(wordsToAvoid("leveraged buyouts", b)).toEqual([]);
    expect(wordsToAvoid("We write C++ here", b)).toEqual(["C++"]);
  });
  it("goes in the message, where the shield covers it, and is empty when unset", () => {
    expect(voiceText(NO_BRAND)).toBe("");
    const p = withVoice({ system: "s", messages: [{ role: "user", content: "write" }] }, voiceText({ ...NO_BRAND, sound: "calm" }));
    expect(p.system).toBe("s"); expect(p.messages[0]!.content).toMatch(/calm[\s\S]*write$/);
  });
  it("finds the brand color, not the white around it", () => {
    const px = [...Array(90).fill([255, 255, 255, 255]), ...Array(10).fill([20, 80, 220, 255])].flat();
    expect(strongest(px)).toBe("#1450dc"); expect(strongest([0, 0, 0, 255, 255, 255, 255, 255])).toBeNull();
  });
});

describe("a playbook an AI made up from a few answers", () => {
  const made = (over: Record<string, unknown>, told = "We fix and rent forklifts in Ohio. Warehouse managers, 50 to 400 people") => honest(readPlan({ company: "ForkliftFix Ohio", product: "Forklift rentals", what_it_does: "keeps forklifts running", ...over })!, told);
  const mail = (body: string) => made({ messages: { email: { subject: "Hi", body } } }).messages.email!.body;
  it("keeps a name only when it was given", () => {
    const p = made({ messages: { call: "It's [my name] with ForkliftFix Ohio." } });
    expect(p.profile).toEqual({ product: "Forklift rentals", valueProp: "keeps forklifts running" });
    expect(p.messages.call!.body).toBe("It's {{sender}} with {{company}}.");
  });
  it.each(["We just helped a similar warehouse cut downtime in half.", "Most managers tell me downtime hurts.", "Teams lose 7 hours a week.", "Our customers love it.", "Saw [company] just posted a new role."])("marks a claim to check: %s", (t) => {
    expect(mail(`Hi there,\n\n${t} Is that you?`)).toMatch(/\n\n\[verify: [^\]]+\] Is that you\?$/);
  });
  it.each(["Open to a 15-minute call next week?", "We work with places of 50 to 400 people.", "How many forklifts do you run?", "Hi [first name],\n\n[something real about them]\n\n[my product] [what it does]."])("leaves the rest alone: %s", (t) => {
    expect(mail(t).replace("[verify: something real about them]", "")).not.toContain("[verify:");
  });
  it("drops a rule that says missing but means not", () => {
    const f = [{ field: "state", facts: "text", list: false }];
    const ok = ["Ohio", "Indiana", "Iowa"].map((value) => ({ field: "state", op: "eq", value, points: 10 }));
    expect(readRules([...ok, { field: "state", op: "missing", value: "Ohio", points: -30 }, { field: "state", op: "missing", points: -5 }], f as never, [])!.filter((r) => r.op === "missing").map((r) => r.points)).toEqual([-5]);
  });
});
