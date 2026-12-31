import type { Account, ScoredAccount } from "./types";
import { getField } from "./rules";
import { askFor, factsText, hookFor, type OutreachChannel } from "./outreach";

export interface Template {
  id: string;
  label: string;
  /** Picked when this field condition is true, first match wins. Omit for the default. */
  when?: { field?: string; present?: boolean; list?: string; /** Something real is known to open with. */ hook?: boolean };
  subject: string;
  body: string;
}

/** How one call went. */
export type CallResult = "answered" | "voicemail" | "none";
export interface CallTry { on: string; got: CallResult }

export interface Draft {
  accountId: string;
  accountName: string;
  templateId: string;
  step: number;
  /** Left out: an email. */
  channel?: OutreachChannel;
  subject: string;
  body: string;
  flags: string[];
  /** The day you marked it sent, and the day you marked a reply. Potluck itself sends nothing. */
  sent?: string;
  replied?: string;
  /** Every call you logged, oldest first. An answered one counts as a reply. */
  calls?: CallTry[];
}

export interface SenderProfile {
  company: string;
  product: string;
  valueProp: string;
  senderName: string;
  postalAddress: string;
  optOutLine: string;
  /** Recipients in the EU/UK need a lawful basis for cold email. */
  euWarning: boolean;
}

const MERGE = /\{\{([^{}|]*)(?:\|([^{}]*))?\}\}/g;
const MERGE_KEY = /^[\w .:-]+$/;

const STRAY = /\{\{|\}\}/g;
/** Text inside a [verify: …] mark must not close the mark early. */
const markSafe = (t: string) => t.replace(/\]/g, ")").replace(/\s+/g, " ").trim().slice(0, 60);

/**
 * Render {{field}} or {{field | fallback}}. Missing values with no fallback become [verify: field].
 * Broken merge syntax in the template ({{}}, {{name!}}, a lone {{ or }}) becomes a [verify: …] mark,
 * so it can never pass as a finished email. `defaults` fill fields the account itself lacks.
 */
export function render(tpl: string, a: Account, extra: Record<string, string> = {}, defaults: Record<string, string> = {}): { text: string; missing: string[] } {
  const missing: string[] = [];
  const flagStray = (lit: string) => lit.replace(STRAY, (b) => { missing.push(b); return `[verify: ${b}]`; });
  const one = (whole: string, rawKey: string, fallback?: string): string => {
    const key = rawKey.trim();
    if (!MERGE_KEY.test(key)) {
      const shown = markSafe(whole);
      missing.push(shown);
      return `[verify: ${shown}]`;
    }
    const ev = extra[key]?.trim();
    if (ev) return ev;
    if (key in extra) {
      if (fallback !== undefined) return fallback.trim();
      missing.push(key);
      return `[verify: ${key}]`;
    }
    if (key.startsWith("list:")) {
      const l = a.lists?.[key.slice(5)] ?? [];
      if (l.length) return l.slice(0, 3).join(", ");
    } else {
      const v = getField(a, key);
      if (v !== undefined && v !== null && !(typeof v === "string" && !v.trim())) return String(v);
    }
    const dv = defaults[key]?.trim();
    if (dv) return dv;
    if (fallback !== undefined) return fallback.trim();
    missing.push(key);
    return `[verify: ${key}]`;
  };
  let text = "";
  let last = 0;
  for (const m of tpl.matchAll(MERGE)) {
    text += flagStray(tpl.slice(last, m.index)) + one(m[0], m[1]!, m[2]);
    last = m.index! + m[0].length;
  }
  text += flagStray(tpl.slice(last));
  return { text, missing };
}

export function pickTemplate(a: Account, templates: Template[]): Template {
  for (const t of templates) {
    if (!t.when) continue;
    if (t.when.hook && hookFor(a)) return t;
    if (t.when.list && (a.lists?.[t.when.list]?.length ?? 0) > 0) return t;
    if (t.when.field) {
      const v = getField(a, t.when.field);
      const has = v !== undefined && v !== null && v !== "" && v !== false && v !== 0;
      if (has === (t.when.present ?? true)) return t;
    }
  }
  return templates.find((t) => !t.when) ?? templates[0]!;
}

export function footer(p: SenderProfile): string {
  const sig = [p.senderName, p.company].map((x) => x?.trim()).filter(Boolean).join(", ");
  return ["", "", ...(sig ? [sig] : ["[verify: your name]"]), p.postalAddress?.trim() || "[verify: postal address]", p.optOutLine?.trim() || "Not relevant? Reply 'no' and I won't follow up."].join("\n");
}

/** Seller context from setup (problem it solves, buyer, triggers) that templates can use as {{pain}}, {{buyer}}, {{triggers}}. */
export const CONTEXT_KEYS = ["pain", "buyer", "triggers"] as const;
export function contextFrom(icp: Record<string, string | undefined> = {}): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of CONTEXT_KEYS) { const v = icp[k]?.trim(); if (v) out[k] = v; }
  return out;
}

/** The reason to write: the company's "trigger" column, else a mark for a human to fill in. */
export function whyNow(account?: Account): string {
  return fieldText(account, "trigger") || "[hypothesis: why now]";
}

const fieldText = (a: Account | undefined, k: string) => { const v = a?.fields[k]; return typeof v === "string" ? v.trim() : ""; };
const plain = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/** "Smith Networks's" reads wrong. */
const possessive = (t: string) => t.replace(/s's\b/g, "s'");
/** The person to greet: a first_name column, else the first word of the contact. Never a role inbox or a technical contact. */
function firstName(a: Account): string {
  const who = fieldText(a, "contact") || a.contacts?.find((c) => c.name && c.kind !== "technical" && c.kind !== "role")?.name?.trim() || "";
  const words = who.replace(/^([^\s,]+), *(\S.*)$/, "$2 $1").split(/\s+/); // "Smith, Jane" is Jane
  return words.length > 1 && !/@/.test(who) ? words[0]!.replace(/^(?:dr|mr|mrs|ms|prof)\.?$/i, "") || words[1]! : "";
}

/** How you would say a company's name: "Acme Bank, National Association" is Acme Bank. */
const ABROAD = /(?:,\s*|\s+)(?:S\.?A\.?S\.?U?|S\.\s?A\.|SA|SARL|ASA|AS|A\/S|AB|GmbH|AG|B\.?V\.?|PLC|plc)$/;
export const sayName = (n: string) => n.replace(/\s+/g, " ").trim().replace(ABROAD, "").replace(/(?:,\s*|\s+)(?:national association|n\.\s?a\.|ssb|inc\.?|incorporated|l\.?l\.?c\.?|ltd\.?)\s*$/i, "").trim() || n;

export function draftFor(s: ScoredAccount, templates: Template[], p: SenderProfile, step = 1, context: Record<string, string> = {}, channel: OutreachChannel = "email"): Draft {
  const email = channel === "email";
  const tr = (x?: string) => x?.trim() ?? "";
  const own = email && step === 1 ? fieldText(s.account, "email_body") : "";
  const t = own ? { id: "own", label: "Own", subject: "", body: "" } : pickTemplate(s.account, templates);
  const hook = hookFor({ ...s.account, name: sayName(s.account.name) }, channel);
  const extra = { ask: askFor(hook), product: tr(p.product), company: tr(p.company), valueProp: tr(p.valueProp), sender: tr(p.senderName), why: whyNow(s.account), hook, facts: factsText(s), name: sayName(s.account.name) };
  const first = firstName(s.account);
  const defaults = { ...contextFrom(context), ...(first ? { first_name: first } : {}) };
  // An email written for this company is used as it is.
  const subj = own ? { text: fieldText(s.account, "email_subject"), missing: [] } : render(t.subject, s.account, extra, defaults);
  const body = own ? { text: own, missing: [] as string[] } : render(t.body, s.account, extra, defaults);
  if (!own) { subj.text = possessive(subj.text); body.text = possessive(body.text); }
  if (!body.text.trim()) { body.text = "[verify: body]"; body.missing.push("body"); }
  const flags = [...new Set([...subj.missing, ...body.missing])].map((m) => `verify:${m}`);
  if (email && !subj.text.trim()) flags.push("missing-subject");
  if (email && !p.postalAddress?.trim()) flags.push("missing-postal-address");
  if (p.euWarning) flags.push("eu-check-lawful-basis");
  const cleanContacts = (s.account.contacts ?? []).filter((c) => c.kind !== "technical" && c.kind !== "role");
  if ((s.account.contacts?.length ?? 0) > 0 && cleanContacts.length === 0) flags.push("only-technical-or-role-contacts: do not market to them");
  return { accountId: s.account.id, accountName: s.account.name, templateId: t.id, step, ...(email ? {} : { channel }), subject: subj.text, body: body.text + (!email || own && tr(p.postalAddress) && plain(own).includes(plain(p.postalAddress)) ? "" : footer(p)), flags };
}


export function sequenceFor(s: ScoredAccount, steps: Template[], p: SenderProfile, context: Record<string, string> = {}, channel: OutreachChannel = "email"): Draft[] {
  return steps.slice(0, 5).map((t, i) => draftFor(s, [t], p, i + 1, context, channel));
}

/** The standard sequence opens with its own first email ("s1"). In the app the first email has its own templates, so only the rest are follow-ups. */
export const followUpsOf = (sequence: Template[]): Template[] => sequence.filter((t) => t.id !== "s1").slice(0, 4);

/** Your first email, then the follow-ups. A follow-up whose subject starts with "Re:" replies to the first one. */
export function emailsFor(s: ScoredAccount, first: Template[], sequence: Template[], p: SenderProfile, context: Record<string, string> = {}): Draft[] {
  const one = draftFor(s, first, p, 1, context);
  return [one, ...followUpsOf(sequence).map((t, i) => { const d = draftFor(s, [t], p, i + 2, context); return one.subject && /^re:/i.test(d.subject) ? { ...d, subject: `Re: ${one.subject}` } : d; })];
}

/** Next batch: tiers A then B, not yet drafted, one per root domain, capped. */
export function nextBatch(scored: ScoredAccount[], drafted: Set<string>, cap = 25, tiers: string[] = ["A", "B"]): ScoredAccount[] {
  const seen = new Set<string>();
  const out: ScoredAccount[] = [];
  for (const t of tiers) for (const s of scored) {
    if (s.tier !== t || drafted.has(s.account.id)) continue;
    const d = s.account.domain ?? s.account.id;
    if (seen.has(d)) continue;
    seen.add(d);
    out.push(s);
    if (out.length >= cap) return out;
  }
  return out;
}

/** Quoted-printable (RFC 2045): CRLF line ends, no line over 76 chars, any UTF-8 text survives any mail client. */
export function quotedPrintable(text: string): string {
  const bytes = (line: string) => new TextEncoder().encode(line);
  const hex = (b: number) => `=${b.toString(16).toUpperCase().padStart(2, "0")}`;
  return text.replace(/\r\n?/g, "\n").split("\n").map((line) => {
    const bs = bytes(line);
    const parts: string[] = [];
    for (let i = 0; i < bs.length; i++) {
      const b = bs[i]!;
      const lastByte = i === bs.length - 1;
      if ((b >= 33 && b <= 126 && b !== 61) || ((b === 32 || b === 9) && !lastByte)) parts.push(String.fromCharCode(b));
      else parts.push(hex(b));
    }
    const out: string[] = [];
    let cur = "";
    for (const p of parts) {
      if (cur.length + p.length > 75) { out.push(`${cur}=`); cur = ""; }
      cur += p;
    }
    out.push(cur);
    return out.join("\r\n");
  }).join("\r\n");
}

/** RFC 2047 header value: plain if short printable ASCII, else UTF-8 base64 words of <= 75 chars, folded onto new lines. */
export function encodeHeader(s: string): string {
  if (/^[\x20-\x7e]*$/.test(s) && s.length <= 900) return s;
  const b64 = (t: string) => btoa(String.fromCharCode(...new TextEncoder().encode(t)));
  const words: string[] = [];
  let cur = "";
  for (const ch of s) {
    if (new TextEncoder().encode(cur + ch).length > 39) { words.push(cur); cur = ""; }
    cur += ch;
  }
  words.push(cur);
  return words.map((w) => `=?UTF-8?B?${b64(w)}?=`).join("\r\n ");
}

export function toEml(d: Draft, to = ""): string {
  return [
    "X-Unsent: 1",
    `To: ${encodeHeader(to)}`,
    `Subject: ${encodeHeader(d.subject)}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: quoted-printable",
    "",
    quotedPrintable(d.body),
  ].join("\r\n");
}

const FIGURE = /(?<![\w.,:/-])([$€£]\s?)?(\d+(?:,\d{3})*(?:\.\d+)?)(\s?(?:%|(?:percent|per cent|thousand|million|billion|bn|k|m|b|x)\b))?\+?(?!\w|[:/]\d)/gi;
const SCALE: Record<string, number> = { k: 1e3, thousand: 1e3, m: 1e6, million: 1e6, b: 1e9, bn: 1e9, billion: 1e9 };
const figures = (t: string) => [...t.matchAll(FIGURE)].map((m) => figure(m[2]!, m[3]));
const figure = (digits: string, unit = "") => Number(digits.replace(/,/g, "")) * (SCALE[unit.trim().toLowerCase()] ?? 1);

/**
 * Marks figures an AI wrote that are in none of the texts it was given, so a made-up "40%" shows up as something to check.
 * Rounding is fine ("about 1,200" for 1,187). Small counts and call lengths ("2 ideas", "15 minutes") are left alone.
 */
export function markFigures(answer: string, given: string[]): string {
  // A figure still waiting to be checked doesn't count as known.
  const known = given.flatMap((t) => figures(t.replace(/\[verify:[^\]]*\]/g, " ")));
  const ok = (n: number, plain: boolean) => known.some((k) => k === n || (n >= 100 && !(plain && n >= 1900 && n <= 2100) && Math.abs(k - n) <= k * 0.05));
  return answer.split(/(\[[^\]]*\]|https?:\/\/\S+)/).map((part, i) => (i % 2 ? part : part.replace(FIGURE, (all, money: string | undefined, digits: string, unit: string | undefined, at: number) => {
    const n = figure(digits, unit), plain = !money && !unit;
    if (plain && (n < 10 || /^[\s-]*(?:min(?:ute)?s?|am|pm|a\.m|p\.m)\b/i.test(part.slice(at + all.length)))) return all;
    return ok(n, plain) ? all : `[verify: ${all}]`;
  }))).join("");
}
