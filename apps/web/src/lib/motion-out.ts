import { useSyncExternalStore } from "react";
import type { Way } from "./reach";

/** Where an email opens. Many computers have no mail app set up, and then a plain mail link does nothing at all. */
export type MailApp = "gmail" | "outlook" | "app";
export const MAIL_APPS: { id: MailApp; label: string }[] = [{ id: "gmail", label: "Gmail" }, { id: "outlook", label: "Outlook" }, { id: "app", label: "Mail app" }];
const KEY = "potluck-mail";
export const mailApp = (): MailApp => { try { const v = localStorage.getItem(KEY); return MAIL_APPS.some((m) => m.id === v) ? (v as MailApp) : "gmail"; } catch { return "gmail"; } };
/** You picked where you write your email, so the icon can go straight there. */
export const mailAppPicked = () => { try { return MAIL_APPS.some((m) => m.id === localStorage.getItem(KEY)); } catch { return false; } };
export const setMailApp = (m: MailApp) => { try { localStorage.setItem(KEY, m); } catch { /* storage off */ } };

/** A new message to them in your mail, with the subject and the words filled in. You still press send. */
export function composeTo(app: MailApp, to: string, letter?: { subject: string; body: string }): string {
  const e = encodeURIComponent, s = letter?.subject ?? "", b = letter?.body ?? "";
  if (app === "gmail") return `https://mail.google.com/mail/?view=cm&fs=1&tf=1&to=${e(to)}&su=${e(s)}&body=${e(b)}`;
  if (app === "outlook") return `https://outlook.office.com/mail/deeplink/compose?to=${e(to)}&subject=${e(s)}&body=${e(b)}`;
  return `mailto:${to}?subject=${e(s)}&body=${e(b)}`;
}

/** The number the way a phone wants it: with the country, and the extension dialled after a pause. */
export function dial(text: string): { full: string; ext: string } {
  const ext = text.match(/(?:ext|x)\.?\s*(\d+)$/i)?.[1] ?? "", d = text.replace(/(?:ext|x)\.?\s*\d+$/i, "").replace(/[^\d+]/g, "");
  return { full: d.startsWith("+") ? d : d.length === 10 ? `+1${d}` : d.length === 11 && d[0] === "1" ? `+${d}` : d, ext };
}
/** What a phone's camera reads: scan it and the number is on the phone, ready to call. */
export const telFor = (text: string) => { const { full, ext } = dial(text); return `tel:${full}${ext ? `,${ext}` : ""}`; };
export const voiceFor = (text: string) => `https://voice.google.com/u/0/calls?a=nc,${encodeURIComponent(dial(text).full)}`;

/** Messages you opened and haven't said yet whether you sent. */
export interface Out { key: string; id: string; name: string; channel: "email" | "linkedin" }
let out: Out[] = [];
const outSubs = new Set<() => void>(), setOut = (l: Out[]) => { out = l; outSubs.forEach((f) => f()); };
export const openedOne = (o: Out) => setOut([o, ...out.filter((x) => x.key !== o.key)].slice(0, 20));
export const settleOne = (key: string) => setOut(out.filter((x) => x.key !== key));
export const useOut = () => useSyncExternalStore((f) => { outSubs.add(f); return () => { outSubs.delete(f); }; }, () => out);

/** A company you looked up on LinkedIn without knowing who to look for. */
let who: string | null = null;
const whoSubs = new Set<() => void>();
export const askWho = (id: string | null) => { who = id; whoSubs.forEach((f) => f()); };
export const useWho = () => useSyncExternalStore((f) => { whoSubs.add(f); return () => { whoSubs.delete(f); }; }, () => who);

/** Whose LinkedIn you opened last: a photo you paste next is theirs. */
let seen: string | null = null;
const seenSubs = new Set<() => void>();
export const sawProfile = (id: string | null) => { seen = id; seenSubs.forEach((f) => f()); };
export const useSeen = () => useSyncExternalStore((f) => { seenSubs.add(f); return () => { seenSubs.delete(f); }; }, () => seen);

const OPEN = "potluck:reach";
export type ReachAsk = { id: string; channel: "call" | "email"; /** The one pressed, when it isn't the best one. */ way?: Pick<Way, "text" | "whose"> };
/** Opens the call or email box for a company, from any list or page. */
export const openReach = (id: string, channel: "call" | "email", way?: ReachAsk["way"]) => { window.dispatchEvent(new CustomEvent<ReachAsk>(OPEN, { detail: { id, channel, way } })); };
export const onReach = (f: (x: ReachAsk) => void) => { const h = (e: Event) => f((e as CustomEvent<ReachAsk>).detail); window.addEventListener(OPEN, h); return () => window.removeEventListener(OPEN, h); };
