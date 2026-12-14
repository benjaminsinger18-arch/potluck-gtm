import type { Account, ScoredAccount } from "./types";
import { getField } from "./rules";

export interface Template {
  id: string;
  label: string;
  /** Picked when this field condition is true, first match wins. Omit for the default. */
  when?: { field?: string; present?: boolean; list?: string };
  subject: string;
  body: string;
}

export interface Draft {
  accountId: string;
  accountName: string;
  templateId: string;
  step: number;
  subject: string;
  body: string;
  flags: string[];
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

/** Render {{field}} or {{field | fallback}}. Missing values with no fallback become [verify: field]. */
export function render(tpl: string, a: Account, extra: Record<string, string> = {}): { text: string; missing: string[] } {
  const missing: string[] = [];
  const text = tpl.replace(MERGE, (whole: string, rawKey: string, fallback?: string) => {
    const key = rawKey.trim();
    if (!MERGE_KEY.test(key)) return whole;
    if (extra[key]) return extra[key]!;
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
      if (v !== undefined && v !== null && v !== "") return String(v);
    }
    if (fallback !== undefined) return fallback.trim();
    missing.push(key);
    return `[verify: ${key}]`;
  });
  return { text, missing };
}

export function pickTemplate(a: Account, templates: Template[]): Template {
  for (const t of templates) {
    if (!t.when) continue;
    if (t.when.list && (a.lists?.[t.when.list]?.length ?? 0) > 0) return t;
    if (t.when.field) {
      const v = getField(a, t.when.field);
      const has = v !== undefined && v !== null && v !== "" && v !== false;
      if (has === (t.when.present ?? true)) return t;
    }
  }
  return templates.find((t) => !t.when) ?? templates[0]!;
}

export function footer(p: SenderProfile): string {
  const sig = [p.senderName, p.company].filter((x) => x?.trim()).join(", ");
  return ["", "", ...(sig ? [sig] : ["[verify: your name]"]), p.postalAddress || "[verify: postal address]", p.optOutLine || "Not relevant? Reply 'no' and I won't follow up."].join("\n");
}

/** Turn score reasons into a flagged "why now" line a human rewrites, never raw points. */
export function whyNow(why: string[]): string {
  const top = why.filter((w) => w.startsWith("+")).slice(0, 2)
    .map((w) => w.replace(/^[+-]\d+\s*/, "").replace(/\s*\([^)]*\)/g, "").trim().toLowerCase()).filter(Boolean);
  return `[hypothesis: why now${top.length ? `, ${top.join(", ")}` : ""}]`;
}

export function draftFor(s: ScoredAccount, templates: Template[], p: SenderProfile, step = 1): Draft {
  const t = pickTemplate(s.account, templates);
  const extra = { product: p.product, company: p.company, valueProp: p.valueProp, sender: p.senderName, why: whyNow(s.why) };
  const subj = render(t.subject, s.account, extra);
  const body = render(t.body, s.account, extra);
  const flags = [...new Set([...subj.missing, ...body.missing])].map((m) => `verify:${m}`);
  if (!p.postalAddress) flags.push("missing-postal-address");
  if (p.euWarning) flags.push("eu-check-lawful-basis");
  const cleanContacts = (s.account.contacts ?? []).filter((c) => c.kind !== "technical" && c.kind !== "role");
  if ((s.account.contacts?.length ?? 0) > 0 && cleanContacts.length === 0) flags.push("only-technical-or-role-contacts: do not market to them");
  return { accountId: s.account.id, accountName: s.account.name, templateId: t.id, step, subject: subj.text, body: body.text + footer(p), flags };
}

/** A 5-touch sequence. Each step uses a different angle, so follow-ups don't repeat. */
export const SEQUENCE_STEPS = [
  { day: 0, angle: "trigger", note: "Lead with the signal" },
  { day: 3, angle: "proof", note: "One proof point" },
  { day: 7, angle: "question", note: "A sharp question" },
  { day: 12, angle: "resource", note: "Give something useful" },
  { day: 20, angle: "breakup", note: "Polite close" },
] as const;

export function sequenceFor(s: ScoredAccount, steps: Template[], p: SenderProfile): Draft[] {
  return steps.slice(0, 5).map((t, i) => draftFor(s, [t], p, i + 1));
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

export function toEml(d: Draft, to = ""): string {
  const enc = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${btoa(unescape(encodeURIComponent(s)))}?=`);
  return [
    "X-Unsent: 1",
    `To: ${to}`,
    `Subject: ${enc(d.subject)}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: 8bit",
    "",
    d.body,
  ].join("\r\n");
}
