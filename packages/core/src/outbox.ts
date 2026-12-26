import type { Draft } from "./drafts";
import { channelOf } from "./outreach";

/** Days to wait before each follow-up: the second message, the third, and so on. */
const WAIT = [3, 4, 5, 7];

export const addDays = (day: string, n: number): string => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1, d! + n)).toISOString().slice(0, 10);
};

/** `due`: a follow-up whose day has come. `ready`: send any time. `later`: wait until `on`, or for the message before it. */
export interface Todo { draft: Draft; state: "due" | "ready" | "later"; on?: string }

/**
 * Splits messages into what to send now and what went out. Potluck sends nothing: `sent` is a day you marked.
 * Follow-ups come up a few days after the message before them, and go away for a company that replied.
 */
export function outbox(drafts: Draft[], today: string): { todo: Todo[]; sent: Draft[] } {
  const thread = (d: Draft) => `${d.accountId}#${channelOf(d)}`, replied = new Set<string>(), before = new Map<string, Draft[]>();
  for (const d of drafts) {
    if (d.replied) replied.add(d.accountId);
    before.set(thread(d), [...(before.get(thread(d)) ?? []), d]);
  }
  const todo: Todo[] = [];
  for (const draft of drafts) {
    if (draft.sent) continue;
    const prev = before.get(thread(draft))!.filter((x) => x.step < draft.step).sort((a, b) => b.step - a.step)[0];
    if (!prev) { todo.push({ draft, state: "ready" }); continue; }
    if (replied.has(draft.accountId)) continue;
    if (!prev.sent) { todo.push({ draft, state: "later" }); continue; }
    const on = addDays(prev.sent, WAIT[Math.min(draft.step - 2, WAIT.length - 1)] ?? 3);
    todo.push({ draft, state: on <= today ? "due" : "later", on });
  }
  // Due first. Then your order, so a company's first message and its follow-ups stay together, with dated ones last.
  const rank = (t: Todo) => (t.state === "due" ? 0 : t.state === "later" && t.on ? 2 : 1);
  return {
    todo: todo.map((t, i) => ({ t, i })).sort((a, b) => rank(a.t) - rank(b.t) || (a.t.on && b.t.on ? a.t.on.localeCompare(b.t.on) : 0) || a.i - b.i).map((x) => x.t),
    sent: drafts.filter((d) => d.sent).map((d, i) => ({ d, i })).sort((a, b) => b.d.sent!.localeCompare(a.d.sent!) || a.i - b.i).map((x) => x.d),
  };
}

/** When each company was last written to or called, and when it replied. */
export function touches(drafts: Draft[]): Map<string, { last: string; replied?: string }> {
  const out = new Map<string, { last: string; replied?: string }>();
  for (const d of drafts) {
    if (!d.sent) continue;
    const t = out.get(d.accountId), replied = [t?.replied, d.replied].filter((x): x is string => !!x).sort().at(-1);
    out.set(d.accountId, { last: t && t.last > d.sent ? t.last : d.sent, ...(replied ? { replied } : {}) });
  }
  return out;
}
