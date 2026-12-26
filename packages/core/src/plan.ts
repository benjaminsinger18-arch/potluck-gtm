import { templateFrom, fromPlain, type OutreachChannel } from "./outreach";
import type { MatchEntry } from "./match";

/** A sales playbook in the parts Potluck can use. Every part is optional: a playbook rarely has them all. */
export interface Plan {
  profile: Partial<Record<"company" | "product" | "valueProp", string>>;
  icp: Record<string, string>;
  /** Kinds of company to look for. */
  who: string[];
  /** What makes a good customer, in plain words. */
  good: string;
  /** Ranking rules, as the AI gave them. Checked by `readRules` before use. */
  rules: unknown[];
  messages: Partial<Record<OutreachChannel, { subject: string; body: string }>>;
  followUps: string[];
  tone: string;
  /** Companies to leave alone. */
  avoid: MatchEntry[];
  todo: string[];
  objections: { they: string; you: string }[];
}

export const PLAN_ICP = ["pain", "buyer", "user", "size", "regions", "triggers", "disqualifiers"] as const;
export const emptyPlan = (): Plan => ({ profile: {}, icp: {}, who: [], good: "", rules: [], messages: {}, followUps: [], tone: "", avoid: [], todo: [], objections: [] });

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const line = (v: unknown, max = 300) => (Array.isArray(v) ? v.filter((x) => typeof x === "string" || typeof x === "number").join(", ") : typeof v === "string" || typeof v === "number" ? String(v) : "").replace(/\s+/g, " ").trim().replace(new RegExp(`^([\\s\\S]{${max}})[\\s\\S]+$`), (_, x: string) => x.replace(/[\s,;(]+\S*$/, "")); // cut between words
const OURS = /^(?:list:)?(?:first_name|name|hook|product|valueProp|sender|company|pain|facts|why|jobs|city|state|industry)$/;
/** Other tools write {{FirstName}} or {company_name}. Said as "[first name]", they become Potluck's own blanks. */
const tags = (t: string) => t.replace(/\{\{?\s*([A-Za-z][\w .:-]{1,40}?)\s*\}?\}/g, (all, k: string) => (all.startsWith("{{") && OURS.test(k) ? all : `[${k.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_.-]+/g, " ").toLowerCase().replace(/^(?:contact|prospect|lead|account|recipient) (?=first|name|company)/, "")}]`));
const long = (v: unknown, max = 3000) => (typeof v === "string" ? tags(v.trim().slice(0, max)) : "");
const many = (v: unknown, n: number, max = 200) => [...new Set((Array.isArray(v) ? v : typeof v === "string" ? v.split(/\n|;/) : []).map((x) => line(x, max)).filter(Boolean))].slice(0, n);
/** "none", "N/A" and "not stated" are an AI's way of leaving a field out. */
const said = (t: string) => (/^(?:n\/?a|none|unknown|not (?:stated|specified|mentioned|given|provided)|unspecified|null|-+)\.?$/i.test(t) ? "" : t);
/** "What it does" follows the product name in every message: "Acme screens loans." */
const verb = (t: string, product: string) => {
  const s = t.replace(/\.$/, ""), p = product.trim().toLowerCase();
  const rest = p && s.toLowerCase().startsWith(`${p} `) ? s.slice(p.length + 1) : s.replace(/^(?:it|which|that) /i, "");
  return /^[A-Z][a-z]/.test(rest) ? rest[0]!.toLowerCase() + rest.slice(1) : rest;
};
const DOMAIN = /^(?:https?:\/\/)?(?:www\.)?([a-z0-9-]+(?:\.[a-z0-9-]+)+)\/?$/i;

const HOOK = /\{\{hook[^{}]*\}\}/;
/** "Something real about them" is a whole sentence. Put in the middle of another one, it reads broken, so it takes that sentence's place. */
const ownLine = (t: string) => t.split("\n").map((l) => {
  const h = l.match(HOOK)?.[0];
  if (!h || l.trim() === h) return l;
  const [a = "", b = ""] = l.split(h), before = a.replace(/[^.!?,]*$/, (x) => (/^\s*$/.test(x) ? x : "")).replace(/,\s*$/, ","), after = b.replace(/^[^.!?]*[.!?]?\s*/, "");
  return [before.trim(), h, after.trim()].filter(Boolean).join("\n\n");
}).join("\n");
const heading = (t: string) => t.replace(new RegExp(`(?:\\b(?:your|the|their) )?${HOOK.source}`, "g"), "{{name}}");

/** Turns an AI's answer into a plan. Wrong shapes are dropped, one part at a time. Null when nothing usable is left. */
export function readPlan(answer: unknown): Plan | null {
  const o = obj(answer), p = emptyPlan(), icp = obj(o.icp);
  const product = said(line(o.product, 120)), does = said(line(o.what_it_does ?? o.valueProp));
  if (said(line(o.company, 120))) p.profile.company = line(o.company, 120);
  if (product) p.profile.product = product;
  if (does) p.profile.valueProp = verb(does, product);
  for (const k of PLAN_ICP) { const v = said(line(icp[k] ?? o[k], 500)); if (v) p.icp[k] = v; }
  p.who = many(o.who, 8, 60).filter(said); p.good = said(line(o.good_customer, 1000)); p.tone = said(line(o.tone, 300));
  p.rules = Array.isArray(o.rules) ? o.rules.slice(0, 15) : [];
  const m = obj(o.messages), mail = obj(m.email);
  const email = typeof m.email === "string" ? templateFrom(long(m.email)) : { subject: fromPlain(tags(line(mail.subject, 160)), true), body: templateFrom(long(mail.body)).body };
  if (email.body) p.messages.email = { subject: heading(email.subject) || "Question for {{name}}", body: ownLine(email.body) };
  for (const c of ["linkedin", "call"] as const) { const t = templateFrom(long(m[c])).body; if (t) p.messages[c] = { subject: "", body: c === "call" ? t : ownLine(t) }; }
  p.followUps = (Array.isArray(m.follow_ups) ? m.follow_ups : []).map((x) => templateFrom(long(typeof x === "string" ? x : obj(x).body)).body).filter(Boolean).map(ownLine).slice(0, 6);
  p.avoid = many(o.avoid, 200, 120).filter(said).map((x) => { const d = x.match(DOMAIN); return d ? { name: d[1]!.toLowerCase(), domain: d[1]!.toLowerCase() } : { name: x }; });
  p.todo = many(o.todo ?? o.next_steps, 20).filter(said);
  p.objections = (Array.isArray(o.objections) ? o.objections : []).map((x) => ({ they: line(obj(x).they, 160), you: line(obj(x).you, 400) })).filter((x) => x.they && x.you).slice(0, 10);
  return planParts(p).length ? p : null;
}

/** Things an AI likes to make up: past customers, what "most" people say, and news about a company it hasn't seen. */
const PROOF = /\bwe(?:['’]ve| have| just| recently)* (?:helped|worked with|cut|saved|had an?|did this for)\b|\bour (?:[\w-]+ ){0,2}(?:customers?|clients?|sponsors?|members|users|partners)\b|(?<!how )\b(?:most|many|several|a lot of) (?!likely)[a-z]|\b(?:I|we) (?:talk|speak|spoke|talked) (?:to|with)\b|\b(?:saw|noticed|read|heard|see) (?:that )?(?:\{\{name\}\}|you)/i;
/** A playbook an AI wrote from a few answers. A name you never gave is taken out, and a claim you never made is marked to check before anything is sent. */
export function honest(plan: Plan, told: string): Plan {
  const low = told.toLowerCase(), knows = (t: string) => t.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2).every((w) => low.includes(w.replace(/(?:ships?|ings?|als?|ed|e?s)$/, "")));
  const { company, product, valueProp } = plan.profile, made = [company, product].filter((x): x is string => !!x && !knows(x)).sort((a, b) => b.length - a.length);
  const nums = new Set(low.match(/\d[\d.,]*/g) ?? []);
  const check = (t: string) => {
    for (const n of made) t = t.split(n).join("{{company}}");
    return t.split("\n").map((l) => l.replace(/(?:\[verify:[^\]]*\]|[^.!?])+[.!?]*\s*/g, (x) => {
      if (/\[verify:/.test(x)) return x;
      // "A 15-minute call" and "back in Q1" are not claims.
      const odd = (x.replace(/\bQ\d\b/g, "").replace(/\b\d+[ -]?min(?:ute)?s?\b(?=[^.!?]*\b(?:call|chat|meeting|demo|look|screen|next week)\b)/gi, "").match(/\d[\d.,]*\d|\d/g) ?? []).some((n) => !nums.has(n));
      const s = x.trim(); return s && (PROOF.test(s) || (odd && !/\{\{[^}]*$/.test(s))) ? `[verify: ${s.replace(/[[\]]/g, "")}]${x.slice(x.trimEnd().length)}` : x;
    })).join("\n");
  };
  const m = (x: Plan["messages"]["email"]) => x && { subject: check(x.subject), body: check(x.body) };
  return {
    ...plan,
    profile: { ...(company && knows(company) && { company }), ...(product && knows(product) && { product }), ...(valueProp && { valueProp }) },
    messages: { ...(plan.messages.email && { email: m(plan.messages.email) }), ...(plan.messages.linkedin && { linkedin: m(plan.messages.linkedin) }), ...(plan.messages.call && { call: m(plan.messages.call) }) },
    followUps: plan.followUps.map(check), objections: plan.objections.map((x) => ({ ...x, you: check(x.you) })),
  };
}

const UNIT: Record<string, number> = { k: 1e3, thousand: 1e3, m: 1e6, mm: 1e6, million: 1e6, b: 1e9, bn: 1e9, billion: 1e9 };
const WHAT: [RegExp, string][] = [[/^assets/, "total_assets_usd"], [/^(?:branches|offices|locations)/, "offices"], [/^(?:employees|people|staff|headcount|fte)/, "employees"]];
/** Ranking rules straight from a size line like "$250M to $5B in assets, 3 to 40 branches", for when no AI wrote any. */
export function rulesFromSize(size: string): { label: string; field: string; op: "between"; value: [number, number]; points: number }[] {
  const out: ReturnType<typeof rulesFromSize> = [];
  for (const m of size.matchAll(/\$?\s?([\d.,]+)\s?(k|mm?|bn?|thousand|million|billion)?\s*(?:-|–|—|to)\s*\$?\s?([\d.,]+)\s?(k|mm?|bn?|thousand|million|billion)?\b\s*(?:in |of )?(?:total )?([a-z]+)/gi)) {
    const field = WHAT.find(([re]) => re.test(m[5]!.toLowerCase()))?.[1], hi = Number(m[3]!.replace(/,/g, "")) * (UNIT[m[4]?.toLowerCase() ?? ""] ?? 1);
    // "250 to 900M" means millions on both sides.
    const lo = Number(m[1]!.replace(/,/g, "")) * (UNIT[(m[2] ?? (m[4] && Number(m[1]!.replace(/,/g, "")) < Number(m[3]!.replace(/,/g, "")) ? m[4] : "")).toLowerCase()] ?? 1);
    if (field && lo < hi && !out.some((r) => r.field === field)) out.push({ label: m[0].trim(), field, op: "between", value: [lo, hi], points: field === "total_assets_usd" || field === "employees" ? 20 : 10 });
  }
  return out;
}

const FIELD_WORDS: [string, RegExp][] = [
  ["financial-services", /\b(banks?|banking|credit unions?|lend(?:ers?|ing)|loans?|mortgages?|insur(?:ers?|ance)|fdic|ncua)\b/g],
  ["infra-network", /\b(isps?|telecoms?|telcos?|carriers?|data cent(?:er|re)s?|fib(?:er|re)|broadband|transceivers?|network operators?)\b/g],
  ["healthcare", /\b(hospitals?|clinics?|health ?care|physicians?|dent(?:al|ists?)|patients?|nursing homes?|medical practices?)\b/g],
  ["life-sciences", /\b(biotechs?|pharma\w*|clinical trials?|life sciences?|labs?|medical devices?)\b/g],
  ["manufacturing", /\b(manufactur\w+|factor(?:y|ies)|machine shops?|plant managers?|industrial)\b/g],
  ["construction", /\b(construction|contractors?|builders?|real estate|property managers?|developers of property)\b/g],
  ["logistics", /\b(logistics|freight|trucking|warehouses?|shippers?|fleets?)\b/g],
  ["retail-ecommerce", /\b(retail\w*|e-?commerce|shopify|online (?:stores?|shops?)|merchants?)\b/g],
  ["education", /\b(schools?|universit(?:y|ies)|colleges?|districts?|k-?12|students?)\b/g],
  ["energy", /\b(energy|utilit(?:y|ies)|solar|electric co-?ops?|wind farms?)\b/g],
  ["professional-services", /\b(agenc(?:y|ies)|law firms?|accounting firms?|consultanc(?:y|ies)|cpa firms?)\b/g],
  ["hospitality", /\b(hotels?|restaurants?|hospitality|resorts?|bars|cafes?)\b/g],
  ["nonprofits", /\b(non-?profits?|charit(?:y|ies)|foundations?|501\(c\))/g],
];
/** The field a playbook sells to, from who it says to find and who buys. Null unless one is clearly ahead. */
export function fieldOf(p: Plan): string | null {
  const who = p.who.join("\n").toLowerCase(), rest = [p.icp.buyer, p.icp.size, p.icp.pain, p.icp.triggers].filter(Boolean).join("\n").toLowerCase();
  const hits = (re: RegExp, t: string) => t.match(re)?.length ?? 0;
  const [a, b] = FIELD_WORDS.map(([id, re]) => ({ id, n: 3 * hits(re, who) + hits(re, rest) })).sort((x, y) => y.n - x.n);
  return a!.n >= 2 && a!.n > b!.n * 1.5 ? a!.id : null;
}

export type PlanPart = "product" | "buyer" | "who" | "rank" | "email" | "linkedin" | "call" | "follow" | "avoid" | "todo";
/** The parts that hold something, in the order you'd read them. */
export function planParts(p: Plan): PlanPart[] {
  const has: Record<PlanPart, boolean> = {
    product: Object.keys(p.profile).length > 0, buyer: Object.keys(p.icp).length > 0, who: p.who.length > 0, rank: p.rules.length > 0 || rulesFromSize(p.icp.size ?? "").length > 0,
    email: !!p.messages.email, linkedin: !!p.messages.linkedin, call: !!p.messages.call || p.objections.length > 0, follow: p.followUps.length > 0, avoid: p.avoid.length > 0, todo: p.todo.length > 0,
  };
  return (Object.keys(has) as PlanPart[]).filter((k) => has[k]);
}

type Head = keyof Plan["profile"] | (typeof PLAN_ICP)[number] | "sell" | "who" | "good" | "tone" | "avoid" | "todo" | "email" | "subject" | "linkedin" | "call" | "objections" | "follow";
/** The words people head their sections with. The first match wins, so the narrow ones come first. */
const HEADS: [Head, RegExp][] = [
  ["subject", /^(?:email )?subject(?: line)?$/],
  ["avoid", /(?:not|never|don't) (?:to )?(?:contact|call|email|reach)|^(?:avoid|exclu(?:de|sions?)|existing customers|competitors|blacklist)/],
  ["disqualifiers", /^(?:bad|poor|wrong|not a) fits?|^(?:disqualif|red flags?|anti[- ]?(?:icp|persona)|(?:do not|don't) (?:target|sell)|who (?:we )?(?:don't|do not)|not for)/],
  ["follow", /^(?:follow[- ]?ups?|sequence|cadence)/], ["objections", /objections?/],
  ["email", /^(?:(?:the |our )?(?:cold|first|intro|outreach|sample) )?e-?mail(?: template| copy| script| 1| example)?$/], ["linkedin", /^linked ?in/], ["call", /^(?:(?:cold |first |phone |discovery |sales )?calls?(?: script| opener)?|(?:phone|call|discovery)(?: call)? script|talk track|voicemail)$/],
  ["company", /^(?:(?:our|my|the) )?company(?: name)?$/], ["valueProp", /^(?:what (?:it|the product) does|value prop(?:osition)?|one[- ]?liner|(?:elevator )?pitch)$/], ["product", /^(?:(?:our|my|the) )?product(?: name)?$/],
  ["sell", /^(?:what we (?:sell|do|offer)|(?:company )?overview|who we are|about(?: us)?|offer(?:ing)?s?|(?:the )?products?(?: & | and )services?)$/],
  ["pain", /\b(?:pains?|problems?|challenges?)(?: points?)?(?: (?:we|it) solves?)?$/], ["size", /^(?:(?:typical |ideal |target )?(?:company |firm |deal |account )?size|firmographics|headcount|employees)\b/],
  ["buyer", /^(?:who (?:buys|we sell to|to talk to|signs)|(?:economic |target |key |ideal |primary )?(?:buyers?|decision[- ]makers?|personas?|contacts?|titles?)(?: personas?)?|target)$/], ["user", /^(?:(?:daily |end )?users?|champions?)$/],
  ["regions", /^(?:regions?|geo(?:graph(?:y|ies))?|territor(?:y|ies)|locations?|where(?: we sell)?)$/], ["triggers", /\b(?:triggers?|buying signals?|signals?)$|^(?:why now|when they buy|buys now when|signs (?:they|to))/],
  ["who", /^(?:target (?:accounts|companies|market|industries|customers?)|industr(?:y|ies)|segments?|verticals?|kinds? of compan(?:y|ies)|icp|ideal customers?(?: profile)?)$/],
  ["good", /^(?:(?:good|best|great|ideal) (?:fits?|customers?)|qualif\w+(?: criteria| questions)?|must haves?|scoring)$/], ["tone", /^(?:tone|voice|style|tone of voice|how we sound)$/],
  ["todo", /^(?:to[- ]?dos?|(?:your )?next steps?(?: for .*)?|action items?|first (?:week|two weeks|30 days)|this (?:week|month|quarter)|goals?)$/],
];
const MESSAGES = new Set<string>(["email", "linkedin", "call", "follow"]);
const headOf = (s: string): Head | undefined => {
  const h = s.toLowerCase().replace(/[’]/g, "'").replace(/[*_#`"“”]/g, "").replace(/\([^)]*\)?/g, "").replace(/^\s*(?:step |section )?\d+\s*[.):-]?\s*/, "").replace(/\s*[:\-–—]\s*$/, "").replace(/\s+/g, " ").trim();
  return h && h.length < 45 && h.split(" ").length < 7 ? HEADS.find(([, re]) => re.test(h))?.[0] : undefined;
};
/** "We sell full roof replacements. Average job…" as words that can follow a name: "sells full roof replacements". */
const offers = (t: string) => {
  const first = (t.match(/^[\s\S]{12,}?[.!?](?=\s|$)/)?.[0] ?? t).replace(/[.!?]$/, "").trim().slice(0, 200), we = first.match(/^(?:\S+ ){0,4}?we ([a-z]+) (?:and ([a-z]+) )?(.+)$/i), it = first.match(/^(?:[A-Z0-9][\w.&'’-]*|the|our|platform|\(.*?\))(?: (?:[A-Z0-9][\w.&'’-]*|platform|\(.*?\))){0,4},? ((?:is|are|has|helps?|sells?|makes?|builds?|offers?|provides?|delivers?|supplies|runs?|does|gives|automates|replaces|turns|cuts|saves) .+)$/);
  const s = (v: string) => (v === "are" ? "is" : v === "have" ? "has" : /(?:s|sh|ch|x|o)$/.test(v) ? `${v}es` : /[^aeiou]y$/.test(v) ? `${v.slice(0, -1)}ies` : `${v}s`);
  if (we) return `${s(we[1]!.toLowerCase())} ${we[2] ? `and ${s(we[2].toLowerCase())} ` : ""}${we[3]}`;
  if (it) return it[1]!;
  return `offers ${/^[A-Z][a-z]/.test(first) ? first[0]!.toLowerCase() + first.slice(1) : first}`;
};

/** Reads a playbook without any AI, by its headings, tables and "Label: text" lines. Finds less than an AI does, but works offline. */
export function planFromText(text: string): Plan | null {
  const got = new Map<string, string[]>(), rows = text.replace(/\r/g, "").replace(/[ \t]+$/gm, "").split("\n");
  let at = "";
  for (const raw of rows) {
    const l = raw.trim(), bare = l.replace(/^[-*•]\s+/, "").replace(/\*\*/g, ""), cells = /^\|.*\|$/.test(l) ? l.slice(1, -1).split("|").map((c) => c.replace(/\*\*/g, "").trim()) : null;
    if (cells) { // a table: the first column names the part
      if (cells.every((c) => /^:?-*:?$/.test(c))) continue;
      const k = headOf(cells[0]!), rest = cells.slice(1).filter(Boolean).join(" ").replace(/<br\s*\/?>/gi, "\n");
      if (k && rest) { got.set(k, [...(got.get(k) ?? []), ...rest.split("\n")]); at = ""; }
      continue;
    }
    const marked = /^#{1,6} |^\*\*|^\d+[.)]\s/.test(l) || (l.length > 3 && l === l.toUpperCase() && /[A-Z]/.test(l)), solo = headOf(bare), m = solo ? null : bare.match(/^([^:]{2,45}?)\s*:\s*(.*)$/), label = m ? headOf(m[1]!) : undefined, key = solo ?? label;
    if (key === "subject") { if (!got.size) continue; /* the header of an email someone pasted */ got.set(key, [...(got.get(key) ?? []), m?.[2]?.trim() ?? ""]); continue; }
    // Inside a message only a line that is a heading and nothing else ends it: "Company: we help banks" is part of the message.
    if (key && (!MESSAGES.has(at) || solo || marked || MESSAGES.has(key))) { at = key; if (!got.has(key)) got.set(key, []); if (m?.[2]) got.get(key)!.push(m[2].trim()); continue; }
    if (/^#{1,6} /.test(l) && !MESSAGES.has(at)) { at = ""; continue; } // some other section
    if (at && (l || MESSAGES.has(at))) got.get(at)!.push(MESSAGES.has(at) ? l.replace(/^[>]\s?/, "").replace(/\*\*/g, "") : bare);
  }
  const list = (k: Head) => (got.get(k) ?? []).filter((x) => x && !/^-{3,}$/.test(x)), one = (k: Head) => list(k).join(", ").replace(/([.;,!?]), /g, "$1 ");
  const body = (k: Head) => (got.get(k) ?? []).join("\n").replace(/^-{3,}$/gm, "").replace(/^["“]|["”]$/g, "").trim(), split = (k: Head) => list(k).flatMap((x) => x.split(/[,;]/)).map((x) => x.replace(/\([^)]*\)|\.$/g, "").trim()).filter((x) => x && x.split(" ").length < 7);
  if (!got.size) return null;
  const title = rows.map((r) => r.replace(/[*#_]/g, "").trim()).find((r) => /playbook/i.test(r) && r.length < 90) ?? "";
  const named = title.replace(/\b(?:the|our)?\s*(?:[A-Z][a-z]+ )?(?:sales|gtm|go-to-market)?\s*playbook\b/i, "").replace(/^[\s:–—-]+|[\s:–—-]+$/g, ""), company = one("company") || (named.split(" ").length < 6 && !/^v?[\d.\s]+$|^(?:sales|customer|hr|support)\b/i.test(named) ? named.replace(/\s+v?\d[\d.]*$/, "") : ""), sell = one("sell");
  const said: { they: string; you: string }[] = [];
  let ask = "";
  for (const x of list("objections")) {
    const t = x.replace(/^\d+[.)]\s*/, ""), pair = t.match(/^["“]([^"”]{3,140})["”]\s*(?::|->|→|–|—|-)?\s*(.{4,})$/) ?? t.match(/^([^:"“→]{3,140}?)\s*(?::|->|→|–|—)\s*(.{4,})$/), k = pair?.[1]?.trim().toLowerCase();
    if (pair && k === "objection") ask = pair[2]!; else if (pair && k && /^(?:response|answer|reply|you|say)$/.test(k)) { if (ask) said.push({ they: ask, you: pair[2]! }); ask = ""; } else if (pair) { said.push({ they: pair[1]!, you: pair[2]! }); ask = ""; } else if (ask) { said.push({ they: ask, you: t }); ask = ""; } else ask = t;
  }
  const clean = (t: string) => t.replace(/^["“]|["”]$/g, "").trim();
  const mail = body("email").replace(/^subject:.*\n+/i, "");
  return readPlan({
    company, product: one("product") || (sell && company), what_it_does: one("valueProp") || (sell && offers(sell)), icp: Object.fromEntries(PLAN_ICP.map((k) => [k, one(k)])),
    who: split("who"), good_customer: one("good"), tone: one("tone"), avoid: split("avoid"), todo: list("todo").map((x) => x.replace(/^\d+[.)]\s*/, "")),
    objections: said.map((x) => ({ they: clean(x.they), you: clean(x.you) })),
    messages: { ...(mail ? { email: { subject: list("subject")[0] ?? body("email").match(/^subject:\s*(.+)$/im)?.[1] ?? "", body: mail } } : {}), linkedin: body("linkedin"), call: body("call"), follow_ups: body("follow").split(/\n\s*\n(?=(?:hi|hey|hello)\b)|\n(?=\d+[.)]|(?:day|email|step|touch|follow[- ]?up) ?\d)/i).filter((x) => x.trim().length > 20) },
  });
}
