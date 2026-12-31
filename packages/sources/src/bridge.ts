import { formFor } from "./forms";
import { norm, rootDomain, type Account } from "@potluck/core";
import type { Source, SourceResult } from "./types";
import { ownFile } from "./own-file";
import { cachedJson } from "./types";
import { cleanPhone } from "./discover/util";
import { peopleFrom, rankOf } from "./people";
import { reachFor } from "./contacts";
import { crawl } from "./crawl";

const strip = (html: string) => html.replace(/<script\b[\s\S]*?<\/script[^>]*>|<style\b[\s\S]*?<\/style[^>]*>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;|&amp;|&#\d+;/g, " ").replace(/\s+/g, " ");

/** Crawls a few public pages of the company website. Ported from the original site-research script. Runs via the CLI bridge. */
/** Paths robots.txt closes to everyone or to us. An exact group for our name wins over "*". */
export function robotsBlocks(txt: string, path: string): boolean {
  const groups: { agents: string[]; rules: [boolean, string][] }[] = [];
  let g: (typeof groups)[number] | undefined, open = false;
  for (const line of txt.split(/\r?\n/)) {
    const m = line.replace(/#.*/, "").match(/^\s*([a-z-]+)\s*:\s*(.*?)\s*$/i);
    if (!m) continue;
    const k = m[1]!.toLowerCase(), v = m[2]!;
    if (k === "user-agent") { if (!open) { g = { agents: [], rules: [] }; groups.push(g); open = true; } g!.agents.push(v.toLowerCase()); }
    else if (k === "allow" || k === "disallow") { open = false; if (g && v) g.rules.push([k === "allow", v]); }
  }
  const mine = groups.filter((x) => x.agents.some((a) => a.startsWith("potluck")));
  const rules = (mine.length ? mine : groups.filter((x) => x.agents.includes("*"))).flatMap((x) => x.rules);
  const hits = (rule: string) => new RegExp(`^${rule.replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*+/g, ".*").replace(/\$(?!$)/g, "\\$")}`).test(path);
  // Longest matching rule wins; a tie goes to allow.
  const best = rules.filter(([, r]) => hits(r)).sort((a, b) => b[1].length - a[1].length || Number(b[0]) - Number(a[0]))[0];
  return !!best && !best[0];
}

/** The business's own published number: a tel: link, else the telephone in its structured data. */
export function phoneFrom(html: string): string | undefined {
  const tel = html.match(/href\s*=\s*["']tel:([^"']+)["']/i)?.[1];
  let dec = tel ?? "";
  try { dec = decodeURIComponent(dec); } catch { /* keep as written */ }
  return cleanPhone(dec) ?? cleanPhone(html.match(/"telephone"\s*:\s*"([^"]+)"/i)?.[1]);
}

const plain = (s: string) => s.replace(/&#(\d+);|&#x([0-9a-f]+);/gi, (_, d, x) => { try { return String.fromCodePoint(d ? Number(d) : parseInt(x, 16)); } catch { return " "; } })
  .replace(/&(amp|quot|apos|nbsp|lt|gt|rsquo|lsquo|ndash|mdash);/gi, (_, n: string) => ({ amp: "&", quot: '"', apos: "'", nbsp: " ", lt: "<", gt: ">", rsquo: "’", lsquo: "‘", ndash: "-", mdash: "-" })[n.toLowerCase()] ?? " ").replace(/\s+/g, " ").trim();
const attr = (tag: string, k: string) => { const m = tag.match(new RegExp(`\\b${k}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i")); return plain(m?.[1] ?? m?.[2] ?? m?.[3] ?? ""); };

/** The company's own one-line description of itself. */
export function aboutFrom(html: string): string | undefined {
  const metas = [...html.matchAll(/<meta\b[^>]*>/gi)].map(([t]) => ({ k: (attr(t, "name") || attr(t, "property")).toLowerCase(), v: attr(t, "content") }));
  const v = ["description", "og:description"].map((k) => metas.find((m) => m.k === k && m.v.length > 20)?.v).find(Boolean);
  return v && v.length > 240 ? `${v.slice(0, 237).replace(/\s+\S*$/, "")}...` : v;
}

export interface Link { url: URL; text: string }
export function linksFrom(html: string, base: string): Link[] {
  const out: Link[] = [];
  for (const [, at, inner] of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi)) {
    const href = attr(at!, "href");
    if (!href || href.startsWith("#")) continue;
    try { const url = new URL(href, base); if (/^https?:$/.test(url.protocol)) out.push({ url, text: plain(inner!.replace(/<[^>]+>/g, " ")) }); } catch { /* not a link */ }
  }
  return out;
}
/** The page that lists who runs the company, not a loan officers' or cash-management page. */
const TEAM = /\b(?:team|leadership|our-people|management|officers|executives?|staff)\b/i, NOT_TEAM = /mortgage|lending|loan|treasury|cash|wealth|property|\.(?:pdf|jpe?g|png)$/i;
const PAGES = { about: /\b(about|company|who-we-are)/i, careers: /\b(careers?|karriere|carri[eè]res?|jobs?|join-us|join-our-team)\b/i, contact: /\b(?:contact|kontakt|contatt)/i };

/** The person's own LinkedIn page, when the company links to it: their last name has to be in the address. */
export function profileOf(html: string, name: string): string | undefined {
  const words = name.replace(/,? (?:Jr|Sr|II|III|IV)\.?$/, "").toLowerCase().normalize("NFD").replace(/[^a-z\s-]/g, "").split(/[\s-]+/).filter((w) => w.length > 1), last = words.at(-1) ?? "", first = words[0] ?? "";
  if (last.length < 2) return undefined;
  const all = [...new Set([...html.matchAll(/https?:\/\/(?:[a-z]{2,3}\.)?linkedin\.com\/in\/([\w%.-]+)/gi)].map((m) => { let s = m[1]!; try { s = decodeURIComponent(s); } catch { /* as written */ } return `${m[0]} ${s.toLowerCase().normalize("NFD").replace(/[^a-z-]/g, "")}`; }))].map((x) => x.split(" ") as [string, string]);
  // First and last name, or a last name with the right initial in front: jsmith, smith-jane.
  const hit = all.find(([, s]) => s.includes(last) && s.includes(first)) ?? all.find(([, s]) => last.length > 3 && s.replace(/-/g, "").startsWith(`${first[0]}${last}`));
  return hit?.[0].replace(/^https?:\/\/(?:[a-z]{2,3}\.)?/, "https://www.");
}

/** The same company under another address: beumer.com and beumergroup.com, but not hp.com for polycom.com. */
export function sameCompany(host: string, a: Pick<Account, "name" | "domain">): boolean {
  const to = rootDomain(host), was = rootDomain(a.domain ?? ""), key = (d?: string) => (d ?? "").split(".")[0]!.replace(/[^a-z\d]/g, ""), x = key(to), y = key(was), n = norm(a.name).replace(/[^a-z\d]/g, "");
  return !!to && (to === was || x === y || [y, n].some((k) => k.length > 3 && x.length > 3 && (x.startsWith(k) || k.startsWith(x))));
}

/** You already have someone there: their title, number and address must not turn into somebody else's. */
function keepYours(a: Account, r: SourceResult): SourceResult {
  const mine = String(a.fields.contact ?? "").trim(), f = r.fields ?? {};
  if (!mine || a.fields._src_contact || mine === f.contact) return r;
  const { contact, contact_title: _t, contact_source: _s, contact_backup: _b, contact_linkedin: _p, email_likely: _l, ...rest } = f;
  for (const k of ["phone", "email"]) if (rest[`${k}_for`] === contact) { delete rest[k]; delete rest[`${k}_for`]; }
  return { ...r, fields: rest };
}

export const websiteSource: Source = {
  id: "website",
  label: "Their website",
  emoji: "🌐",
  blurb: "Reads their homepage, about, team, careers, contact and department pages: who to ask for, their number and address, what they do, LinkedIn page, news and hiring.",
  sends: "The company's web address. The pages are read by Potluck's server, or by your computer when the helper runs.",
  hosts: ["(company websites)"],
  browser: false,
  async run(a, ctx) {
    if (!a.domain) return {};
    const buyer = (ctx.buyer ?? "").trim(), key = `site8:${a.domain}:${buyer.toLowerCase()}`, had = await ctx.cache?.get(key);
    if (had) return keepYours(a, had as SourceResult);
    let landed = "";
    const load = async (path: string, dead?: () => void) => {
      try { const r = await ctx.fetch(`https://${host}/${path}`, { signal: ctx.signal ? AbortSignal.any([ctx.signal, AbortSignal.timeout(20_000)]) : AbortSignal.timeout(20_000), headers: { accept: "text/html" } }); if (r.status === 502 || r.status === 504) dead?.(); if (!path && r.ok) landed = r.headers.get("x-host") || (r.url ? new URL(r.url).hostname : ""); return r.ok ? (await r.text()).slice(0, 400_000) : ""; }
      catch (e) { if ((e as Error).name === "LimitError") throw e; dead?.(); return ""; }
    };
    let down = false, host = a.domain;
    let robots = (await load("robots.txt", () => { down = true; })).slice(0, 100_000);
    if (ctx.signal?.aborted) return {};
    if (down) throw new Error("Website did not answer"); // the other pages would each wait just as long
    if (robotsBlocks(robots, "/")) return { notes: ["Website asks not to be scanned"] };
    const home = await load("");
    // acme.com that answers as www.acme.com, or that moved to acmegroup.com. Never on to a buyer's site.
    if (landed && landed !== host && sameCompany(landed, a)) { host = landed; robots = (await load("robots.txt")).slice(0, 100_000) || robots; if (robotsBlocks(robots, "/")) return { notes: ["Website asks not to be scanned"] }; }
    const links = linksFrom(home, `https://${host}/`), own = (u: URL) => rootDomain(u.hostname) === rootDomain(host);
    const all = await crawl(host, home, robots, buyer, (p) => load(p)), teamHtml = all.filter((p) => TEAM.test(p.path.replace(/[-_]/g, " ")) && !NOT_TEAM.test(p.path)).map((p) => p.html).join(" ");
    const people = peopleFrom(teamHtml), boss = people.find((p) => rankOf(p.title) < 6), html = all.map((p) => p.html).join(" ");
    if (!html.trim()) throw new Error("Website did not answer");
    const text = strip(html);
    const roleEmails = [...new Set((html.match(/\b(?:info|sales|hello|contact|partners|support|noc|ops)@[a-z0-9.-]+\.[a-z]{2,}\b/gi) ?? []).map((e) => e.toLowerCase()))].sort();
    const linkedin = html.match(/https?:\/\/(?:www\.)?linkedin\.com\/company\/[A-Za-z0-9_%-]+/)?.[0];
    const main = phoneFrom(html), about = aboutFrom(home);
    const jobs = links.find((l) => PAGES.careers.test(l.url.href) || /^(careers|jobs)$/i.test(l.text))?.url.href;
    // Nearly every site has a Careers link, so that alone says nothing.
    const hiring = /we(?:'|’)re hiring|join (?:our|the) team|open (?:roles|positions)/i.test(text);
    const news = [...new Set(links.filter((l) => own(l.url) && /\/(news|press|press-releases|blog|newsroom|insights)\/[^/]+/i.test(l.url.pathname) && l.text.length >= 25 && l.text.length <= 140).map((l) => l.text))].slice(0, 5);
    const kw = String(a.fields.keywords ?? "").split(/[,;]/).map((k) => k.trim().toLowerCase()).filter(Boolean);
    const hits = kw.filter((k) => text.toLowerCase().includes(k));
    // With no buyer to look for, the person in charge.
    const got = reachFor(all, host, buyer, main), who = got.contact ?? (buyer ? undefined : boss), from = who && all.find((p) => p.html.toLowerCase().includes(who.name.split(" ").at(-1)!.toLowerCase()) && p.html.includes(who.title.split(/[,/&]/)[0]!.trim().slice(0, 12)))?.path;
    const profile = who && profileOf(html, who.name);
    const form = formFor([...links, ...all.slice(1).flatMap((p) => linksFrom(p.html, `https://${host}/${p.path}`))].filter((l) => own(l.url)), all);
    const out: SourceResult = {
      fields: { ...(about ? { about } : {}), ...(got.phone ? { phone: got.phone, phone_for: got.phone_for! } : {}), ...(got.email ? { email: got.email, email_for: got.email_for! } : {}), ...(got.likely ? { email_likely: got.likely } : {}), ...(got.style ? { email_style: got.style } : {}), ...(got.main ? { main_phone: got.main } : {}), contact_backup: got.stand_in ?? "", contact_page: form?.url ?? "", contact_page_for: form?.what ?? "", ...(linkedin ? { linkedin } : {}), ...(jobs ? { careers_page: jobs } : {}), ...(hiring ? { site_hiring: true } : {}), ...(who ? { contact: who.name, contact_title: who.title, ...(profile ? { contact_linkedin: profile } : {}), contact_source: `https://${host}/${from ?? ""}` } : {}) },
      lists: { ...(got.others?.length ? { other_contacts: got.others } : {}), ...(people.length ? { people: people.map((p) => `${p.name}, ${p.title}`) } : {}), news, role_emails: roleEmails, keyword_hits: hits },
      notes: roleEmails.length ? ["Role inboxes found: use only for a first touch you'd be happy to defend; never market to NOC/support."] : [],
    };
    await ctx.cache?.set(key, out);
    return keepYours(a, out);
  },
};

/** One line of the file scripts/sec-companies.mjs makes. */
type Listed = [cik: number, ticker: string, name: string];
type Subs = { phone?: string | null; sicDescription?: string; stateOfIncorporation?: string; addresses?: { business?: { stateOrCountry?: string } }; filings?: { recent?: { form: string[]; filingDate: string[] } } };

/** SEC EDGAR: public US companies, SIC industry, recent 8-K events. Runs via the CLI bridge (no browser CORS). */
export const edgarSource: Source = {
  id: "edgar",
  label: "US public companies (SEC)",
  emoji: "🏛️",
  blurb: "For US-listed companies: head office phone, industry code, HQ state and recent 8-K filings (exec changes, deals).",
  sends: "SEC's own number for the company, to data.sec.gov. The name is matched on your device first, against a list that comes with Potluck.",
  hosts: ["data.sec.gov"],
  browser: false, open: true,
  async run(a, ctx) {
    const { rows } = await ownFile<{ rows: Listed[] }>(ctx, "sec-companies.json");
    // The whole name has to match: "First Bank" is not "First Bankers Trust". SEC adds a state to some ("/DE/").
    const n = norm(a.name.replace(/[,\s]+(?:national association|n\.?\s?a\.?)\s*$/i, ""));
    const hit = n.length < 3 ? undefined : rows.find((c) => norm(c[2].replace(/\s*\/[a-z]{2,3}\/?\s*$/i, "")) === n);
    if (!hit) return {};
    const cik = String(hit[0]).padStart(10, "0");
    const s = (await cachedJson(ctx, `https://data.sec.gov/submissions/CIK${cik}.json`)) as Subs | null;
    const r = s?.filings?.recent;
    const cutoff = Date.now() - 90 * 864e5;
    const eightK = r ? r.form.map((f, i) => [f, r.filingDate[i]!] as const).filter(([f, d]) => f === "8-K" && Date.parse(d) > cutoff).map(([, d]) => `8-K ${d}`) : [];
    return {
      fields: { ...(/^\(/.test(cleanPhone(s?.phone) ?? "") ? { phone: cleanPhone(s?.phone)!, phone_for: "Head office" } : {}), ticker: hit[1], sic: s?.sicDescription ?? "", hq_state: s?.addresses?.business?.stateOrCountry ?? "", public: true },
      lists: { filings: eightK },
    };
  },
};
