import { norm, rootDomain, stateByCode, stateByName, type Account } from "@potluck/core";
import { cachedJson, type SourceContext } from "../types";
import { cleanSite, withRetry } from "./util";

export const NETWORK_HOSTS = ["www.peeringdb.com"];
/** Buttons on the Find screen, in PeeringDB's own words. */
export const NETWORK_TYPES: { id: string; label: string }[] = [
  { id: "Cable/DSL/ISP", label: "ISPs" }, { id: "NSP", label: "Carriers" }, { id: "Content", label: "Content & cloud" }, { id: "Enterprise", label: "Enterprise" },
  { id: "Educational/Research", label: "Universities" }, { id: "Data center", label: "Data centers" }, { id: "Government", label: "Government" },
];

interface Net { org_id: number; name: string; asn: number; website: string; info_type: string; info_traffic: string; info_prefixes4: number | null; ix_count: number; fac_count: number }
interface Org { id: number; name: string; website: string; city: string; state: string }
interface Fac { org_id: number; org_name: string; website: string; city: string; state: string }
interface Port { net_id: number; speed: number; created: string; name?: string }
export interface PdbData { nets: (Net & { id: number })[]; orgs: Org[]; facs: Fac[]; fast: Port[]; fresh: Port[] }

/** PeeringDB text on one line, without control characters. */
const tidy = (s: string) => s.replace(/[\u0000-\u001f\u007f\s]+/g, " ").trim();

const API = "https://www.peeringdb.com/api/";
/** First day of the month about six months back: the address stays the same for weeks, so the day's cache is used. */
const halfYear = (now: number) => { const d = new Date(now); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 6, 1)).toISOString().slice(0, 10); };

/** PeeringDB gives out the same big list about once an hour per address. Asking again sooner doesn't help, so nothing is retried. */
export class TooSoon extends Error {
  constructor(public minutes: number) { super(`Try again in ${minutes} min`); this.name = "TooSoon"; }
}

/** Asks PeeringDB for one of its lists. */
function lists(ctx: SourceContext) {
  const limited: typeof fetch = async (u, init) => {
    const r = await ctx.fetch(u, init);
    if (r.status !== 429) return r;
    // Browsers can't see the retry-after header here, but the message says it too: "available in 52 minutes".
    const m = (await r.text().catch(() => "")).match(/(\d+)\s*(second|minute|hour)/);
    const s = Number(r.headers.get("retry-after")) || (m ? Number(m[1]) * { second: 1, minute: 60, hour: 3600 }[m[2] as "second" | "minute" | "hour"] : 3600);
    throw new TooSoon(Math.max(1, Math.ceil(s / 60)));
  };
  const c = withRetry({ ...ctx, fetch: limited }, [], 60_000);
  return async <T>(path: string): Promise<T[]> => {
    const j = (await cachedJson(c, API + path, { headers: { accept: "application/json" } }).catch(async (e: Error) => {
      const last = e.name === "BlockedError" || ctx.signal?.aborted ? undefined : await ctx.cache?.old?.(`src:${API + path}`);
      if (last === undefined) throw e;
      return last;
    })) as { data?: T[] } | null;
    if (!Array.isArray(j?.data)) throw new Error("PeeringDB sent no list");
    return j.data;
  };
}
const FAST = "netixlan?speed__gte=100000&depth=0&fields=net_id,speed,created,name";
const FRESH = (now: number) => `netixlan?created__gte=${halfYear(now)}&depth=0&fields=net_id,speed,created,name`;

/** Every US network and data center on PeeringDB, in five small requests. Nothing about you or your companies is sent. */
export async function loadNetworks(ctx: SourceContext, now = Date.now()): Promise<Account[]> {
  const get = lists(ctx);
  const [nets, orgs, facs, fast, fresh] = await Promise.all([
    get<Net & { id: number }>("net?org__country=US&depth=0&fields=id,org_id,name,asn,website,info_type,info_traffic,info_prefixes4,ix_count,fac_count"),
    get<Org>("org?country=US&depth=0&fields=id,name,website,city,state"),
    get<Fac>("fac?country=US&depth=0&fields=org_id,org_name,website,city,state"),
    get<Port>(FAST),
    get<Port>(FRESH(now)),
  ]);
  return networkAccounts({ nets, orgs, facs, fast, fresh });
}

type Row = [id: number, site: string, type: string, traffic: string, ix: number, fac: number];
export interface Footprint { nets: Map<string, Row[]>; fast: Map<number, Port[]>; fresh: Map<number, Port[]> }

/** Every network in the world by website, in three requests however many companies you have. Asking per company runs into PeeringDB's limit of 20 a minute. */
export async function loadFootprint(ctx: SourceContext, now = Date.now()): Promise<Footprint> {
  const get = lists(ctx), key = "pdb:sites";
  const rows = async () => {
    const hit = await ctx.cache?.get(key);
    if (hit) return hit as Row[];
    // Only the short version is kept: the full answer is about 6 MB.
    const all = await lists({ ...ctx, cache: undefined })<Net & { id: number }>("net?depth=0&fields=id,website,info_type,info_traffic,ix_count,fac_count");
    const short = all.flatMap((n): Row[] => { const s = rootDomain(cleanSite(n.website)); return s ? [[n.id, s, n.info_type, n.info_traffic, n.ix_count, n.fac_count]] : []; });
    await ctx.cache?.set(key, short);
    return short;
  };
  const [nets, fast, fresh] = await Promise.all([rows(), get<Port>(FAST), get<Port>(FRESH(now))]);
  const by = <K, T>(l: T[], k: (x: T) => K) => { const m = new Map<K, T[]>(); for (const x of l) { const g = m.get(k(x)); if (g) g.push(x); else m.set(k(x), [x]); } return m; };
  return { nets: by(nets, (n) => n[1]), fast: by(fast, (p) => p.net_id), fresh: by(fresh, (p) => p.net_id) };
}

const speed = (mbps: number) => (mbps >= 1_000_000 ? `${mbps / 1_000_000}T` : `${mbps / 1000}G`);
/** What PeeringDB knows about one website, or null. */
export function footprintOf(f: Footprint, domain: string): { fields: Account["fields"]; lists: Record<string, string[]> } | null {
  const mine = [...(f.nets.get(rootDomain(domain)) ?? [])].sort((a, b) => b[4] + b[5] - (a[4] + a[5])), main = mine[0];
  if (!main) return null;
  const fast = mine.flatMap((n) => f.fast.get(n[0]) ?? []), fresh = mine.flatMap((n) => f.fresh.get(n[0]) ?? []).sort((a, b) => b.created.localeCompare(a.created));
  const max = Math.max(0, ...[...fast, ...fresh].map((p) => p.speed)) / 1000, total = fast.reduce((n, p) => n + p.speed, 0) / 1000;
  const when = (d: string) => new Date(d).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
  return {
    fields: {
      ...(main[2] ? { net_type: main[2] } : {}), ...(main[3] ? { traffic: main[3] } : {}),
      ix_count: main[4], fac_count: main[5], footprint: main[4] + main[5],
      ...(max ? { max_port_g: max } : {}), ...(total ? { total_port_g: total } : {}), new_ports: fresh.length,
    },
    lists: fresh.length ? { new_ports: [...new Set(fresh.map((p) => `${speed(p.speed)}${p.name ? ` at ${tidy(p.name).replace(/:.*$/, "")}` : ""}, ${when(p.created)}`))].slice(0, 12) } : {},
  };
}

const BUSINESS = /\b(net|nets|networks?|fib(?:er|re)|tele\w*|telco|comm\w*|broadband|internet|hosting|host|cloud|systems?|solutions?|tech\w*|labs?|services?|data|wireless|media|group|inc|llc|ltd|limited|corp\w*|company|co|coop\w*|isp|online|digital|connect|link|access|infrastructure|it|ix|exchange|university|college|schools?|district|county|city|state|bank|capital|energy|electric\w*|power|cable|security|global|partners|consulting|engineering|enterprises?|holdings|industries|associates|institute|foundation|health)\b/i;
const person = (n: string) => { const t = n.trim().split(/\s+/); return t.length >= 2 && t.length <= 3 && t.every((x) => /^[A-Z][a-z]+$/.test(x)) && !BUSINESS.test(n); };
/** A hobby network: the owner reads like a person's name, or a bare as123.net site with one address block. A guess, so it only lowers the score. */
function hobby(org: string, nets: Net[], site: string): boolean {
  const blocks = Math.max(0, ...nets.map((n) => n.info_prefixes4 ?? 0));
  return (person(org) && blocks <= 8) || (/^as\d+\./.test(site) && blocks <= 1 && !BUSINESS.test(org));
}

/** One row per company: an owner with several networks shows up once, under its largest. */
export function networkAccounts(d: PdbData): Account[] {
  const top = new Map<number, number>(), sum = new Map<number, number>(), added = new Map<number, number>();
  for (const p of d.fast) { top.set(p.net_id, Math.max(top.get(p.net_id) ?? 0, p.speed)); sum.set(p.net_id, (sum.get(p.net_id) ?? 0) + p.speed); }
  for (const p of d.fresh) { added.set(p.net_id, (added.get(p.net_id) ?? 0) + 1); top.set(p.net_id, Math.max(top.get(p.net_id) ?? 0, p.speed)); }
  const group = <T extends { org_id: number }>(l: T[]) => { const m = new Map<number, T[]>(); for (const x of l) { const g = m.get(x.org_id); if (g) g.push(x); else m.set(x.org_id, [x]); } return m; };
  const nets = group(d.nets.filter((n) => !/^Route /.test(n.info_type))), facs = group(d.facs), orgs = new Map(d.orgs.map((o) => [o.id, o]));
  const updatedAt = new Date().toISOString(), out: Account[] = [];
  for (const id of new Set([...nets.keys(), ...facs.keys()])) {
    const mine = [...(nets.get(id) ?? [])].sort((a, b) => b.ix_count + b.fac_count - (a.ix_count + a.fac_count)), sites = facs.get(id) ?? [], org = orgs.get(id), main = mine[0];
    const name = tidy(org?.name || main?.name || sites[0]?.org_name || "");
    if (!name) continue;
    const site = [org?.website, ...mine.map((n) => n.website), ...sites.map((f) => f.website)].map((w) => cleanSite(w)).find(Boolean);
    const at = org?.city || org?.state ? org : sites[0], state = (stateByCode(at?.state?.trim()) ?? stateByName(at?.state))?.code;
    const fields: Account["fields"] = { net_type: mine.find((n) => n.info_type)?.info_type || (sites.length ? "Data center" : "") };
    const put = (k: string, v: string | number | undefined) => { if (v) fields[k] = typeof v === "string" ? tidy(v) : v; };
    put("city", at?.city?.replace(/[\s,.;]+$/, "")); put("state", state); put("asn", main?.asn); put("traffic", main?.info_traffic);
    put("ix_count", main?.ix_count); put("fac_count", main?.fac_count); put("data_centers", sites.length);
    put("footprint", Math.max(main ? main.ix_count + main.fac_count : 0, sites.length));
    put("max_port_g", Math.max(0, ...mine.map((n) => top.get(n.id) ?? 0)) / 1000);
    put("total_port_g", mine.reduce((n, x) => n + (sum.get(x.id) ?? 0), 0) / 1000);
    put("new_ports", mine.reduce((n, x) => n + (added.get(x.id) ?? 0), 0));
    if (hobby(name, mine, site ?? "") && !sites.length) fields.personal = true;
    out.push({ id: `pdb-${id}`, name, ...(site ? { domain: rootDomain(site) } : {}), fields, updatedAt });
  }
  return out;
}

/** Pairs your companies with networks by website, else by the exact name (without Inc, LLC and so on). Network id -> your company's id. */
export function matchOwn(networks: Account[], own: Account[]): Map<string, string> {
  const names = new Map<string, string>(), sites = new Map<string, string>(), out = new Map<string, string>();
  for (const a of own) {
    const n = norm(a.name), d = rootDomain(a.domain);
    if (n && !names.has(n)) names.set(n, a.id);
    if (d && !sites.has(d)) sites.set(d, a.id);
  }
  for (const n of networks) {
    const hit = own.length ? (n.domain && sites.get(n.domain)) || names.get(norm(n.name)) : undefined;
    if (hit) out.set(n.id, hit);
  }
  return out;
}

/** Adds website and network facts to a company you already have. What you entered stays. */
export function fillFrom(mine: Account, n: Account): Account {
  const kept = Object.fromEntries(Object.entries(mine.fields).filter(([, v]) => v !== "" && v != null));
  return { ...mine, ...(mine.domain || !n.domain ? {} : { domain: n.domain }), fields: { ...mine.fields, ...n.fields, ...kept }, updatedAt: new Date().toISOString() };
}
