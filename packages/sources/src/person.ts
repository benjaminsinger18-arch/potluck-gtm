import { personPrompt, readJson } from "@potluck/ai";
import { applyLookup, rootDomain, sayName, stateByCode, type Account } from "@potluck/core";
import { profileOf } from "./bridge";
import type { MarketAi } from "./market-run";
import { isName } from "./people";

export interface WebPerson { name: string; title: string; linkedin?: string }
const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const flat = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\\n|\n\s*L\d+:/g, " ").replace(/[^a-z0-9]+/g, " ");

/** What tells this company from one with the same name somewhere else: its town, state and web address. */
const marksOf = (a?: Pick<Account, "domain" | "fields">) => [flat(String(a?.fields.city ?? "")).trim(), flat(stateByCode(String(a?.fields.state ?? ""))?.name ?? "").trim(), flat(rootDomain(a?.domain) ?? "").trim()].filter((x) => x.length > 3);
/** The text around each place something is named. */
const around = (all: string, what: string, before = 300, after = 500) => { const out: string[] = []; for (let i = what ? all.indexOf(what) : -1; i >= 0; i = all.indexOf(what, i + 1)) out.push(all.slice(Math.max(0, i - before), i + what.length + after)); return out; };

/**
 * The person an AI read out of its web search. They count only when the search results themselves name them close to the company:
 * an AI can make a person up, or pick one who works somewhere else.
 */
export function readPerson(answer: unknown, pages: string, company: string, a?: Pick<Account, "domain" | "fields">): WebPerson | null {
  const r = (Array.isArray(answer) ? answer[0] : answer) as Record<string, unknown> | null, name = text(r?.name, 60), title = text(r?.title, 80);
  if (!name || !title || !isName(name) || /\b(?:former|retired|ex)\b/i.test(title)) return null;
  const all = flat(pages), who = flat(name).trim(), at = flat(company).trim(), near = around(all, who);
  const job = flat(title).split(" ").filter((w) => w.length > 3);
  if (!at || !near.some((t) => t.includes(at) && (!job.length || job.some((w) => t.includes(w))))) return null;
  // Many towns have a Farmers & Merchants Bank: something has to say it is this one.
  const marks = marksOf(a);
  // With no town to go by, their web address anywhere in the results will do: a profile rarely prints it.
  const town = !!(a?.fields.city || a?.fields.state);
  if (marks.length && !(town ? near.some((t) => t.includes(at) && marks.some((m) => t.includes(m))) : marks.some((m) => all.includes(m)))) return null;
  const linkedin = profileOf(pages.replace(/https?:\/\/linkedin\.com/gi, "https://www.linkedin.com"), name);
  return { name, title, ...(linkedin ? { linkedin } : {}) };
}

export interface WebCompany { person: WebPerson | null; website?: string; employees?: number; industry?: string }
/** The basics, each only when the search results show it. */
export function readBasics(answer: unknown, pages: string, company: string, a?: Pick<Account, "domain" | "fields">): Omit<WebCompany, "person"> {
  const r = (Array.isArray(answer) ? answer[0] : answer) as Record<string, unknown> | null, all = pages.toLowerCase();
  if (!r || !flat(pages).includes(flat(company).trim())) return {};
  const website = rootDomain(text(r.website, 200)), staff = Number(String(r.employees ?? "").replace(/[,\s]/g, "").match(/\d+/)?.[0] ?? 0), industry = text(r.industry, 40).toLowerCase();
  const says = (n: number) => new RegExp(`(?<![\\d,.])(?:${n}|${n.toLocaleString("en-US")})(?![\\d,]*\\d)[^.]{0,40}(?:employee|staff|people|team)|(?:employee|staff|size)[^.]{0,40}(?<![\\d,.])(?:${n}|${n.toLocaleString("en-US")})(?!\\d)`, "i").test(all);
  const marks = marksOf(a), site = !!website && all.includes(website) && !ELSEWHERE.test(website), own = rootDomain(a?.domain);
  // Another bank with the same name has a website and a staff too.
  if (own ? website !== own && !all.includes(own) : marks.length > 0 && !(site && around(flat(pages), flat(website).trim(), 300, 300).some((t) => marks.some((m) => t.includes(m))))) return {};
  return { ...(site ? { website } : {}), ...(staff > 0 && staff < 5e6 && says(staff) ? { employees: staff } : {}), ...(industry && industry.length > 2 && !/unknown|n\/a|2 words/.test(industry) ? { industry } : {}) };
}
const ELSEWHERE = /(?:^|\.)(?:linkedin|facebook|zoominfo|wikipedia|yelp|bloomberg|crunchbase|dnb|indeed|glassdoor|growjo|rocketreach|apollo|signalhire|wiza)\./;

/** Asks the AI's web search about one company. Null when the AI can't search; throws when it couldn't right now. */
export async function searchCompany(a: Account, buyer: string, ai: Pick<MarketAi, "search">): Promise<WebCompany | null> {
  if (!ai.search) return null;
  const place = [a.fields.city, a.fields.state].filter(Boolean).join(", "), company = sayName(a.name).replace(/^the\s+/i, "");
  const r = await ai.search(personPrompt({ company, place, buyer })), pages = r.pages ?? "";
  let said: unknown = null; try { said = readJson(r.text); } catch { /* no answer to read */ }
  return { person: readPerson(said, pages, company, a), ...readBasics(said, pages, company, a) };
}

/** Fills blanks only, and marks the company as searched so it isn't asked about twice. */
export function withWeb(a: Account, w: WebCompany, today: string): Account {
  const b = applyLookup([a], [{ n: 1, website: w.website, employees: w.employees, industry: w.industry }], today)?.accounts[0] ?? a, fields: Account["fields"] = { ...b.fields, contact_web: today }, p = w.person;
  if (p && !fields.contact) Object.assign(fields, { contact: p.name, contact_title: p.title, contact_source: "Web search", _src_contact: "ai", ...(p.linkedin ? { contact_linkedin: p.linkedin } : {}) });
  return { ...b, fields };
}
