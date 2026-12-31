import { describe, expect, it } from "vitest";
import { logCall, outbox, touches, undoCall, type Draft } from "@potluck/core";
import { readBasics, readPerson } from "@potluck/sources";
import { faceLinks } from "../../api/face";
import { personIn } from "../../apps/web/src/components/WhoAsk";

const call = (id: string): Draft => ({ accountId: id, accountName: id, templateId: "t", step: 1, channel: "call", subject: "", body: "Hi", flags: [] });
describe("calls", () => {
  it("an unanswered call comes back in two days, an answered one doesn't", () => {
    const none = logCall(call("a"), "none", "2026-12-01"), yes = logCall(none, "answered", "2026-12-03");
    expect(outbox([none], "2026-12-02").todo).toMatchObject([{ state: "later", on: "2026-12-03" }]);
    expect(outbox([none], "2026-12-03").todo[0]!.state).toBe("due");
    expect(outbox([yes], "2026-12-09").todo).toEqual([]);
    expect(yes.calls).toEqual([{ on: "2026-12-01", got: "none" }, { on: "2026-12-03", got: "answered" }]);
    expect(touches([yes]).get("a")).toEqual({ last: "2026-12-03", replied: "2026-12-03", call: "answered" });
  });
  it("answering stops the emails too, undo steps back, and four tries is enough", () => {
    const email: Draft = { ...call("a"), channel: undefined }, two: Draft = { ...email, step: 2 }, sent = { ...email, sent: "2026-12-01" }, yes = logCall(call("a"), "answered", "2026-12-02");
    expect(outbox([sent, two, yes], "2026-12-20").todo).toEqual([]);
    expect(undoCall(yes)).toEqual(call("a"));
    const four = ["01", "03", "05", "07"].reduce((d, n) => logCall(d, "voicemail", `2026-12-${n}`), call("a"));
    expect(outbox([four], "2026-12-20").todo).toEqual([]);
    expect(undoCall(four).sent).toBe("2026-12-05");
  });
});
describe("a person from web search", () => {
  const pages = "\u30101\u2020Zach Sommer\u2020linkedin.com\u3011 https://linkedin.com/in/zach-sommer-87 Zach Sommer Senior Lending Officer at Osgood Bank. Osgood Bank has 95 employees. osgoodbank.com";
  it("counts only when the results name them at this company", () => {
    expect(readPerson({ name: "Zach Sommer", title: "Senior Lending Officer" }, pages, "Osgood Bank")).toEqual({ name: "Zach Sommer", title: "Senior Lending Officer", linkedin: "https://www.linkedin.com/in/zach-sommer-87" });
    expect(readPerson({ name: "Ann Invented", title: "Chief Lending Officer" }, pages, "Osgood Bank")).toBeNull();
    expect(readPerson({ name: "Zach Sommer", title: "Senior Lending Officer" }, pages, "Harbor Trust")).toBeNull();
    expect(readPerson({ name: "Zach Sommer", title: "Former Lending Officer" }, pages, "Osgood Bank")).toBeNull();
    // The same name in another state is another bank.
    const say = (domain: string, state: string) => readPerson({ name: "Zach Sommer", title: "Senior Lending Officer" }, pages, "Osgood Bank", { domain, fields: { state } });
    expect(say("osgoodbank.com", "OH")?.name).toBe("Zach Sommer"); expect(say("osgood.example", "MD")).toBeNull();
    // No town: their own site anywhere in the results is enough, another one is not.
    const far = `${pages} ${"x ".repeat(900)} osgoodbank.com`, no = (domain: string) => readPerson({ name: "Zach Sommer", title: "Senior Lending Officer" }, far, "Osgood Bank", { domain, fields: {} });
    expect(no("osgoodbank.com")?.name).toBe("Zach Sommer"); expect(no("osgood.example")).toBeNull();
  });
  it("keeps a website and a size only when the results show them", () => {
    expect(readBasics({ website: "https://www.osgoodbank.com", employees: 95, industry: "Community banking" }, pages, "Osgood Bank")).toEqual({ website: "osgoodbank.com", employees: 95, industry: "community banking" });
    expect(readBasics({ website: "osgood.example", employees: 400 }, pages, "Osgood Bank")).toEqual({});
    expect(readBasics({ website: "osgoodbank.com", employees: 95 }, pages, "Osgood Bank", { fields: { city: "Upperco", state: "MD" } })).toEqual({});
  });
});
it("a photo needs the page to tie it to the name", () => {
  const base = new URL("https://a.example/team"), at = (h: string) => faceLinks(h, base, "Matt Clemens").map((u) => u.pathname);
  expect(at('<img src="/p/1.jpg" alt="Matt Clemens, SVP">')).toEqual(["/p/1.jpg"]);
  expect(at('<img src="/p/matt-clemens-web.jpg">')).toEqual(["/p/matt-clemens-web.jpg"]);
  expect(at('<a href="/team/matt-clemens"><img src="/p/2.jpg"></a>')).toEqual(["/p/2.jpg"]);
  expect(at('<img src="/p/3.jpg"><h3>Matt Clemens</h3>')).toEqual([]); // could be anybody
  expect(at('<img src="/p/4.jpg" alt="Matt Jones"><img src="/logo.png" alt="Matt Clemens">')).toEqual([]);
});
it("reads a pasted name or profile", () => {
  expect(personIn("https://www.linkedin.com/in/zach-sommer-87231724a?x=1")).toEqual({ name: "Zach Sommer", link: "https://www.linkedin.com/in/zach-sommer-87231724a" });
  expect(personIn("linkedin.com/in/zsommer9")).toEqual({ name: "", link: "https://www.linkedin.com/in/zsommer9" });
  expect(personIn(" Zach  Sommer ")).toEqual({ name: "Zach Sommer", link: "" });
});
