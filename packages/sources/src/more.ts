import { rootDomain } from "@potluck/core";
import type { Source, SourceContext } from "./types";
import { cleanPhone, sleep } from "./discover/util";
import { deskName } from "./contacts";
import { NETWORK_HOSTS, footprintOf, loadFootprint, type Footprint } from "./discover/networks";
import { cachedJson, siteForms, slugGuesses } from "./types";

type GhOrg = { public_repos?: number; blog?: string; email?: string | null; login: string };
type GhRepo = { stargazers_count: number; language: string | null; pushed_at: string };

export const githubSource: Source = {
  id: "github",
  label: "GitHub",
  emoji: "🐙",
  blurb: "Public repos, stars and languages. Great signal when you sell to engineers.",
  sends: "A guessed org name (like 'acme') to the public GitHub API. Unauthenticated: 60 lookups/hour.",
  hosts: ["api.github.com"],
  browser: true,
  async run(a, ctx) {
    for (const slug of slugGuesses(a).slice(0, 2)) {
      const org = (await cachedJson(ctx, `https://api.github.com/orgs/${slug}`, { headers: { accept: "application/vnd.github+json" } })) as GhOrg | null;
      if (!org) continue;
      // Someone else may hold the name: the organization has to list the company's own website.
      if (a.domain && rootDomain(org.blog) !== rootDomain(a.domain)) continue;
      const repos = ((await cachedJson(ctx, `https://api.github.com/orgs/${slug}/repos?per_page=100&sort=pushed`, { headers: { accept: "application/vnd.github+json" } })) as GhRepo[] | null) ?? [];
      const langs = [...new Set(repos.map((r) => r.language).filter(Boolean) as string[])].sort();
      const stars = repos.reduce((s, r) => s + r.stargazers_count, 0);
      const recent = repos.filter((r) => Date.now() - Date.parse(r.pushed_at) < 30 * 864e5).length;
      return { fields: { ...(org.email && a.domain && rootDomain(org.email.split("@")[1] ?? "") === rootDomain(a.domain) ? { email: org.email.toLowerCase(), email_for: "Shared inbox" } : {}), github_org: org.login, github_repos: org.public_repos ?? repos.length, github_stars: stars, github_active_30d: recent }, lists: { languages: langs } };
    }
    return {};
  },
};

type Hn = { hits: { title: string; created_at: string; points: number; url?: string | null }[] };

export const hnSource: Source = {
  id: "hn",
  label: "Hacker News",
  emoji: "📰",
  blurb: "Launches, funding and press that hit Hacker News in the last 180 days.",
  sends: "The company domain, to the public HN Algolia search API.",
  hosts: ["hn.algolia.com"],
  browser: true,
  async run(a, ctx) {
    if (!a.domain) return {};
    const since = Math.floor(Date.now() / 1000) - 180 * 86400;
    const j = (await cachedJson(ctx, `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(a.domain)}&tags=story&numericFilters=created_at_i>${since}&hitsPerPage=10&restrictSearchableAttributes=url`)) as Hn | null;
    const hits = (j?.hits ?? []).filter((h) => h.url && rootDomain(h.url) === rootDomain(a.domain)).sort((x, y) => y.points - x.points);
    return { fields: { hn_mentions: hits.length }, lists: { mentions: hits.map((h) => `${h.title} (${h.created_at.slice(0, 10)})`) } };
  },
};

type Sparql = { results: { bindings: Record<string, { value: string } | undefined>[] } };

export const wikidataSource: Source = {
  id: "wikidata",
  label: "Size and industry",
  emoji: "📚",
  blurb: "Industry, HQ country, headcount, founding year, parent company, head office phone and email, the chief executive, and whether it was dissolved or acquired.",
  sends: "The company domain, to the public Wikidata SPARQL endpoint.",
  hosts: ["query.wikidata.org"],
  browser: true,
  async run(a, ctx) {
    if (!a.domain) return {};
    const d = a.domain.toLowerCase().replace(/[^a-z0-9.-]/g, "").replace(/^www\./, "");
    const q = `SELECT ?item ?employees ?industryLabel ?countryLabel ?inception ?parentLabel ?dissolved ?ticker ?phone ?mail ?ceoLabel WHERE {
  VALUES ?site { ${siteForms(d)} }
  ?item wdt:P856 ?site .
  OPTIONAL { ?item wdt:P1128 ?employees }
  OPTIONAL { ?item wdt:P452 ?industry }
  OPTIONAL { ?item wdt:P17 ?country }
  OPTIONAL { ?item wdt:P571 ?inception }
  OPTIONAL { ?item wdt:P749 ?parent }
  OPTIONAL { ?item wdt:P576 ?dissolved }
  OPTIONAL { ?item p:P414/pq:P249 ?ticker }
  OPTIONAL { ?item wdt:P1329 ?phone }
  OPTIONAL { ?item wdt:P968 ?mail }
  OPTIONAL { ?item p:P169 ?run . ?run ps:P169 ?ceo ; pq:P580 ?since . FILTER NOT EXISTS { ?run pq:P582 ?ended } FILTER(?since > "${new Date().getUTCFullYear() - 5}-01-01T00:00:00Z"^^xsd:dateTime) }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul". }
} LIMIT 60`;
    const j = (await cachedJson(ctx, `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(q)}`, { headers: { accept: "application/sparql-results+json" } })) as Sparql | null;
    const b = j?.results.bindings ?? [];
    if (!b.length) return {};
    // Without an English name Wikidata answers with its own number, like "Q140991293".
    const first = (k: string) => b.map((r) => r[k]?.value).find((v) => v && !/^Q\d+$/.test(v));
    const emp = Math.max(0, ...b.map((r) => Number(r.employees?.value ?? 0)));
    const notes: string[] = [], one = (k: string) => { const l = [...new Set(b.map((r) => r[k]?.value).filter((v): v is string => !!v && !/^Q\d+$/.test(v)))]; return l.length === 1 ? l[0] : undefined; };
    // A company and its product can share a website. Then there is no telling whose number it is.
    const single = new Set(b.map((r) => r.item?.value)).size === 1 && !first("dissolved"), phone = single ? cleanPhone(first("phone")) : undefined, mail = single ? first("mail")?.replace(/^mailto:/i, "").toLowerCase() : undefined, ceo = single ? one("ceoLabel") : undefined;
    if (first("dissolved")) notes.push(`Dissolved ${first("dissolved")!.slice(0, 4)}: check before outreach`);
    if (first("parentLabel")) notes.push(`Parent company: ${first("parentLabel")}`);
    return {
      fields: {
        ...(emp ? { employees: emp } : {}),
        ...(first("industryLabel") ? { industry: first("industryLabel")!.toLowerCase() } : {}),
        ...(first("countryLabel") ? { country: first("countryLabel")!.toLowerCase() } : {}),
        ...(first("inception") ? { founded: Number(first("inception")!.slice(0, 4)) } : {}),
        ...(first("parentLabel") ? { parent: first("parentLabel")! } : {}),
        ...(first("dissolved") ? { stale: true } : {}),
        ...(first("ticker") ? { ticker: first("ticker")! } : {}),
        ...(phone ? { phone, phone_for: "Head office" } : {}), ...(mail && /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(mail) ? { email: mail, email_for: deskName(mail) || "Shared inbox" } : {}),
        ...(ceo ? { contact: ceo, contact_title: "Chief Executive Officer", contact_source: "Wikidata", contact_backup: /\b(?:ceo|chief executive|founder|owner|president)\b/i.test(ctx.buyer ?? "") ? "" : `${ceo} runs the company, says Wikidata. Check they still do, and ask who handles this.` } : {}),
      },
      notes,
    };
  },
};

const footprints = new WeakMap<SourceContext, Promise<Footprint>>();

export const peeringdbSource: Source = {
  id: "peeringdb",
  label: "Networks (PeeringDB)",
  emoji: "🛰️",
  blurb: "Network type, exchange/facility footprint, port speeds and new ports. For selling to ISPs, carriers, hosting and content networks.",
  sends: "Only a request for PeeringDB's public lists. Your companies are matched in your browser.",
  hosts: NETWORK_HOSTS,
  browser: true,
  async run(a, ctx) {
    if (!a.domain) return {};
    // One load per run, shared by every company in it.
    let f = footprints.get(ctx.run ?? ctx);
    if (!f) { f = loadFootprint(ctx); footprints.set(ctx.run ?? ctx, f); }
    return footprintOf(await f, a.domain) ?? {};
  },
};

type Crt = { name_value: string; not_before: string }[];
/** crt.sh turns away requests that come together, so each run asks one at a time, and stops asking after three failures in a row. */
const crtLines = new WeakMap<SourceContext, { last: Promise<unknown>; failed: number }>();
function askCrt(ctx: SourceContext, url: string): Promise<Crt | null> {
  let q = crtLines.get(ctx.run ?? ctx);
  if (!q) { q = { last: Promise.resolve(), failed: 0 }; crtLines.set(ctx.run ?? ctx, q); }
  const line = q, get = () => cachedJson(ctx, url) as Promise<Crt | null>;
  const mine = line.last.then(async () => {
    if ((await ctx.cache?.get(`src:${url}`)) !== undefined) return get();
    if (line.failed >= 3) throw new Error("crt.sh is busy");
    try {
      const j = await get().catch(async (e: Error) => { if (!/returned (429|5\d\d)/.test(e.message)) throw e; await sleep(4000, ctx.signal); return get(); });
      line.failed = 0;
      return j;
    } catch (e) { line.failed++; throw e; }
    finally { if (line.failed < 3) await sleep(1500, ctx.signal).catch(() => undefined); }
  });
  line.last = mine.catch(() => undefined);
  return mine;
}

export const crtSource: Source = {
  id: "crtsh",
  late: 4,
  label: "New web pages",
  emoji: "🔐",
  blurb: "Certificate-transparency logs show new subdomains, a hint of launches, new regions or new products.",
  sends: "The company domain, to crt.sh (public certificate-transparency search). It can be slow.",
  hosts: ["crt.sh"],
  browser: true,
  async run(a, ctx) {
    if (!a.domain) return {};
    const j = (await askCrt(ctx, `https://crt.sh/?q=%25.${encodeURIComponent(a.domain)}&output=json&exclude=expired`)) ?? [];
    const cutoff = Date.now() - 90 * 864e5;
    const recent = new Set<string>();
    for (const c of j) if (Date.parse(c.not_before) > cutoff) for (const n of c.name_value.split("\n")) if (!n.startsWith("*")) recent.add(n.toLowerCase());
    const subs = [...recent].filter((n) => n !== a.domain && n !== `www.${a.domain}`).sort().slice(0, 50);
    return { fields: { new_subdomains_90d: subs.length }, lists: { subdomains: subs } };
  },
};
