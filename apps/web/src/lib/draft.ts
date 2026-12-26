import { Mail, MessageSquare, Phone } from "lucide-react";
import { PERSONAL_EMAIL, channelOf, contextFrom, draftFor, type Draft, type OutreachChannel, type ScoredAccount, type Template } from "@potluck/core";
import type { Workspace } from "./workspace";
import { go } from "./router";

export const CHANNEL_ICON = { email: Mail, linkedin: MessageSquare, call: Phone } as const;
export const keyOf = (x: Draft) => `${x.accountId}#${channelOf(x)}#${x.step}`;
export const templatesFor = (ws: Workspace, c: OutreachChannel): Template[] => (c === "email" ? ws.templates : ws[c]);

const OPEN = "potluck:draft-open";
/** Which draft to show when the Drafts screen opens. */
export function takeOpen(): { channel?: OutreachChannel; key?: string } {
  try { const v = sessionStorage.getItem(OPEN); sessionStorage.removeItem(OPEN); return v ? JSON.parse(v) : {}; } catch { return {}; }
}
/** Opens this company's message, writing it first if there isn't one. `opener`: the news to start from. */
export function startDraft(update: (fn: (w: Workspace) => Workspace) => void, ws: Workspace, s: ScoredAccount, channel: OutreachChannel, opener = "") {
  const had = ws.drafts.find((d) => d.accountId === s.account.id && channelOf(d) === channel);
  const own = ws.templates.filter((t) => t.body.includes("{{hook"));
  const from = opener ? { ...s, account: { ...s.account, fields: { ...s.account.fields, _opener: opener } } } : s;
  const d = had ?? draftFor(from, channel !== "email" ? ws[channel].slice(0, 1) : opener ? [(own.find((t) => t.id === "mine") ?? own[0] ?? PERSONAL_EMAIL)] : ws.templates, ws.profile, 1, contextFrom(ws.icp), channel);
  if (!had) update((w) => ({ ...w, drafts: [d, ...w.drafts] }));
  try { sessionStorage.setItem(OPEN, JSON.stringify({ channel, key: keyOf(d) })); } catch { /* storage off */ }
  go("drafts");
}
