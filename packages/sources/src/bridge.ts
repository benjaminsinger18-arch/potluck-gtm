import type { Source } from "./types";
import { cachedJson } from "./types";

const strip = (html: string) => html.replace(/<script\b[\s\S]*?<\/script[^>]*>|<style\b[\s\S]*?<\/style[^>]*>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;|&amp;|&#\d+;/g, " ").replace(/\s+/g, " ");

/** Crawls a few public pages of the company website. Ported from the original site-research script. Runs via the CLI bridge. */
export const websiteSource: Source = {
  id: "website",
  label: "Website scan",
  emoji: "🌐",
  blurb: "Reads the homepage, /about, /careers and /contact: role inboxes, LinkedIn page, hiring hints and your own keywords.",
  sends: "Plain GET requests to the company's own website, from your computer (via the local bridge).",
  hosts: ["(company websites)"],
  browser: false,
  async run(a, ctx) {
    if (!a.domain) return {};
    const pages = ["", "about", "careers", "contact"];
    let text = "", html = "";
    for (const p of pages) {
      try {
        const res = await ctx.fetch(`https://${a.domain}/${p}`, { signal: ctx.signal, headers: { accept: "text/html" } });
        if (!res.ok) continue;
        const h = (await res.text()).slice(0, 400_000);
        html += h; text += " " + strip(h);
      } catch { /* skip page */ }
    }
    if (!html) return { notes: ["Website did not respond"] };
    const roleEmails = [...new Set((html.match(/\b(?:info|sales|hello|contact|partners|support|noc|ops)@[a-z0-9.-]+\.[a-z]{2,}\b/gi) ?? []).map((e) => e.toLowerCase()))].sort();
    const linkedin = html.match(/https?:\/\/(?:www\.)?linkedin\.com\/company\/[A-Za-z0-9_-]+/)?.[0];
    const hiring = /we(?:'|’)re hiring|join (?:our|the) team|open (?:roles|positions)|careers/i.test(text);
    const kw = String(a.fields.keywords ?? "").split(/[,;]/).map((k) => k.trim().toLowerCase()).filter(Boolean);
    const hits = kw.filter((k) => text.toLowerCase().includes(k));
    return {
      fields: { site_hiring: hiring, ...(linkedin ? { linkedin } : {}) },
      lists: { role_emails: roleEmails, keyword_hits: hits },
      notes: roleEmails.length ? ["Role inboxes found: use only for a first touch you'd be happy to defend; never market to NOC/support."] : [],
    };
  },
};

type Tickers = Record<string, { cik_str: number; ticker: string; title: string }>;
type Subs = { sicDescription?: string; stateOfIncorporation?: string; addresses?: { business?: { stateOrCountry?: string } }; filings?: { recent?: { form: string[]; filingDate: string[] } } };

/** SEC EDGAR: public US companies, SIC industry, recent 8-K events. Runs via the CLI bridge (no browser CORS). */
export const edgarSource: Source = {
  id: "edgar",
  label: "SEC EDGAR (US public cos)",
  emoji: "🏛️",
  blurb: "For US-listed companies: industry code, HQ state and recent 8-K filings (exec changes, deals).",
  sends: "The company name, matched locally against SEC's public ticker list; then one request to data.sec.gov.",
  hosts: ["www.sec.gov", "data.sec.gov"],
  browser: false,
  async run(a, ctx) {
    const t = (await cachedJson(ctx, "https://www.sec.gov/files/company_tickers.json")) as Tickers | null;
    if (!t) return {};
    const n = a.name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const hit = Object.values(t).find((c) => c.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().startsWith(n) && n.length >= 4);
    if (!hit) return {};
    const cik = String(hit.cik_str).padStart(10, "0");
    const s = (await cachedJson(ctx, `https://data.sec.gov/submissions/CIK${cik}.json`)) as Subs | null;
    const r = s?.filings?.recent;
    const cutoff = Date.now() - 90 * 864e5;
    const eightK = r ? r.form.map((f, i) => [f, r.filingDate[i]!] as const).filter(([f, d]) => f === "8-K" && Date.parse(d) > cutoff).map(([, d]) => `8-K ${d}`) : [];
    return {
      fields: { ticker: hit.ticker, sic: s?.sicDescription ?? "", hq_state: s?.addresses?.business?.stateOrCountry ?? "", public: true },
      lists: { filings: eightK },
    };
  },
};
