import { describe, expect, it } from "vitest";
import { addDays, outbox, touches, type Draft } from "../../packages/core/src";

const d = (accountId: string, step: number, x: Partial<Draft> = {}): Draft => ({ accountId, accountName: accountId, templateId: "t", step, subject: "", body: "", flags: [], ...x });
const show = (drafts: Draft[], today: string) => outbox(drafts, today).todo.map((t) => `${t.draft.accountId}${t.draft.step} ${t.state}${t.on ? ` ${t.on}` : ""}`);

describe("outbox", () => {
  it("follow-ups wait for the message before them, then a few days", () => {
    const seq = [d("a", 1), d("a", 2), d("a", 3), d("b", 1)];
    expect(show(seq, "2026-12-26")).toEqual(["a1 ready", "a2 later", "a3 later", "b1 ready"]);
    const sent = [d("a", 1, { sent: "2026-12-26" }), ...seq.slice(1)];
    expect(show(sent, "2026-12-28")).toEqual(["a3 later", "b1 ready", "a2 later 2026-12-29"]);
    expect(show(sent, "2026-12-29")).toEqual(["a2 due 2026-12-29", "a3 later", "b1 ready"]);
    expect(outbox(sent, "2026-12-28").sent.map((x) => x.accountId)).toEqual(["a"]);
  });
  it("a reply ends the follow-ups for that company on every channel, not its other first messages", () => {
    const all = [d("a", 1, { sent: "2026-12-01", replied: "2026-12-02" }), d("a", 2), d("a", 1, { channel: "linkedin", sent: "2026-12-01" }), d("a", 2, { channel: "linkedin" }), d("a", 1, { channel: "call" }), d("b", 1)];
    expect(show(all, "2026-12-26")).toEqual(["a1 ready", "b1 ready"]);
  });
  it("channels don't wait for each other, and a follow-up on its own can go any time", () => {
    expect(show([d("a", 1), d("a", 1, { channel: "call" }), d("b", 3)], "2026-12-26")).toEqual(["a1 ready", "a1 ready", "b3 ready"]);
  });
  it("knows when each company was last contacted, on any channel", () => {
    expect([...touches([d("a", 1, { sent: "2026-12-03" }), d("a", 1, { channel: "call", sent: "2026-12-01", replied: "2026-12-05" }), d("b", 1)])]).toEqual([["a", { last: "2026-12-03", replied: "2026-12-05" }]]);
  });
  it("adds days across months and years", () => { expect(addDays("2026-12-30", 3)).toBe("2027-01-02"); expect(addDays("2028-02-28", 1)).toBe("2028-02-29"); });
});
