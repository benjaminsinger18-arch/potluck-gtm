import { Mail, MessageSquare, Phone } from "lucide-react";
import { channelOf, contextFrom, draftFor, type Draft, type OutreachChannel, type ScoredAccount, type Template } from "@potluck/core";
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
/** Opens this company's message, writing it first if there isn't one. */
export function startDraft(update: (fn: (w: Workspace) => Workspace) => void, ws: Workspace, s: ScoredAccount, channel: OutreachChannel) {
  const had = ws.drafts.find((d) => d.accountId === s.account.id && channelOf(d) === channel);
  const d = had ?? draftFor(s, channel === "email" ? ws.templates : ws[channel].slice(0, 1), ws.profile, 1, contextFrom(ws.icp), channel);
  if (!had) update((w) => ({ ...w, drafts: [d, ...w.drafts] }));
  try { sessionStorage.setItem(OPEN, JSON.stringify({ channel, key: keyOf(d) })); } catch { /* storage off */ }
  go("drafts");
}
