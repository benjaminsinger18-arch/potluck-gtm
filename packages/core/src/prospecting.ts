import { distinctive, hostOf, norm, rootDomain, validDomain } from "./match";
import { stateByCode, stateByName } from "./regions";
import type { Account, FieldValue, ScoringConfig } from "./types";

/** PeeringDB's network types, as kinds of customer. */
const NETS: Record<string, string> = {
  "Cable/DSL/ISP": "Internet providers", NSP: "Network carriers", Content: "Cloud and hosting companies", Enterprise: "Enterprises with their own network",
  "Educational/Research": "Universities", Government: "Local government networks", "Data center": "Data centers",
};
/** "JASON REED" and "RIVERVIEW" read better as names. Short ones like "NYC" stay. */
const calm = (t: string) => (t.length > 3 && t === t.toUpperCase() ? t.toLowerCase().replace(/(^|[\s'-])\p{L}/gu, (c) => c.toUpperCase()) : t);
const line = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u3010\[][^\u3011\]]*\u2020[^\u3011\]]*[\u3011\]]/g, "").replace(/\s+/g, " ").trim().slice(0, max) : "");
const rows = (answer: unknown, key: string): Record<string, unknown>[] => {
  const l = Array.isArray(answer) ? answer : (answer as Record<string, unknown> | null)?.[key];
  return Array.isArray(l) ? l.filter((x): x is Record<string, unknown> => !!x && typeof x === "object") : [];
};

/** The kinds of customer your own data points to: the types your rules reward, then what your companies mostly are. Worked out here; nothing is sent. */
export function customerTypes(accounts: Account[], config: ScoringConfig, max = 8): string[] {
  const out = new Map<string, string>();
  const add = (v: unknown) => { const t = line(v, 60); if (t && !out.has(t.toLowerCase())) out.set(t.toLowerCase(), t); };
  for (const r of [...config.rules].sort((a, b) => b.points - a.points)) if (r.field === "segment" && r.points > 0 && r.enabled !== false) for (const v of Array.isArray(r.value) ? r.value : [r.value]) add(v);
  const n = new Map<string, number>();
  for (const a of accounts) {
    const t = a.fields.segment || NETS[String(a.fields.net_type ?? "")] || a.fields.industry;
    if (t) n.set(String(t), (n.get(String(t)) ?? 0) + 1);
  }
  for (const [t, c] of [...n].sort((a, b) => b[1] - a[1])) if (c > 1) add(t.replace(/^\p{L}/u, (x) => x.toUpperCase()));
  return [...out.values()].slice(0, max);
}
export const typeOf = (a: Account): string => String(a.fields.segment || NETS[String(a.fields.net_type ?? "")] || a.fields.industry || "");

export interface CustomerType { label: string; words: string[] }
/** Cut between words: half a word finds nothing. */
const whole = (s: string, max: number) => (s.length <= max ? s : s.slice(0, max + 1).replace(/\s+\S*$/, "").slice(0, max));
/** Kinds of customer from an AI's answer, each with the words the news uses for them. */
export function readTypes(answer: unknown, max = 8): CustomerType[] {
  return rows(answer, "types").flatMap((r) => {
    const label = line(r.label, 60), words = (Array.isArray(r.words) ? r.words : []).map((w) => whole(line(w, 200), 40).replace(/["()]/g, "")).filter((w) => w.length > 3).slice(0, 4);
    return label ? [{ label, words }] : [];
  }).slice(0, max);
}

/** Search words for kinds of company, by row number. */
export function readWords(answer: unknown, n: number): string[][] {
  const by = new Map(rows(answer, "types").map((r) => [Number(r.n), readTypes([{ ...r, label: "x" }])[0]?.words ?? []]));
  return Array.from({ length: n }, (_, i) => by.get(i + 1) ?? []);
}

/** Not a company's own website. */
const ELSEWHERE = /(^|\.)(linkedin|facebook|instagram|youtube|wikipedia|crunchbase|zoominfo|bloomberg|yelp|google|x|twitter|glassdoor|indeed|prnewswire|businesswire|globenewswire|cbinsights|github|medium|reddit|apollo|dnb|pitchbook|example)\.(com|org|net|io)$/;
const site = (v: unknown) => { const d = validDomain(line(v, 200)); return d && !ELSEWHERE.test(d) ? d : ""; };
const base = (name: string, domain: string, type: string, how: string): Account => ({ id: domain, name, domain, fields: { segment: type, found_in: how }, updatedAt: new Date().toISOString() });

/**
 * Companies from a chat app's answer. Only the name, website, place and kind are kept: models make up "recent news"
 * and headcounts, so those come from places that can be checked.
 */
export function readFound(answer: unknown, types: string[]): Account[] {
  const seen = new Set<string>();
  return rows(answer, "companies").flatMap((r) => {
    const name = line(r.name, 100), domain = site(r.website);
    if (!name || !domain || seen.has(domain)) return [];
    seen.add(domain);
    const said = line(r.type, 60).toLowerCase(), a = base(name, domain, types.find((t) => t.toLowerCase() === said) ?? types[0] ?? "", "Web search");
    const city = line(r.city, 60), state = (stateByCode(line(r.state, 40)) ?? stateByName(line(r.state, 40)))?.code;
    return [{ ...a, fields: { ...a.fields, ...(city ? { city } : {}), ...(state ? { state } : {}) } }];
  });
}

export interface Result { title: string; site: string }
/** News, directories and the like: never a prospect, so not worth asking about. */
const LISTS = /(^|\.)(clutch|goodfirms|upcity|expertise|thumbtack|houzz|bbb|mapquest|yellowpages|manta|avnetwork|crn|inc|forbes|reuters|cnbc|cnn|nytimes|wsj|amazon|ebay|alibaba|thomasnet|g2|capterra|trustpilot|tracxn|craft|owler|rocketreach|leadiq|lusha|datanyze|revenuebase|ziprecruiter|monster|simplyhired|quora|slideshare|scribd|issuu|procore|themanifest|designrush|f6s|wellfound|ensun|inven|exa|findalternatives|builtin)\.(com|co|org|net|io|ai)$|\.(gov|edu|mil)$/;
/** The links in what an AI's web search brought back: "【0†Acme AV | Dallas†www.acme.com】". One per website. */
export function readResults(pages: string): Result[] {
  const seen = new Set<string>();
  return [...pages.replace(/\\n/g, "\n").replace(/\n\s*L\d+: ?/g, " ").matchAll(/\u3010\d+\u2020([^\u3010\u3011]*)\u2020([a-z0-9.-]+\.[a-z]{2,})\u3011/gi)].flatMap(([, t, h]) => {
    const d = validDomain(h);
    if (!d || seen.has(d) || ELSEWHERE.test(d) || LISTS.test(d)) return [];
    seen.add(d);
    return [{ title: (t ?? "").replace(/\\+/g, "").replace(/\s+/g, " ").trim(), site: d }];
  });
}
const squash = (t: string) => norm(t).replace(/ /g, "");
const labelOf = (domain: string) => (rootDomain(domain).split(".")[0] ?? "").replace(/-/g, "");
/** A company's name out of a page title: the part that matches the address. "Home | Acme AV" at acmeav.com gives "Acme AV". */
export function nameFrom(title: string, domain: string): string {
  const label = labelOf(domain), part = title.split(/\s*[|\u2022\u00b7:\u2013\u2014]\s*|\s-\s/).map((p) => p.replace(/^(?:about|welcome to|contact)\s+/i, "").trim()).find((p) => { const q = squash(p); return q.length > 2 && p.length < 50 && (label.includes(q) || q.includes(label) || label.startsWith(norm(p).split(" ").map((w) => w[0]).join("").padEnd(3, "~"))); });
  return part || (rootDomain(domain).split(".")[0] ?? "").split("-").map((w) => w.replace(/^./, (c) => c.toUpperCase())).join(" ");
}
/** The results an AI marked as the right kind of company. The website is the result's own, never the AI's. */
export function pickResults(answer: unknown, results: Result[], type: string): Account[] {
  const seen = new Set<string>();
  return rows(answer, "companies").flatMap((r) => {
    const x = results[Number(r.n) - 1] ?? results.find((y) => y.site === validDomain(line(r.website ?? r.site, 200))), full = line(r.name, 60), inner = full.match(/\(([^)]+)\)/)?.[1] ?? "", said = inner && !labelOf(x?.site ?? "").includes(squash(full.replace(/\(.*\)/, "")) || "-") && labelOf(x?.site ?? "").includes(squash(inner)) ? inner : full.replace(/\s*\(.*\)/, "");
    if (!x || seen.has(x.site)) return [];
    seen.add(x.site);
    // A name the result doesn't back up is replaced by the one in its title or address.
    const q = squash(said), name = q && (squash(x.title).includes(q) || labelOf(x.site).includes(q)) && !/^(?:home|about|contact)\b/i.test(said) ? said : nameFrom(x.title, x.site);
    return [base(name, x.site, type, "Web search")];
  });
}

export interface Story { title: string; url: string; date: string }
/** Companies an AI picked out of real headlines. The reason to buy is the headline itself, with its date and link. */
export function readStories(answer: unknown, stories: Story[], type: string): Account[] {
  const seen = new Set<string>();
  return rows(answer, "companies").flatMap((r) => {
    const s = stories[Number(r.n) - 1], name = line(r.name, 100), domain = site(r.website);
    // The headline has to name the company.
    const words = distinctive(norm(name));
    if (!s || !domain || seen.has(domain) || !(words.length ? words : norm(name).split(" ")).some((w) => w && ` ${norm(s.title)} `.includes(` ${w} `))) return [];
    seen.add(domain);
    const a = base(name, domain, type, "News");
    return [{ ...a, fields: { ...a.fields, trigger: s.title, trigger_date: s.date, source: s.url } }];
  });
}

/** What a company's own website says. */
export interface CompanySite { title: string; text: string; people: string; about?: string; phone?: string; linkedin?: string; careers?: string; hiring?: boolean }

/** True when the website is about this company: it uses its name, or the address is made of it. */
export function sameCompany(name: string, domain: string, s: CompanySite): boolean {
  const n = norm(name), words = distinctive(n), body = ` ${norm(`${s.title} ${s.about ?? ""} ${s.text}`)} `;
  if (n && body.includes(` ${n} `)) return true;
  const label = (rootDomain(domain).split(".")[0] ?? "").replace(/-/g, "");
  const initials = n.split(" ").map((w) => w[0]).join("");
  const inAddress = words.some((w) => w.length > 3 && label.includes(w)) || (initials.length > 2 && label.startsWith(initials));
  return words.length ? words.every((w) => body.includes(` ${w} `)) || (inAddress && words.some((w) => body.includes(` ${w} `))) : inAddress;
}

/** For sale, parked or empty. */
export const parked = (s: CompanySite) => s.text.length < 200 || /\b(domain (?:is|may be) for sale|buy this domain|this domain (?:has expired|is parked)|website coming soon)\b/i.test(`${s.title} ${s.text.slice(0, 2000)}`);

/** Adds what the website says. */
export function fromSite(a: Account, s: CompanySite): Account {
  const put: Record<string, FieldValue> = { about: s.about, phone: s.phone, ...(s.phone && !a.fields.phone ? { phone_for: "Company number" } : {}), linkedin: s.linkedin, careers_page: s.careers, ...(s.hiring ? { site_hiring: true } : {}) };
  return { ...a, fields: { ...a.fields, ...Object.fromEntries(Object.entries(put).filter(([k, v]) => v && !a.fields[k])), site_checked: true } };
}

const near = (text: string, a: string, b: string) => {
  const t = text.toLowerCase(), x = a.toLowerCase(), y = b.toLowerCase();
  for (let i = t.indexOf(x); i >= 0; i = t.indexOf(x, i + 1)) { const j = t.indexOf(y, Math.max(0, i - 160)); if (j >= 0 && j <= i + x.length + 160) return true; }
  return false;
};
/** An AI now and then clips a title: "perintendent" becomes "Superintendent" again, as the site has it. */
const unclip = (text: string, t: string) => { const i = text.toLowerCase().indexOf(t.toLowerCase()); return i > 0 ? (text.slice(0, i).match(/\p{L}*$/u)?.[0] ?? "") + t : t; };
/** An AI's reading of the websites. A person counts only when the name and title stand next to each other on the site. */
export function applyChecks(batch: { account: Account; site: CompanySite }[], answer: unknown): Account[] {
  const by = new Map(rows(answer, "companies").map((r) => [Number(r.n), r]));
  return batch.flatMap(({ account: a, site: s }, i) => {
    const r = by.get(i + 1);
    if (!r) return [a];
    const need = line(r.need, 10).toLowerCase();
    if (r.fits === false || /^no$/i.test(line(r.fits, 5)) || need === "low") return [];
    const f: Account["fields"] = { ...a.fields, ...(need === "high" || need === "medium" ? { need } : {}) };
    const named = line(r.name, 60), name = named && ` ${norm(`${s.title} ${s.about ?? ""} ${s.text}`)} `.includes(` ${norm(named)} `) && sameCompany(named, a.domain!, s) ? named : a.name;
    const who = line(r.contact, 60).replace(/(?:,\s*[A-Z][\w.&-]{0,7}\.?)+$/, ""), title = line(r.title, 80), said = line(r.city, 60), inCity = stateByName(said), town = !inCity || said.toLowerCase() === "new york", city = town ? said : "", state = (stateByCode(line(r.state, 40)) ?? stateByName(line(r.state, 40)) ?? (town ? undefined : inCity))?.code;
    if (!f.contact && /^\p{Lu}[\p{L}.'-]+(?: \p{Lu}[\p{L}.'-]*){1,3}$/u.test(who) && title && near(s.people, who, title)) { f.contact = calm(who); f.contact_title = calm(unclip(s.people, title)); f.contact_source = `https://${a.domain}`; }
    if (!f.city && city && s.text.toLowerCase().includes(city.toLowerCase())) { f.city = calm(city); if (state) f.state = state; }
    else if (!f.state && !town && state) f.state = state;
    return [{ ...a, name, fields: f }];
  });
}

/** How much of a found company holds up, 0 to 4: its website, a clear need, a dated reason, a named person. */
export function proof(a: Account): Account {
  const f = a.fields, strength = [f.site_checked, f.need === "high", f.trigger && hostOf(String(f.source ?? "")), f.contact].filter(Boolean).length;
  return { ...a, fields: { ...f, strength } };
}
