import { norm, rootDomain, type Account, type FieldValue } from "@potluck/core";
import type { Source, SourceContext } from "./types";
import { cachedJson, siteForms, slugGuesses } from "./types";
import { gdelt } from "./discover/news";
import { niceName as nice, sleep } from "./discover/util";

// Public records about a company. None needs a key. They are searched by name or website, so each one has to prove
// it found the same company: another firm's numbers are worse than none.

/** Names so common that a match by name alone says nothing, like "First State Bank". */
const COMMON = new Set("the of and a first second state national community commercial bank banks trust savings federal american america united citizens farmers merchants peoples people security city county home central valley company group services service solutions global international digital systems partners capital financial insurance health medical care center".split(" "));
export const plainName = (a: Account) => a.name.replace(/\(.*?\)/g, " ").replace(/\s+/g, " ").trim();
export const isCommon = (name: string) => norm(name).split(" ").every((w) => COMMON.has(w) || w.length < 2);

/** One request at a time with a pause between, for services that count requests a minute. */
function lane(gap: number) {
  let last: Promise<unknown> = Promise.resolve(), at = 0;
  return (ctx: SourceContext): SourceContext => ({
    ...ctx,
    fetch: ((input: RequestInfo | URL, init?: RequestInit) => {
      const run = last.then(async () => {
        if (ctx.signal?.aborted) throw new DOMException("Stopped", "AbortError");
        const wait = at + gap - Date.now();
        if (wait > 0) await sleep(wait, ctx.signal);
        at = Date.now();
        // The time limit starts now, not while waiting in line.
        const limit = AbortSignal.timeout(15_000);
        return ctx.fetch(input, { ...init, signal: ctx.signal ? AbortSignal.any([ctx.signal, limit]) : limit });
      });
      last = run.catch(() => undefined);
      return run;
    }) as typeof fetch,
  });
}

/* ---------- website age ---------- */

const RDAP: Record<string, string> = { com: "https://rdap.verisign.com/com/v1", net: "https://rdap.verisign.com/net/v1", org: "https://rdap.publicinterestregistry.org/rdap" };
type Rdap = { events?: { eventAction?: string; eventDate?: string }[] } | null;

export const domainAgeSource: Source = {
  id: "domain-age", label: "Website age", emoji: "📅",
  blurb: "The year the web address was first registered. New ones are often new companies.",
  sends: "The company domain, to the public registry for .com, .net and .org addresses.",
  hosts: ["rdap.verisign.com", "rdap.publicinterestregistry.org"], browser: true,
  async run(a, ctx) {
    const d = rootDomain(a.domain ?? ""), base = RDAP[d.split(".").pop() ?? ""];
    if (!d || !base) return {};
    const j = (await cachedJson(ctx, `${base}/domain/${encodeURIComponent(d)}`)) as Rdap;
    const year = Number(j?.events?.find((e) => e.eventAction === "registration")?.eventDate?.slice(0, 4));
    return year > 1980 ? { fields: { website_since: year } } : {};
  },
};

/* ---------- website rank ---------- */

const tranco = lane(1050);

export const webRankSource: Source = {
  id: "web-rank", label: "Website rank", emoji: "📈", late: 1,
  blurb: "How busy the website is, from 1 to 1,000,000, and whether that is going up or down this month.",
  sends: "The company domain, to Tranco, a public university ranking of websites.",
  hosts: ["tranco-list.eu"], browser: true,
  async run(a, ctx) {
    const d = rootDomain(a.domain ?? "");
    if (!d) return {};
    const j = (await cachedJson(tranco(ctx), `https://tranco-list.eu/api/ranks/domain/${encodeURIComponent(d)}`)) as { ranks?: { date: string; rank: number }[] } | null;
    const days = (j?.ranks ?? []).filter((r) => r.rank > 0).sort((x, y) => y.date.localeCompare(x.date)), now = days[0], then = days.at(-1);
    if (!now || !then) return {}; // not among the top million
    const long = Date.parse(now.date) - Date.parse(then.date) >= 14 * 864e5, moved = then.rank / now.rank;
    return { fields: { web_rank: now.rank, ...(long ? { web_trend: moved >= 1.1 ? "Going up" : moved <= 1 / 1.1 ? "Going down" : "Steady" } : {}) } };
  },
};

/* ---------- national company registers ---------- */

const inLand = (a: Account, tld: string, names: string[]) => { const c = String(a.fields.country ?? "").trim().toLowerCase(); return c ? names.includes(c) : (a.domain ?? "").toLowerCase().endsWith(`.${tld}`); };
/** Said beside someone who runs the company when you sell to another job. */
const inCharge = (who: string, _a: Account, ctx: SourceContext) => (/\b(?:ceo|chief executive|managing director|founder|owner|president)\b/i.test(ctx.buyer ?? "") ? "" : `${who} runs the company and can point you to the right person.`);
/** The register's staff bands. */
const STAFF: Record<string, string> = { "01": "1 to 2", "02": "3 to 5", "03": "6 to 9", 11: "10 to 19", 12: "20 to 49", 21: "50 to 99", 22: "100 to 199", 31: "200 to 249", 32: "250 to 499", 41: "500 to 999", 42: "1,000 to 1,999", 51: "2,000 to 4,999", 52: "5,000 to 9,999", 53: "10,000 or more" };
type French = { nom_raison_sociale?: string | null; nom_complet?: string; etat_administratif?: string; nombre_etablissements_ouverts?: number; tranche_effectif_salarie?: string | null; date_creation?: string | null; finances?: Record<string, { ca?: number | null }> | null; dirigeants?: { nom?: string | null; prenoms?: string | null; qualite?: string | null; type_dirigeant?: string }[] };
/** Who runs a French company, most senior first, in English. */
const CHIEFS: [RegExp, string][] = [[/^(?:président.*directeur général|directeur général)$/i, "Chief Executive Officer"], [/^président(?: de sas)?$/i, "President"], [/^gérant$/i, "Managing Director"], [/^directeur général délégué$/i, "Deputy Chief Executive Officer"]];

export const franceSource: Source = {
  id: "france", label: "French companies", emoji: "🇫🇷",
  blurb: "Who runs it, staff size, yearly sales, founding year and open offices, for companies in France.",
  sends: "The company name, to the French government's company register. Only for companies in France.",
  hosts: ["recherche-entreprises.api.gouv.fr"], browser: true,
  async run(a, ctx) {
    const name = plainName(a);
    if (!inLand(a, "fr", ["fr", "fra", "france"]) || name.length < 3) return {};
    const j = (await cachedJson(ctx, `https://recherche-entreprises.api.gouv.fr/search?${new URLSearchParams({ q: name, per_page: "10" })}`)) as { results?: French[] } | null;
    const same = (j?.results ?? []).filter((r) => r.etat_administratif === "A" && [r.nom_raison_sociale, r.nom_complet].some((n) => n && norm(n) === norm(name)));
    if (same.length !== 1) return {};
    const r = same[0]!, year = Object.keys(r.finances ?? {}).filter((y) => (r.finances![y]?.ca ?? 0) > 0).sort().at(-1), staff = STAFF[r.tranche_effectif_salarie ?? ""], founded = Number(r.date_creation?.slice(0, 4));
    const boss = CHIEFS.flatMap(([re, title]) => (r.dirigeants ?? []).filter((x) => x.type_dirigeant === "personne physique" && x.nom && x.prenoms && re.test((x.qualite ?? "").trim())).map((x) => ({ name: nice(`${x.prenoms!.split(/[\s,]+/)[0]} ${x.nom!.replace(/\s*\(.*\)/, "")}`.toUpperCase()), title })))[0];
    return { fields: {
      ...(boss ? { contact: boss.name, contact_title: boss.title, contact_source: "French company register", contact_backup: inCharge(boss.name, a, ctx) } : {}),
      ...(staff ? { staff_band: staff } : {}), ...(year ? { sales_eur: r.finances![year]!.ca!, sales_year: Number(year) } : {}),
      ...(founded > 1600 ? { founded } : {}), ...(r.nombre_etablissements_ouverts ? { open_offices: r.nombre_etablissements_ouverts } : {}),
    } };
  },
};

type Roles = { rollegrupper?: { roller?: { fratraadt?: boolean; avregistrert?: boolean; type?: { kode?: string }; person?: { erDoed?: boolean; navn?: { fornavn?: string; mellomnavn?: string; etternavn?: string } } }[] }[] } | null;
type Norse = { organisasjonsnummer?: string; telefon?: string; mobil?: string; epostadresse?: string; navn: string; antallAnsatte?: number; hjemmeside?: string; stiftelsesdato?: string; konkurs?: boolean; forretningsadresse?: { poststed?: string } };

export const norwaySource: Source = {
  id: "norway", label: "Norwegian companies", emoji: "🇳🇴",
  blurb: "Who runs it, phone, email, the exact number of employees, founding year and town, for companies in Norway.",
  sends: "The company name, to Norway's company register. Only for companies in Norway.",
  hosts: ["data.brreg.no"], browser: true,
  async run(a, ctx) {
    const name = plainName(a), d = rootDomain(a.domain ?? "");
    if (!inLand(a, "no", ["no", "nor", "norway", "norge"]) || name.length < 3) return {};
    const j = (await cachedJson(ctx, `https://data.brreg.no/enhetsregisteret/api/enheter?${new URLSearchParams({ navn: name, size: "20" })}`)) as { _embedded?: { enheter?: Norse[] } } | null;
    const all = j?._embedded?.enheter ?? [], site = d ? all.filter((r) => rootDomain(r.hjemmeside ?? "") === d) : [];
    // The register's own website decides. Without one, only a single company with this name counts.
    const named = (site.length ? site : all).filter((r) => norm(r.navn) === norm(name)), hit = named.length === 1 ? named[0] : site.length === 1 ? site[0] : undefined;
    if (!hit) return {};
    const founded = Number(hit.stiftelsesdato?.slice(0, 4)), town = hit.forretningsadresse?.poststed, tel = (hit.telefon ?? hit.mobil)?.trim(), mail = hit.epostadresse?.trim().toLowerCase();
    // The register names whoever runs the company day to day.
    const roles = hit.organisasjonsnummer ? ((await cachedJson(ctx, `https://data.brreg.no/enhetsregisteret/api/enheter/${hit.organisasjonsnummer}/roller`).catch(() => null)) as Roles) : null;
    const n = roles?.rollegrupper?.flatMap((g) => g.roller ?? []).find((x) => x.type?.kode === "DAGL" && !x.fratraadt && !x.avregistrert && !x.person?.erDoed)?.person?.navn, boss = n?.fornavn && n.etternavn ? nice(`${n.fornavn} ${n.etternavn}`) : "";
    return { fields: { ...(boss ? { contact: boss, contact_title: "Managing Director", contact_source: "Norwegian company register", contact_backup: inCharge(boss, a, ctx) } : {}), ...(tel && tel.replace(/\D/g, "").length >= 8 ? { phone: /^\+/.test(tel) ? tel : `+47 ${tel}`, phone_for: "Main line" } : {}), ...(mail && /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(mail) ? { email: mail, email_for: "Shared inbox" } : {}), ...(hit.antallAnsatte ? { employees: hit.antallAnsatte } : {}), ...(founded > 1600 ? { founded } : {}), ...(town ? { city: town.charAt(0) + town.slice(1).toLowerCase() } : {}), ...(hit.konkurs ? { bankrupt: true } : {}) } };
  },
};

type Finn = { names?: { name: string; endDate?: string }[]; website?: { url?: string } | null; endDate?: string; registrationDate?: string; businessId?: { registrationDate?: string }; mainBusinessLine?: { descriptions?: { languageCode: string; description: string }[] } | null; addresses?: { type: number; postOffices?: { city?: string; languageCode?: string }[] }[]; companySituations?: { type?: string; endDate?: string }[] };

export const finlandSource: Source = {
  id: "finland", label: "Finnish companies", emoji: "🇫🇮",
  blurb: "Line of business, founding year and town, and whether it went bankrupt, for companies in Finland.",
  sends: "The company name, to Finland's company register. Only for companies in Finland.",
  hosts: ["avoindata.prh.fi"], browser: true,
  async run(a, ctx) {
    const name = plainName(a), d = rootDomain(a.domain ?? ""), bare = (n: string) => norm(n.replace(/\s+(?:oyj?|abp?)\.?$/i, ""));
    if (!inLand(a, "fi", ["fi", "fin", "finland", "suomi"]) || name.length < 3) return {};
    const j = (await cachedJson(ctx, `https://avoindata.prh.fi/opendata-ytj-api/v3/companies?${new URLSearchParams({ name: name.replace(/\s+(?:oyj?|abp?)\.?$/i, "") })}`)) as { companies?: Finn[] } | null;
    const all = (j?.companies ?? []).filter((c) => !c.endDate), site = d ? all.filter((c) => rootDomain(c.website?.url ?? "") === d) : [];
    const named = (site.length ? site : all).filter((c) => (c.names ?? []).some((n) => !n.endDate && bare(n.name) === bare(name))), hit = named.length === 1 ? named[0] : site.length === 1 ? site[0] : undefined;
    if (!hit) return {};
    const line = hit.mainBusinessLine?.descriptions?.find((x) => x.languageCode === "3")?.description, founded = Number((hit.businessId?.registrationDate ?? hit.registrationDate)?.slice(0, 4));
    const offices = (hit.addresses ?? []).flatMap((x) => x.postOffices ?? []), town = (offices.find((o) => o.languageCode === "1") ?? offices[0])?.city;
    return { fields: { ...(line ? { industry: line.toLowerCase() } : {}), ...(founded > 1600 ? { founded } : {}), ...(town ? { city: town.charAt(0) + town.slice(1).toLowerCase() } : {}), ...(hit.companySituations?.some((s) => s.type === "KONK" && !s.endDate) ? { bankrupt: true } : {}) } };
  },
};

type Czech = { obchodniJmeno: string; datumVzniku?: string; datumZaniku?: string; sidlo?: { nazevObce?: string } };

export const czechSource: Source = {
  id: "czechia", label: "Czech companies", emoji: "🇨🇿",
  blurb: "Founding year and town, for companies in Czechia.",
  sends: "The company name, to the Czech company register. Only for companies in Czechia.",
  hosts: ["ares.gov.cz"], browser: true,
  async run(a, ctx) {
    const name = plainName(a), bare = (n: string) => norm(n.replace(/,?\s+(?:a\.?\s?s\.?|s\.?\s?r\.?\s?o\.?|spol\. s r\.? ?o\.?)\s*$/i, ""));
    if (!inLand(a, "cz", ["cz", "cze", "czechia", "czech republic", "česko"]) || name.length < 3) return {};
    const j = (await cachedJson(ctx, "https://ares.gov.cz/ekonomicke-subjekty-v-be/rest/ekonomicke-subjekty/vyhledat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ obchodniJmeno: name, pocet: 20, start: 0 }) })) as { ekonomickeSubjekty?: Czech[] } | null;
    const same = (j?.ekonomickeSubjekty ?? []).filter((c) => !c.datumZaniku && bare(c.obchodniJmeno) === bare(name));
    if (same.length !== 1) return {};
    const founded = Number(same[0]!.datumVzniku?.slice(0, 4)), town = same[0]!.sidlo?.nazevObce;
    return { fields: { ...(founded > 1600 ? { founded } : {}), ...(town ? { city: town } : {}) } };
  },
};

/* ---------- factories and plants ---------- */

const PLANTS = /\b(?:manufactur\w*|factor(?:y|ies)|industrial|machin\w*|steel|metals?|mills?|foundry|chemicals?|plastics?|paper|packag\w*|food\w*|beverages?|brew\w*|dairy|meats?|poultry|farms?|agri\w*|energy|electric\w*|power|oil|gas|refin\w*|mining|cement|concrete|lumber|wood|automotive|aerospace|semiconductors?|pharma\w*|textiles?|utilit\w*|water|waste|recycl\w*|logistics|freight|shipyards?)\b/i;
type Plant = { FacName?: string | null; FacCity?: string | null; FacState?: string | null; FacInspectionCount?: string | null; FacTotalPenalties?: string | null };
const epa = lane(700), EPA = "https://echodata.epa.gov/echo/echo_rest_services";

export const plantsSource: Source = {
  id: "epa", label: "Factories and plants", emoji: "🏭", late: 1,
  blurb: "Where a US company's plants are, how often they were inspected and what they were fined. Only for companies that make, grow or move things.",
  sends: "The company name, to the US Environmental Protection Agency's public API. Other kinds of company are skipped.",
  hosts: ["echodata.epa.gov"], browser: true,
  async run(a, ctx) {
    const name = plainName(a), key = norm(name);
    if (!PLANTS.test(`${a.name} ${a.fields.industry ?? ""} ${a.fields.segment ?? ""}`) || key.length < 4 || isCommon(name)) return {};
    const c = epa(ctx), q = (await cachedJson(c, `${EPA}.get_facilities?${new URLSearchParams({ output: "JSON", p_fn: name.replace(/,? (?:inc|llc|ltd|corp|co)\.?$/i, ""), p_act: "Y", responseset: "300" })}`)) as { Results?: { QueryID?: string; QueryRows?: string } } | null;
    if (!q?.Results?.QueryID || !Number(q.Results.QueryRows)) return {};
    const all = ((await cachedJson(c, `${EPA}.get_qid?output=JSON&qid=${q.Results.QueryID}&pageno=1&qcolumns=1,3,4,43,62`)) as { Results?: { Facilities?: Plant[] } } | null)?.Results?.Facilities ?? [];
    // The search also brings back others that only mention the name. "Bosch Dairy" is not Bosch, so a one-word name has to be the whole name.
    const mine = all.filter((f) => { const n = norm(f.FacName ?? ""); return n === key || (key.includes(" ") && n.startsWith(`${key} `)); });
    const towns = [...new Set(mine.filter((f) => f.FacCity && f.FacState).map((f) => `${nice(f.FacCity!)}, ${f.FacState}`))].sort();
    if (!towns.length) return {};
    const sum = (k: "FacInspectionCount" | "FacTotalPenalties") => mine.reduce((s, f) => s + (Number(String(f[k] ?? "").replace(/[$,]/g, "")) || 0), 0), fines = sum("FacTotalPenalties"), seen = sum("FacInspectionCount");
    return { fields: { plants: towns.length, ...(seen ? { plant_inspections_5y: seen } : {}), ...(fines ? { epa_fines_5y_usd: fines } : {}) }, lists: { plant_towns: towns.slice(0, 12) } };
  },
};

/* ---------- research money ---------- */

type Award = { title?: string; date?: string; awardeeName?: string; awardee?: string; awardeeStateCode?: string; fundsObligatedAmt?: string };
const nsf = lane(500);

export const grantsSource: Source = {
  id: "nsf", label: "Research grants", emoji: "🔬", late: 1,
  blurb: "US National Science Foundation grants of the last five years: how many, how much, and for what. Often a young company with new money.",
  sends: "The company name, to the National Science Foundation's public API.",
  hosts: ["api.nsf.gov"], browser: true,
  async run(a, ctx) {
    const name = plainName(a).replace(/"/g, "");
    if (name.length < 4 || isCommon(name)) return {};
    const y = new Date().getUTCFullYear() - 5, state = String(a.fields.state ?? "").toUpperCase();
    const j = (await cachedJson(nsf(ctx), `https://api.nsf.gov/services/v1/awards.json?${new URLSearchParams({ awardeeName: `"${name}"`, dateStart: `01/01/${y}`, rpp: "25", printFields: "title,date,awardeeName,awardee,awardeeStateCode,fundsObligatedAmt" })}`)) as { response?: { award?: Award[] } } | null;
    const mine = (j?.response?.award ?? []).filter((w) => [w.awardeeName, w.awardee].some((n) => n && norm(n) === norm(name)) && (!/^[A-Z]{2}$/.test(state) || !w.awardeeStateCode || w.awardeeStateCode === state));
    if (!mine.length) return {};
    const iso = (d = "") => d.replace(/^(\d\d)\/(\d\d)\/(\d{4})$/, "$3-$1-$2");
    mine.sort((x, z) => iso(z.date).localeCompare(iso(x.date)));
    const usd = mine.reduce((s, w) => s + (Number(w.fundsObligatedAmt) || 0), 0);
    return { fields: { research_grants_5y: mine.length, ...(usd ? { research_grants_usd: usd } : {}), last_grant: iso(mine[0]!.date) }, lists: { grants: mine.slice(0, 5).map((w) => `${(w.title ?? "").replace(/\s+/g, " ").trim()} (${iso(w.date)})`) } };
  },
};

/* ---------- interest on Wikipedia ---------- */

type Pages = { results: { bindings: { a?: { value: string } }[] } } | null;

export const wikiSource: Source = {
  id: "wikipedia", label: "Wikipedia interest", emoji: "👀",
  blurb: "How many people read about them on Wikipedia last month, and whether that jumped. A jump often means news.",
  sends: "The company domain, to Wikidata, then the name of its article, to Wikipedia's public page counts.",
  hosts: ["query.wikidata.org", "wikimedia.org"], browser: true,
  async run(a, ctx) {
    const d = (a.domain ?? "").toLowerCase().replace(/[^a-z0-9.-]/g, "").replace(/^www\./, "");
    if (!d) return {};
    const q = `SELECT DISTINCT ?a WHERE { VALUES ?s { ${siteForms(d)} } ?i wdt:P856 ?s . ?a schema:about ?i ; schema:isPartOf <https://en.wikipedia.org/> }`;
    const j = (await cachedJson(ctx, `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(q)}`, { headers: { accept: "application/sparql-results+json" } })) as Pages;
    const pages = (j?.results.bindings ?? []).flatMap((b) => (b.a ? [b.a.value] : []));
    // A company and its founder or product can share a website. Then there is no telling which one people read.
    if (pages.length !== 1) return {};
    const now = new Date(), month = (back: number) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1)).toISOString().slice(0, 10).replace(/-/g, "");
    const title = encodeURIComponent(decodeURIComponent(pages[0]!.split("/wiki/")[1] ?? ""));
    const v = (await cachedJson(ctx, `https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user/${title}/monthly/${month(5)}/${month(0)}`)) as { items?: { timestamp: string; views: number }[] } | null;
    // Whole months only, oldest first.
    const all = (v?.items ?? []).filter((x) => x.timestamp.slice(0, 6) < month(0).slice(0, 6)).sort((x, y) => x.timestamp.localeCompare(y.timestamp)), last = all.at(-1), before = all.slice(0, -1);
    // An article renamed or written lately has only a part of its readers counted.
    if (!last || before.length < 3) return {};
    const usual = before.reduce((s, x) => s + x.views, 0) / before.length, grew = last.views / (usual || 1);
    return { fields: { wiki_views: last.views, ...(usual >= 100 ? { wiki_trend: grew >= 1.3 ? "Going up" : grew <= 1 / 1.3 ? "Going down" : "Steady" } : {}) } };
  },
};

/* ---------- code packages ---------- */

type Npm = { objects?: { downloads?: { weekly?: number }; package: { name: string; links?: { homepage?: string }; publisher?: { email?: string }; maintainers?: { email?: string }[] } }[] } | null;

export const npmSource: Source = {
  id: "npm", label: "Developer packages", emoji: "📦",
  blurb: "How many code packages they publish on npm and how often developers download the top one. For selling to software companies.",
  sends: "The company's web name (like 'acme'), to npm's public search.",
  hosts: ["registry.npmjs.org"], browser: true,
  async run(a, ctx) {
    const d = rootDomain(a.domain ?? ""), brands = slugGuesses(a).map((s) => s.replace(/[^a-z0-9]/g, "")).filter((s) => s.length > 2);
    if (!d || !brands.length) return {};
    const j = (await cachedJson(ctx, `https://registry.npmjs.org/-/v1/search?${new URLSearchParams({ text: a.name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ")[0]!, size: "100" })}`)) as Npm;
    // Theirs when it carries their name and points to their website, or someone with their email address publishes it.
    const theirs = (j?.objects ?? []).filter(({ package: p }) => brands.some((b) => p.name.replace(/[^a-z0-9]/g, "").includes(b))
      && (rootDomain(p.links?.homepage ?? "") === d || [p.publisher, ...(p.maintainers ?? [])].some((m) => rootDomain(m?.email?.split("@")[1] ?? "") === d)));
    const top = [...theirs].sort((x, y) => (y.downloads?.weekly ?? 0) - (x.downloads?.weekly ?? 0))[0];
    return top ? { fields: { npm_packages: theirs.length, npm_top: top.package.name, ...(top.downloads?.weekly ? { npm_weekly: top.downloads.weekly } : {}) } } : {};
  },
};

/* ---------- consumer product recalls ---------- */

type Firm = { Name?: string }[] | null;
type Unsafe = { RecallID?: number; RecallDate?: string; Title?: string; Manufacturers?: Firm; Importers?: Firm; Distributors?: Firm }[] | null;

export const productRecallsSource: Source = {
  id: "cpsc", label: "Product recalls", emoji: "🛑",
  blurb: "US recalls of things people buy, like toys, bikes and kitchen tools, in the last three years.",
  sends: "The company name, to the US Consumer Product Safety Commission.",
  hosts: ["www.saferproducts.gov"], browser: true,
  async run(a, ctx) {
    const name = plainName(a);
    if (name.length < 4 || isCommon(name)) return {};
    const got = new Map<string, { date: string; title: string }>();
    for (const by of ["RecallTitle", "Importer", "Manufacturer"]) {
      const j = (await cachedJson(ctx, `https://www.saferproducts.gov/RestWebServices/Recall?${new URLSearchParams({ format: "json", [by]: name, RecallDateStart: day(3 * 365) })}`)) as Unsafe;
      for (const r of Array.isArray(j) ? j : []) {
        // "Acme Recalls Toy Trucks Due to…" and "Acme Inc., of Ohio" both name the company.
        const who = [(r.Title ?? "").split(/\s+recall(?:s|ed)?\b/i)[0]!, ...[r.Manufacturers, r.Importers, r.Distributors].flatMap((l) => (l ?? []).map((f) => (f.Name ?? "").split(/,?\s+of\s+/)[0]!))];
        if (r.Title && r.RecallDate && who.some((w) => norm(w) === norm(name))) got.set(r.Title, { date: r.RecallDate.slice(0, 10), title: r.Title });
      }
    }
    const list = [...got.values()].sort((x, y) => y.date.localeCompare(x.date));
    return list.length ? { fields: { product_recalls_3y: list.length, last_product_recall: list[0]!.date }, lists: { product_recalls: list.slice(0, 5).map((r) => `${r.title} (${r.date})`) } } : {};
  },
};

/* ---------- legal name and parent ---------- */

type Lei = { attributes: { lei: string; entity: { legalName: { name: string }; status: string; headquartersAddress: { city?: string; region?: string; country?: string } } }; relationships?: Record<string, { links?: Record<string, string> }> };
const gleif = lane(1050);

export const legalSource: Source = {
  id: "gleif", label: "Legal name and parent", emoji: "🏛️", late: 1,
  blurb: "The registered legal name, head office and parent company, from the global company register.",
  sends: "The company name, to GLEIF, the public register of legal entities.",
  hosts: ["api.gleif.org"], browser: true,
  async run(a, ctx) {
    const name = plainName(a), c = gleif(ctx);
    if (name.length < 3) return {};
    const j = (await cachedJson(c, `https://api.gleif.org/api/v1/lei-records?${new URLSearchParams({ "filter[entity.legalName]": name.replace(/,/g, " "), "page[size]": "20" })}`)) as { data?: Lei[] } | null;
    const same = (j?.data ?? []).filter((r) => r.attributes.entity.status === "ACTIVE" && norm(r.attributes.entity.legalName.name) === norm(name));
    const state = String(a.fields.state ?? "").toUpperCase(), where = (r: Lei) => (r.attributes.entity.headquartersAddress.region ?? "").split("-").pop()!.toUpperCase();
    // With the state known it has to agree. Without it, only a single hit with a telling name counts.
    const fit = /^[A-Z]{2}$/.test(state) ? same.filter((r) => where(r) === state) : isCommon(name) ? [] : same;
    // "Acme Bank" and "Acme Bank Holdings" compare as equal, so with several the one written the same wins.
    const bare = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(), exact = fit.length > 1 ? fit.filter((r) => bare(r.attributes.entity.legalName.name) === bare(name)) : fit;
    if (exact.length !== 1) return {};
    const r = exact[0]!, hq = r.attributes.entity.headquartersAddress;
    const fields: Record<string, FieldValue> = { legal_name: r.attributes.entity.legalName.name };
    if (hq.city) fields.city = hq.city;
    if (hq.country === "US" && hq.region) fields.state = where(r);
    if (r.relationships?.["direct-parent"]?.links?.["lei-record"]) {
      const p = (await cachedJson(c, `https://api.gleif.org/api/v1/lei-records/${r.attributes.lei}/direct-parent`)) as { data?: Lei } | null;
      const parent = p?.data?.attributes.entity.legalName.name;
      if (parent) fields.parent = parent;
    }
    return { fields };
  },
};

/* ---------- phone app ---------- */

type App = { trackName: string; sellerUrl?: string; averageUserRating?: number; userRatingCount?: number; currentVersionReleaseDate?: string };
const store = lane(3100); // about 20 searches a minute

export const appSource: Source = {
  id: "app-store", label: "iPhone app", emoji: "📱", late: 3,
  blurb: "Their iPhone app: rating, number of ratings and last update.",
  sends: "The company name, to Apple's public App Store search.",
  hosts: ["itunes.apple.com"], browser: true,
  async run(a, ctx) {
    if (!a.domain) return {};
    const j = (await cachedJson(store(ctx), `https://itunes.apple.com/search?${new URLSearchParams({ term: plainName(a), entity: "software", country: "us", limit: "10" })}`)) as { results?: App[] } | null;
    // Only an app that names the company's own website.
    const mine = (j?.results ?? []).filter((x) => x.sellerUrl && rootDomain(x.sellerUrl) === rootDomain(a.domain!)).sort((x, y) => (y.userRatingCount ?? 0) - (x.userRatingCount ?? 0))[0];
    if (!mine) return {};
    return { fields: { app_name: mine.trackName, ...(mine.userRatingCount ? { app_rating: Math.round((mine.averageUserRating ?? 0) * 10) / 10, app_ratings: mine.userRatingCount } : {}), ...(mine.currentVersionReleaseDate ? { app_updated: mine.currentVersionReleaseDate.slice(0, 10) } : {}) } };
  },
};

/* ---------- government contracts ---------- */

type Spend = { results?: { name?: string; amount?: number }[] } | null;
const spending = lane(900); // it turns people away for a while after about 35 quick questions
const day = (back = 0) => new Date(Date.now() - back * 864e5).toISOString().slice(0, 10);

export const contractsSource: Source = {
  id: "contracts", label: "Government contracts", emoji: "🧾", late: 1,
  blurb: "US federal contracts of the last two years: how much, and from which agencies.",
  sends: "The company name, to the US government's public spending API.",
  hosts: ["api.usaspending.gov"], browser: true,
  async run(a, ctx) {
    const name = plainName(a);
    if (name.length < 4 || isCommon(name)) return {};
    const ask = async (kind: string, text: string, limit: number) => (await cachedJson(spending(ctx), `https://api.usaspending.gov/api/v2/search/spending_by_category/${kind}/`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ filters: { recipient_search_text: [text], award_type_codes: ["A", "B", "C", "D"], time_period: [{ start_date: `${new Date().getUTCFullYear() - 2}-01-01`, end_date: day() }] }, category: kind, limit }),
    })) as Spend;
    const mine = ((await ask("recipient", name, 25))?.results ?? []).filter((r) => norm(r.name ?? "") === norm(name) && (r.amount ?? 0) > 0);
    if (!mine.length) return {};
    const from = ((await ask("awarding_agency", mine[0]!.name!, 3))?.results ?? []).filter((r) => (r.amount ?? 0) > 0).map((r) => r.name!).filter(Boolean);
    return { fields: { fed_contracts_usd: Math.round(mine.reduce((s, r) => s + r.amount!, 0)) }, lists: { agencies: from } };
  },
};

/* ---------- headlines ---------- */

let quiet = 0; // while the news service is down, a long list should not wait on it company by company

export const headlinesSource: Source = {
  id: "headlines", label: "News headlines", emoji: "🗞️", late: 8,
  blurb: "Recent headlines that name the company. The news service takes one question every 8 seconds, so long lists take a while.",
  sends: "The company name, to the free GDELT news search.",
  hosts: ["api.gdeltproject.org"], browser: true,
  async run(a, ctx) {
    const name = plainName(a).replace(/["()]/g, "").replace(/,? (?:inc|llc|ltd|corp|co|n\.?a|national association)\.?$/i, "");
    if (name.length < 5 || isCommon(name)) return {};
    if (Date.now() < quiet) throw new Error("News is busy");
    const found = await gdelt(ctx, `"${name}" sourcelang:eng`, "3m", 25, () => Date.now() < quiet).catch((e: Error) => { if (e.message === "News is busy") quiet = Date.now() + 120_000; throw e; });
    const stories = found.filter((s) => ` ${norm(s.title)} `.includes(` ${norm(name)} `)).slice(0, 5);
    return stories.length ? { lists: { headlines: stories.map((s) => `${s.title} (${s.date})`) } } : {};
  },
};

/* ---------- health: recalls and trials ---------- */

const HEALTH = /\b(?:health\w*|medic\w*|hospital|clinic\w*|pharma\w*|bio\w*|thera\w*|surg\w*|dental|diagnos\w*|device\w*|life sciences?|laborator\w*|food\w*|beverage|nutrition|genom\w*|vaccin\w*)\b/i;
const about = (a: Account) => `${a.name} ${a.fields.industry ?? ""} ${a.fields.segment ?? ""}`;
type Recall = { results?: { recalling_firm?: string; report_date?: string; reason_for_recall?: string }[] } | null;

export const recallsSource: Source = {
  id: "fda", label: "FDA recalls", emoji: "⚕️", late: 1,
  blurb: "Drug, device and food recalls of the last three years. Only for health and food companies.",
  sends: "The company name, to the FDA's public API. Companies outside health and food are skipped.",
  hosts: ["api.fda.gov"], browser: true,
  async run(a, ctx) {
    const name = plainName(a).replace(/["\\]/g, "");
    if (!HEALTH.test(about(a)) || isCommon(name)) return {};
    const since = day(3 * 365).replace(/-/g, "");
    const got: { date: string; why: string }[] = [];
    for (const kind of ["device", "drug", "food"]) {
      const j = (await cachedJson(ctx, `https://api.fda.gov/${kind}/enforcement.json?search=recalling_firm:%22${encodeURIComponent(name)}%22+AND+report_date:%5B${since}+TO+${day().replace(/-/g, "")}%5D&sort=report_date:desc&limit=100`)) as Recall;
      for (const r of j?.results ?? []) if (norm(r.recalling_firm ?? "") === norm(name)) got.push({ date: r.report_date ?? "", why: (r.reason_for_recall ?? "").replace(/\s+/g, " ").slice(0, 120) });
    }
    if (!got.length) return {};
    got.sort((x, y) => y.date.localeCompare(x.date));
    const iso = (d: string) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
    return { fields: { recalls_3y: got.length, last_recall: iso(got[0]!.date) }, lists: { recalls: got.slice(0, 5).map((r) => `${r.why} (${iso(r.date)})`) } };
  },
};

type Trials = { studies?: { protocolSection?: { identificationModule?: { briefTitle?: string }; sponsorCollaboratorsModule?: { leadSponsor?: { name?: string } }; statusModule?: { overallStatus?: string } } }[] } | null;

export const trialsSource: Source = {
  id: "trials", label: "Clinical trials", emoji: "🧪", late: 1,
  blurb: "Clinical trials the company runs now. Only for health companies.",
  sends: "The company name, to ClinicalTrials.gov. Companies outside health are skipped.",
  hosts: ["clinicaltrials.gov"], browser: true,
  async run(a, ctx) {
    const name = plainName(a);
    if (!HEALTH.test(about(a)) || isCommon(name)) return {};
    const j = (await cachedJson(ctx, `https://clinicaltrials.gov/api/v2/studies?${new URLSearchParams({ "query.lead": name, "filter.overallStatus": "RECRUITING,NOT_YET_RECRUITING,ACTIVE_NOT_RECRUITING", pageSize: "100", sort: "LastUpdatePostDate:desc", fields: "BriefTitle,LeadSponsorName,OverallStatus" })}`)) as Trials;
    const mine = (j?.studies ?? []).filter((s) => norm(s.protocolSection?.sponsorCollaboratorsModule?.leadSponsor?.name ?? "") === norm(name));
    return mine.length ? { fields: { trials_active: mine.length }, lists: { trials: mine.slice(0, 5).map((s) => s.protocolSection?.identificationModule?.briefTitle ?? "").filter(Boolean) } } : {};
  },
};

/* ---------- nonprofits ---------- */

const NONPROFIT = /\b(?:non-?profit\w*|foundation|association|charit\w*|universit\w*|college|school|church|ministr\w*|museum|society|hospital|food bank|ymca|united way)\b/i;
type Orgs = { organizations?: { ein: number; name: string; state?: string }[] } | null;
type Org = { organization?: { ein: number }; filings_with_data?: { tax_prd_yr?: number; totrevenue?: number; totassetsend?: number }[] } | null;

export const nonprofitSource: Source = {
  id: "irs", label: "Nonprofit money", emoji: "🤝",
  blurb: "For US nonprofits: yearly income and assets, from their tax filings.",
  sends: "The name, to ProPublica's nonprofit search. Others are skipped.",
  hosts: ["projects.propublica.org"], browser: false, open: true,
  async run(a, ctx) {
    const name = plainName(a), state = String(a.fields.state ?? "").toUpperCase();
    if (!NONPROFIT.test(about(a))) return {};
    const j = (await cachedJson(ctx, `https://projects.propublica.org/nonprofits/api/v2/search.json?q=${encodeURIComponent(name)}`)) as Orgs;
    const same = (j?.organizations ?? []).filter((o) => norm(o.name) === norm(name) && (!/^[A-Z]{2}$/.test(state) || o.state === state));
    if (same.length !== 1) return {};
    const f = ((await cachedJson(ctx, `https://projects.propublica.org/nonprofits/api/v2/organizations/${same[0]!.ein}.json`)) as Org)?.filings_with_data?.[0];
    if (!f) return {};
    return { fields: { ...(f.totrevenue ? { yearly_income_usd: f.totrevenue } : {}), ...(f.totassetsend ? { total_assets_usd: f.totassetsend } : {}), ...(f.tax_prd_yr ? { filing_year: f.tax_prd_yr } : {}) } };
  },
};
