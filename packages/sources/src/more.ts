import type { Source } from "./types";
import { cachedJson, slugGuesses } from "./types";

type GhOrg = { public_repos?: number; blog?: string; login: string };
type GhRepo = { stargazers_count: number; language: string | null; pushed_at: string };

export const githubSource: Source = {
  id: "github",
  label: "GitHub activity",
  emoji: "🐙",
  blurb: "Public repos, stars and languages. Great signal when you sell to engineers.",
  sends: "A guessed org name (like 'acme') to the public GitHub API. Unauthenticated: 60 lookups/hour.",
  hosts: ["api.github.com"],
  browser: true,
  async run(a, ctx) {
    for (const slug of slugGuesses(a).slice(0, 2)) {
      const org = (await cachedJson(ctx, `https://api.github.com/orgs/${slug}`, { headers: { accept: "application/vnd.github+json" } })) as GhOrg | null;
      if (!org) continue;
      // Make sure it's the same company: the org's website should match the domain when both exist.
      if (a.domain && org.blog && !org.blog.includes(a.domain)) continue;
      const repos = ((await cachedJson(ctx, `https://api.github.com/orgs/${slug}/repos?per_page=100&sort=pushed`, { headers: { accept: "application/vnd.github+json" } })) as GhRepo[] | null) ?? [];
      const langs = [...new Set(repos.map((r) => r.language).filter(Boolean) as string[])].sort();
      const stars = repos.reduce((s, r) => s + r.stargazers_count, 0);
      const recent = repos.filter((r) => Date.now() - Date.parse(r.pushed_at) < 30 * 864e5).length;
      return { fields: { github_org: org.login, github_repos: org.public_repos ?? repos.length, github_stars: stars, github_active_30d: recent }, lists: { languages: langs } };
    }
    return {};
  },
};

type Hn = { hits: { title: string; created_at: string; points: number }[] };

export const hnSource: Source = {
  id: "hn",
  label: "Hacker News mentions",
  emoji: "📰",
  blurb: "Launches, funding and press that hit Hacker News in the last 180 days.",
  sends: "The company domain, to the public HN Algolia search API.",
  hosts: ["hn.algolia.com"],
  browser: true,
  async run(a, ctx) {
    if (!a.domain) return {};
    const since = Math.floor(Date.now() / 1000) - 180 * 86400;
    const j = (await cachedJson(ctx, `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(a.domain)}&tags=story&numericFilters=created_at_i>${since}&hitsPerPage=10`)) as Hn | null;
    const hits = (j?.hits ?? []).sort((x, y) => y.points - x.points);
    return { fields: { hn_mentions: hits.length }, lists: { mentions: hits.map((h) => `${h.title} (${h.created_at.slice(0, 10)})`) } };
  },
};

type Sparql = { results: { bindings: Record<string, { value: string } | undefined>[] } };

export const wikidataSource: Source = {
  id: "wikidata",
  label: "Wikidata company facts",
  emoji: "📚",
  blurb: "Industry, HQ country, headcount, founding year, parent company, and whether it was dissolved or acquired.",
  sends: "The company domain, to the public Wikidata SPARQL endpoint.",
  hosts: ["query.wikidata.org"],
  browser: true,
  async run(a, ctx) {
    if (!a.domain) return {};
    const d = a.domain.replace(/["\\]/g, "");
    const q = `SELECT ?item ?employees ?industryLabel ?countryLabel ?inception ?parentLabel ?dissolved WHERE {
  ?item wdt:P856 ?site . FILTER(CONTAINS(LCASE(STR(?site)), "//${d}") || CONTAINS(LCASE(STR(?site)), ".${d}"))
  OPTIONAL { ?item wdt:P1128 ?employees }
  OPTIONAL { ?item wdt:P452 ?industry }
  OPTIONAL { ?item wdt:P17 ?country }
  OPTIONAL { ?item wdt:P571 ?inception }
  OPTIONAL { ?item wdt:P749 ?parent }
  OPTIONAL { ?item wdt:P576 ?dissolved }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
} LIMIT 5`;
    const j = (await cachedJson(ctx, `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(q)}`, { headers: { accept: "application/sparql-results+json" } })) as Sparql | null;
    const b = j?.results.bindings ?? [];
    if (!b.length) return {};
    const first = (k: string) => b.find((r) => r[k])?.[k]?.value;
    const emp = Math.max(0, ...b.map((r) => Number(r.employees?.value ?? 0)));
    const notes: string[] = [];
    if (first("dissolved")) notes.push(`Dissolved ${first("dissolved")!.slice(0, 4)}: check before outreach`);
    if (first("parentLabel")) notes.push(`Parent company: ${first("parentLabel")}`);
    return {
      fields: {
        ...(emp ? { employees: emp } : {}),
        ...(first("industryLabel") ? { industry: first("industryLabel")!.toLowerCase() } : {}),
        ...(first("countryLabel") ? { country: first("countryLabel")!.toLowerCase() } : {}),
        ...(first("inception") ? { founded: Number(first("inception")!.slice(0, 4)) } : {}),
        ...(first("parentLabel") ? { parent: first("parentLabel")! } : {}),
        stale: Boolean(first("dissolved")),
      },
      notes,
    };
  },
};

type Pdb = { data: { name: string; info_type: string; info_traffic: string; ix_count: number; fac_count: number; website: string; netixlan_set: { speed: number; created: string; operational: boolean }[] }[] };

export const peeringdbSource: Source = {
  id: "peeringdb",
  label: "PeeringDB network footprint",
  emoji: "🛰️",
  blurb: "Network type, exchange/facility footprint, port speeds and new ports. For selling to ISPs, carriers, hosting and content networks.",
  sends: "The company domain, to the public PeeringDB API.",
  hosts: ["www.peeringdb.com"],
  browser: true,
  async run(a, ctx) {
    if (!a.domain) return {};
    const j = (await cachedJson(ctx, `https://www.peeringdb.com/api/net?website__contains=${encodeURIComponent(a.domain)}&depth=2&fields=name,info_type,info_traffic,ix_count,fac_count,website,netixlan_set`, { headers: { accept: "application/json" } })) as Pdb | null;
    const nets = j?.data ?? [];
    if (!nets.length) return {};
    const ports = nets.flatMap((n) => n.netixlan_set ?? []).filter((p) => p.operational !== false);
    const cutoff = Date.now() - 180 * 864e5;
    const maxPort = Math.max(0, ...ports.map((p) => p.speed)) / 1000;
    const main = [...nets].sort((x, y) => y.ix_count + y.fac_count - (x.ix_count + x.fac_count))[0]!;
    return {
      fields: {
        net_type: main.info_type || "",
        traffic: main.info_traffic || "",
        ix_count: main.ix_count, fac_count: main.fac_count,
        footprint: main.ix_count + main.fac_count,
        max_port_g: maxPort,
        new_ports: ports.filter((p) => Date.parse(p.created) > cutoff).length,
        networks: nets.length,
      },
      lists: { port_speeds: [...new Set(ports.map((p) => `${p.speed / 1000}G`))].sort() },
      notes: ["PeeringDB contacts are NOC staff: never use them for marketing."],
    };
  },
};

type Crt = { name_value: string; not_before: string }[];

export const crtSource: Source = {
  id: "crtsh",
  label: "New subdomains (certificates)",
  emoji: "🔐",
  blurb: "Certificate-transparency logs show new subdomains, a hint of launches, new regions or new products.",
  sends: "The company domain, to crt.sh (public certificate-transparency search). It can be slow.",
  hosts: ["crt.sh"],
  browser: true,
  async run(a, ctx) {
    if (!a.domain) return {};
    const j = ((await cachedJson(ctx, `https://crt.sh/?q=%25.${encodeURIComponent(a.domain)}&output=json&exclude=expired`)) as Crt | null) ?? [];
    const cutoff = Date.now() - 90 * 864e5;
    const recent = new Set<string>();
    for (const c of j) if (Date.parse(c.not_before) > cutoff) for (const n of c.name_value.split("\n")) if (!n.startsWith("*")) recent.add(n.toLowerCase());
    const subs = [...recent].filter((n) => n !== a.domain && n !== `www.${a.domain}`).sort().slice(0, 50);
    return { fields: { new_subdomains_90d: subs.length }, lists: { subdomains: subs } };
  },
};
