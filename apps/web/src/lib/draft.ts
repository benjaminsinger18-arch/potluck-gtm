import { Mail, Phone } from "lucide-react";
import { LinkedInIcon } from "@/components/LinkedInIcon";
import { PERSONAL_EMAIL, channelOf, contextFrom, draftFor, type Draft, type OutreachChannel, type ScoredAccount, type Template } from "@potluck/core";
import type { Workspace } from "./workspace";
import { go } from "./router";

export const CHANNEL_ICON = { email: Mail, linkedin: LinkedInIcon, call: Phone } as const;
/** What each kind of message is called on its button. */
export const CHANNEL_SAY = { email: "Cold email", linkedin: "LinkedIn", call: "Call script" } as const;
export const keyOf = (x: Draft) => `${x.accountId}#${channelOf(x)}#${x.step}`;
export const templatesFor = (ws: Workspace, c: OutreachChannel): Template[] => (c === "email" ? ws.templates : ws[c]);

const OPEN = "potluck:draft-open";
/** Which draft to show when the Drafts screen opens. Reading leaves it there: React can throw a first render away. Clear it once the screen is up. */
export function takeOpen(): { channel?: OutreachChannel; key?: string; sent?: boolean } {
  try { const v = sessionStorage.getItem(OPEN); return v ? JSON.parse(v) : {}; } catch { return {}; }
}
/** Opens Drafts on what you already sent, where you mark a reply. */
export const openSent = (d: Draft) => { try { sessionStorage.setItem(OPEN, JSON.stringify({ channel: channelOf(d), key: keyOf(d), sent: true })); } catch { /* storage off */ } go("drafts"); };
export const clearOpen = () => { try { sessionStorage.removeItem(OPEN); } catch { /* storage off */ } };
/** Shows one message on the Drafts screen. */
export const openDraft = (d: Draft) => { try { sessionStorage.setItem(OPEN, JSON.stringify({ channel: channelOf(d), key: keyOf(d), ...(d.sent ? { sent: true } : {}) })); } catch { /* storage off */ } go("drafts"); };
/** Opens this company's message, writing it first if there isn't one. */
export const startDraft = (...of: Parameters<typeof ensureDraft>) => openDraft(ensureDraft(...of));
/** This company's message, written now if there isn't one. `opener`: the news to start from. */
export function ensureDraft(update: (fn: (w: Workspace) => Workspace) => void, ws: Workspace, s: ScoredAccount, channel: OutreachChannel, opener = ""): Draft {
  const all = ws.drafts.filter((d) => d.accountId === s.account.id && channelOf(d) === channel), open = all.find((d) => !d.sent);
  // Already wrote to them, and now there is news: that is a new message, not the old one again.
  const had = open ?? (opener ? undefined : all[0]), step = 1 + Math.max(0, ...all.map((d) => d.step));
  const own = ws.templates.filter((t) => t.body.includes("{{hook"));
  const from = opener ? { ...s, account: { ...s.account, fields: { ...s.account.fields, _opener: opener } } } : s;
  const d = had ?? draftFor(from, channel !== "email" ? ws[channel].slice(0, 1) : opener ? [(own.find((t) => t.id === "mine") ?? own[0] ?? PERSONAL_EMAIL)] : ws.templates, ws.profile, step, contextFrom(ws.icp), channel);
  if (!had) update((w) => ({ ...w, drafts: [d, ...w.drafts] }));
  return d;
}
