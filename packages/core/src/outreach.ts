import type { Account, ScoredAccount } from "./types";
import type { Template } from "./drafts";

/** The three ways to reach out. Each has its own templates and its own drafts. */
export type OutreachChannel = "email" | "linkedin" | "call";
export const CHANNELS: { id: OutreachChannel; label: string }[] = [{ id: "email", label: "Email" }, { id: "linkedin", label: "LinkedIn" }, { id: "call", label: "Call" }];
/** Drafts made before there were three are emails. */
export const channelOf = (d: { channel?: OutreachChannel }): OutreachChannel => d.channel ?? "email";

const text = (a: Account, k: string) => { const v = a.fields[k]; return typeof v === "string" ? v.trim() : ""; };
const num = (a: Account, k: string) => { const v = a.fields[k]; const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN; return Number.isFinite(n) ? n : undefined; };
const list = (a: Account, k: string) => (a.lists?.[k] ?? []).filter((x) => typeof x === "string" && x.trim());
const money = (n: number) => (n >= 1e9 ? `$${(n / 1e9).toFixed(1).replace(/\.0$/, "")}B` : n >= 1e6 ? `$${Math.round(n / 1e6)}M` : `$${Math.round(n).toLocaleString("en-US")}`);
const stop = (t: string) => (/[.!?]$/.test(t) ? t : `${t}.`);

/** "Moved to a new core system" on its own reads like a note. As an opener it needs to say who. */
const told = (t: string) => (/^(?:Moved|Opened|Won|Bought|Merged|Launched|Raised|Hired|Closed|Signed|Acquired|Added|Announced|Expanded|Switched|Joined|Grew|Started|Named|Got|Received|Sold|Built|Began|Became)\b/.test(t) ? `Saw {{name}} ${t.charAt(0).toLowerCase()}${t.slice(1)}` : t);

/** What is known about a company, in plain sentences, strongest reason to write first. `hook` is how you would open with it. */
export function factsOf(a: Account): { fact: string; hook?: string }[] {
  const out: { fact: string; hook?: string }[] = [], add = (fact: string, hook?: string) => out.push(hook ? { fact, hook } : { fact });
  const why = text(a, "trigger");
  if (why) add(why, stop(told(why)));
  const merged = num(a, "months_since_merger"), loans = num(a, "loan_growth_pct"), deposits = num(a, "deposit_growth_pct"), share = num(a, "business_loan_share_pct");
  if (merged !== undefined && merged >= 0 && merged <= 24) add(`Merged${text(a, "acquired") ? ` with ${text(a, "acquired")}` : ""} ${merged < 1 ? "this month" : `${Math.round(merged)} month${Math.round(merged) === 1 ? "" : "s"} ago`}`, text(a, "acquired") ? `Saw {{name}} merged with ${text(a, "acquired")}.` : `Saw {{name}} went through a merger recently.`);
  if (loans !== undefined && loans >= 5) add(`Loans grew ${Math.round(loans)}% in a year`, `Saw {{name}} grew loans ${Math.round(loans)}% in the last year.`);
  if (deposits !== undefined && deposits >= 8) add(`Deposits grew ${Math.round(deposits)}% in a year`, `Saw {{name}} grew deposits ${Math.round(deposits)}% in the last year.`);
  const branch = list(a, "new_branches")[0]?.replace(/ \(.*$/, "");
  if (branch) add(`Opened a branch in ${branch}`, `Saw {{name}} opened a branch in ${branch}.`);
  const jobs = list(a, "jobs");
  if (jobs.length) add(`Hiring: ${jobs.slice(0, 3).join(", ")}`, `Saw {{name}} is hiring for ${jobs.slice(0, 2).join(" and ")}.`);
  if (share !== undefined && share >= 50) add(`${Math.round(share)}% of its lending is to businesses`, `Saw most of {{name}}'s lending goes to businesses.`);
  for (const n of list(a, "news").slice(0, 2)) add(`News: ${n}`, `Saw your news: "${n.replace(/["“”]/g, "").replace(/[.\s]+$/, "")}."`);
  for (const n of list(a, "headlines").slice(0, 2)) add(`Headline: ${n}`);
  const rating = num(a, "app_rating"), ratings = num(a, "app_ratings"), fed = num(a, "fed_contracts_usd"), trials = num(a, "trials_active");
  if (rating && ratings && ratings >= 20) add(`iPhone app rated ${rating} by ${ratings.toLocaleString("en-US")} people`);
  if (fed && fed >= 10_000) add(`${money(fed)} in federal contracts in two years`, `Saw {{name}} works with ${list(a, "agencies")[0] ? `the ${list(a, "agencies")[0]}` : "the federal government"}.`);
  if (trials) add(`${trials} clinical trial${trials === 1 ? "" : "s"} running`);
  if (!jobs.length && a.fields.site_hiring === true) add("Hiring now", "Saw {{name}} is hiring.");
  const assets = num(a, "total_assets_usd"), offices = num(a, "offices"), staff = num(a, "employees");
  if (assets) add(`${money(assets)} in assets`);
  if (offices) add(`${offices} branch${offices === 1 ? "" : "es"}`);
  if (staff) add(`${staff.toLocaleString("en-US")} employees`);
  const change = text(a, "bank_change"), about = text(a, "about"), place = [text(a, "city"), text(a, "state")].filter(Boolean).join(", "), tools = list(a, "tech");
  if (change) add(change);
  if (place) add(`Based in ${place}`);
  if (tools.length) add(`Uses ${tools.slice(0, 3).join(", ")}`);
  if (about) add(about);
  return out;
}

/** The best true thing to open with, or "" when nothing is known yet. Open jobs have their own email, so they only count here for the other channels. */
export function hookFor(a: Account, channel: OutreachChannel = "email"): string {
  const said = a.fields._opener; // a change you picked on Changes
  if (typeof said === "string" && said) return said;
  return factsOf(a).find((f) => f.hook && !(channel === "email" && f.fact.startsWith("Hiring:")))?.hook?.replace(/\{\{name\}\}/g, a.name) ?? "";
}

/** A question that follows from the opening fact, so the email doesn't jump from the news to the pitch. It only asks; it claims nothing. */
const ASKS: [RegExp, string][] = [
  [/\b(?:merged|acquired|bought)\b/i, "Are both teams working the same way yet?"], [/\bgrew (?:loans|deposits)\b/i, "Is the team keeping up with the extra work?"],
  [/\bgrew from\b/i, "Is everyone working the same way yet?"], [/\b(?:branch|branches|locations?|office)\b/i, "Is the new team up to speed yet?"],
  [/\b(?:hiring|new opening)\b/i, "Is the team stretched until they start?"], [/\blending goes to businesses\b/i, "How much paperwork is that for the team?"], [/\bworks with\b/i, "How much of the team's week does that take?"],
];
export const askFor = (hook: string) => (hook ? ASKS.find(([re]) => re.test(hook))?.[1] ?? "How is that going so far?" : "");

export const factsText = (s: ScoredAccount) => {
  const phone = text(s.account, "phone"), who = [text(s.account, "contact"), text(s.account, "contact_title")].filter(Boolean).join(", ");
  return [who, phone, ...factsOf(s.account).map((f) => f.fact).slice(0, 5)].filter(Boolean).map((l) => `- ${l}`).join("\n");
};

/** Works for any seller. Potluck fills in the blanks for each company. */
export const PERSONAL_EMAIL: Template = {
  id: "personal", label: "Something real about them", when: { hook: true },
  subject: "Question for {{name}}",
  body: "Hi {{first_name | there}},\n\n{{hook}} {{ask | }}\n\nI ask because {{product}} {{valueProp}}.\n\nWorth 15 minutes to see if it fits {{name}}?",
};
/** How it read before v0.1.24. Workspaces that never changed it get the new one. */
const OLD_PERSONAL = "Hi {{first_name | there}},\n\n{{hook}}\n\n{{product}} {{valueProp}}.\n\nHow does {{name}} handle that today?";
const HOOK = "{{hook | [verify: something real about them]}}";
export const LINKEDIN: Template[] = [
  { id: "li1", label: "First message", subject: "", body: `Hi {{first_name | there}}, thanks for connecting.\n\n${HOOK}\n\nI work on {{product}}. It {{valueProp}}.\n\nHow does {{name}} handle that today?` },
  { id: "li2", label: "Follow-up", subject: "", body: "Hi {{first_name | there}}, any thoughts on this?\n\nHappy to show you {{product}} in 10 minutes. If it's not for you, just say so." },
];
export const CALL: Template[] = [
  { id: "call", label: "Call script", subject: "", body: `Know first
{{facts | - nothing yet, press Find info}}

Open
Hi {{first_name | there}}, it's {{sender}} from {{company}}. Got 30 seconds?

Why you
${HOOK} {{product}} {{valueProp}}.

Ask
How do you handle that today?
What's the worst part of it?

If they say
Busy: "When's better, tomorrow morning or afternoon?"
Send an email: "Sure. What should I put in it so it's worth reading?"
We have something: "What would you change about it?"
Not interested: "Fair. Is it the timing or the idea?"

Close
Can I show you in 15 minutes this week?

Voicemail
Hi {{first_name | there}}, {{sender}} from {{company}}. ${HOOK} I have an idea on that. I'll send a short email too.` },
];

/** Older workspaces still have the first three email templates only. */
export function withPersonal(templates: Template[]): Template[] {
  return templates.map((t) => t.id).join() === "hiring,stack,default" ? [PERSONAL_EMAIL, ...templates] : templates.map((t) => (t.id === "personal" && t.body === OLD_PERSONAL ? { ...t, body: PERSONAL_EMAIL.body } : t));
}

const BLANKS: [RegExp, string][] = [
  [/^(?:their |the )?first ?name$/, "{{first_name | there}}"], [/^(?:their |the )?(?:company|bank|business)(?: ?name)?$/, "{{name}}"],
  [/^(?:something|an?|one)? ?(?:real|true|specific|personal|interesting)? ?(?:detail|fact|thing)?s?(?: (?:about|on) (?:them|it|(?:the|this|their) company))?$|^(?:hook|reason to write|reason|why now|why them)$/, HOOK],
  [/^an? question about it$/, "{{ask | }}"],
  [/^(?:my|your|our|the) product(?: name)?$|^product$/, "{{product}}"], [/^what (?:it|we|my product|our product|the product) do(?:es)?$/, "{{valueProp}}"],
  [/^(?:my|your|sender'?s?) ?name$/, "{{sender}}"], [/^(?:my|your|our) company(?: name)?$/, "{{company}}"],
  [/^(?:their )?(?:open )?jobs$/, "{{list:jobs | [verify: open jobs]}}"], [/^(?:their )?(city|state|industry)$/, "{{$1}}"], [/^(?:the |their )?(?:problem|pain)$/, "{{pain | [verify: the problem you fix]}}"], [/^(?:the |their )?facts$/, "{{facts | - nothing yet, press Find info}}"],
];
/** "[first name]" typed in plain words becomes a blank Potluck fills in. Anything it doesn't know stays marked for you. */
export function fromPlain(t: string, strict = false): string {
  return t.replace(/\{\{[^{}]*\}\}|\[(?!verify|hypothesis)([^\]\n[]{2,60})\]/gi, (whole, word?: string) => {
    if (!word) return whole;
    const w = word.trim().toLowerCase().replace(/[’]/g, "'"), hit = BLANKS.find(([re]) => re.test(w));
    return hit ? hit[1].replace("$1", w.replace(/^their /, "")) : strict ? `[verify: ${word.trim()}]` : whole;
  });
}
/** Tidies a template an AI wrote and turns its blanks into Potluck's. */
export function templateFrom(answer: string): { subject: string; body: string } {
  const clean = fromPlain(answer.replace(/^```\w*\n?|```$/gm, "").replace(/`/g, "").trim(), true).split(HOOK + ".").join(HOOK)
    // The fact already starts with "Saw", and an email is signed later.
    .replace(/\b(?:I |we )?(?:just )?(?:saw|noticed|see)(?: that)?:? (?=\{\{hook)/gi, "");
  const m = clean.match(/^\**subject:\**[ \t]*(.+)\n+([\s\S]*)$/i);
  // The opening fact is a whole sentence, too long for a subject line.
  return m ? { subject: m[1]!.split(HOOK).join("Question for {{name}}").trim(), body: m[2]!.trim().replace(/(?:\n+(?:best|thanks|cheers|regards)?,?[ \t]*(?:\{\{(?:sender|company)\}\}[ ,]*)*)+$/i, "") } : { subject: "", body: clean };
}
/** The same text the other way, for showing a template to an AI. */
export function toPlain(t: string): string {
  const say: Record<string, string> = { first_name: "first name", name: "company", hook: "something real about them", ask: "a question about it", product: "my product", valueProp: "what it does", sender: "my name", company: "my company", pain: "the problem", facts: "the facts", why: "reason to write", "list:jobs": "open jobs" };
  return t.replace(/\{\{([^{}|]*)(?:\|(?:[^{}]*))?\}\}/g, (_, k: string) => `[${say[k.trim()] ?? k.trim().replace(/^list:/, "").replace(/_/g, " ")}]`);
}
