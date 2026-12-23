import { distinctive, norm, rootDomain, stateByCode, type Account } from "@potluck/core";
import type { SourceContext } from "../types";
import { cleanPhone, cleanSite, niceName, withRetry } from "./util";

export const SELLER_HOSTS = ["datahub.usac.org"];
/** What US schools buy through resellers, in the words of the E-Rate forms. The busy ones load one year, the rest two. */
export const SELLER_PRODUCTS: { id: string; label: string; years: 1 | 2 }[] = [
  { id: "Transceiver", label: "Transceivers", years: 2 }, { id: "Switch", label: "Switches", years: 1 }, { id: "Access Point", label: "Access points", years: 1 }, { id: "Router", label: "Routers", years: 2 },
  { id: "Firewall Services & Components", label: "Firewalls", years: 2 }, { id: "UPS/ Battery Backup", label: "Battery backup", years: 1 }, { id: "Cabling", label: "Cabling", years: 1 },
];
export const SELLER_TYPE = "IT reseller";

export interface SaleLine { funding_request_number: string; form_version?: string; organization_name?: string; state?: string; form_471_manufacturer_name?: string; model_of_equipment?: string; one_time_quantity?: string }
export interface SaleRequest { funding_request_number: string; spin_name?: string; form_471_frn_status_name?: string }
export interface SellerCard { service_provider_name: string; doing_business_as_dba_?: string; general_contact_name?: string; general_contact_email?: string; phone_number?: string; physical_city?: string; physical_state?: string }

/** Optics made by someone other than the switch brand: named brands, "compatible", and the endings they put on part numbers. */
const THIRD_PARTY = /compatib|proline|\badd-?on\b|axiom|\bfs\b|fluxlight|legrand|ortronics|\benet\b|champion|prolabs|10gtek|netpatible|3rd.party|third.party|edgeoptic|equal optics|-(?:AX|AO|ENC|PRO|EO|PO|GT|A)\b(?!-)|\bPRE-SFP|SFP-?10G-?(?:SR|LR|LRM)-?(?:85|31)\b|SFP1G-[SL]X-\d\d/i;
const FREE_MAIL = /^(?:gmail|yahoo|hotmail|outlook|aol|icloud|me|msn|live|comcast|att|verizon|bellsouth|sbcglobal|cox|charter|frontier|earthlink|protonmail)\.(?:com|net)$/;

/** The register has no websites. The contact's mail address gives one, when it looks like the company's own and not a consultant's. */
export function siteFrom(name: string, email: string | undefined): string | undefined {
  const d = rootDomain(cleanSite(email?.split("@")[1]));
  if (!d || FREE_MAIL.test(d) || /\.(?:edu|gov|us)$/.test(d)) return undefined;
  const label = d.split(".")[0]!.replace(/-/g, ""), n = norm(name), all = n.replace(/ /g, ""), initials = n.split(" ").map((w) => w[0]).join("");
  return distinctive(n).some((w) => label.includes(w) || (w.length > 4 && w.startsWith(label) && label.length > 3)) || all.startsWith(label) || label.startsWith(all) || (initials.length > 1 && label.startsWith(initials)) ? d : undefined;
}

/** One row per seller, from the schools' purchase lines. */
export function sellerAccounts(product: string, years: number[], lines: SaleLine[], requests: SaleRequest[], cards: SellerCard[]): Account[] {
  // The newest version of a request wins, so a changed form isn't counted twice.
  const current = new Set(lines.filter((l) => l.form_version === "Current").map((l) => l.funding_request_number));
  const who = new Map(requests.filter((r) => r.spin_name && !/cancel|denied/i.test(r.form_471_frn_status_name ?? "")).map((r) => [r.funding_request_number, r.spin_name!]));
  const optics = product === "Transceiver", label = SELLER_PRODUCTS.find((p) => p.id === product)?.label.toLowerCase() ?? product.toLowerCase();
  const by = new Map<string, { name: string; buyers: Set<string>; open: Set<string>; units: number; openUnits: number; states: Map<string, number> }>();
  for (const l of lines) {
    const name = who.get(l.funding_request_number);
    if (!name || (l.form_version !== "Current" && current.has(l.funding_request_number))) continue;
    const k = norm(name) || name.toLowerCase(), e = by.get(k) ?? { name, buyers: new Set<string>(), open: new Set<string>(), units: 0, openUnits: 0, states: new Map<string, number>() };
    const units = Number(l.one_time_quantity) || 0, buyer = l.organization_name ?? "";
    by.set(k, e); e.buyers.add(buyer); e.units += units;
    if (l.state) e.states.set(l.state, (e.states.get(l.state) ?? 0) + 1);
    if (optics && THIRD_PARTY.test(`${l.form_471_manufacturer_name ?? ""} ${l.model_of_equipment ?? ""}`)) { e.open.add(buyer); e.openUnits += units; }
  }
  const card = new Map(cards.map((c) => [norm(c.service_provider_name), c])), updatedAt = new Date().toISOString();
  return [...by].map(([k, e]) => {
    const c = card.get(k), name = niceName(e.name), domain = c && siteFrom(`${e.name} ${c.doing_business_as_dba_ ?? ""}`, c.general_contact_email);
    const states = [...e.states].sort((a, b) => b[1] - a[1]).map(([s]) => s), units = Math.round(e.units), phone = cleanPhone(c?.phone_number);
    const fields: Account["fields"] = {
      segment: SELLER_TYPE, country: "US", found_in: "School purchases", school_buyers: e.buyers.size,
      ...(optics ? { optics_sold: units, third_party_optics: Math.round(e.openUnits), third_party_buyers: e.open.size } : { units_sold: units }),
      sells_in: states.slice(0, 6).join(", "),
      ...(c?.physical_city ? { city: niceName(c.physical_city) } : {}), ...(stateByCode(c?.physical_state) ? { state: c!.physical_state! } : {}),
      ...(c?.general_contact_name ? { contact: niceName(c.general_contact_name), contact_source: "USAC seller register" } : {}),
      ...(c?.general_contact_email && domain ? { email: c.general_contact_email.toLowerCase() } : {}), ...(phone ? { phone } : {}),
      trigger: `Sold ${units.toLocaleString("en-US")} ${label} to ${e.buyers.size} school${e.buyers.size === 1 ? "" : "s and districts"} in ${years.length > 1 ? `${years[0]} and ${years.at(-1)}` : years[0]}`, source: "https://opendata.usac.org",
    };
    return { id: `usac-${k.replace(/ /g, "-")}`, name, ...(domain ? { domain } : {}), fields, updatedAt };
  }).sort((a, b) => Number(b.fields.school_buyers) - Number(a.fields.school_buyers));
}

/** Who sells a product to US schools, from the E-Rate program's public purchase records. Nothing about you is sent. */
export async function loadSellers(ctx: SourceContext, product = "Transceiver", now = new Date()): Promise<Account[]> {
  const p = SELLER_PRODUCTS.find((x) => x.id === product) ?? SELLER_PRODUCTS[0]!;
  // Forms for a year are filed until about March.
  const y = now.getUTCFullYear() - (now.getUTCMonth() < 4 ? 1 : 0), years = p.years === 2 ? [y - 1, y] : [y];
  const key = `usac:${p.id}:${years.join()}`, had = await ctx.cache?.get(key);
  if (had) return had as Account[];
  const c = withRetry(ctx, [1500], 60_000);
  const get = async <T>(set: string, q: Record<string, string>): Promise<T[]> => {
    const r = await c.fetch(`https://datahub.usac.org/resource/${set}.json?${new URLSearchParams(Object.entries(q).map(([k, v]) => [`$${k}`, v]))}`);
    if (!r.ok) throw new Error(`USAC returned ${r.status}`);
    return (await r.json()) as T[];
  };
  const pages = async <T>(set: string, q: Record<string, string>) => {
    const out: T[] = [];
    for (;;) { const r = await get<T>(set, { ...q, order: ":id", limit: "50000", offset: String(out.length) }); out.push(...r); if (r.length < 50_000) return out; }
  };
  const [lines, requests] = await Promise.all([
    Promise.all(years.map((x) => pages<SaleLine>("hbj5-2bpj", { select: "funding_request_number,form_version,organization_name,state,form_471_manufacturer_name,model_of_equipment,one_time_quantity", where: `form_471_product_name='${p.id}' AND funding_year='${x}'` }))),
    Promise.all(years.map((x) => pages<SaleRequest>("qdmp-ygft", { select: "funding_request_number,spin_name,form_471_frn_status_name", where: `funding_year='${x}' AND form_471_service_type_name like '%Internal%'` }))),
  ]).then((r) => r.map((l) => l.flat()) as [SaleLine[], SaleRequest[]]);
  const mine = new Set(lines.map((l) => l.funding_request_number)), used = requests.filter((r) => mine.has(r.funding_request_number));
  const names = [...new Set(used.flatMap((r) => r.spin_name ?? []))], cards: SellerCard[] = [];
  const parts = Array.from({ length: Math.ceil(names.length / 80) }, (_, i) => names.slice(i * 80, (i + 1) * 80));
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let l = parts.pop(); l; l = parts.pop()) cards.push(...await get<SellerCard>("xcy2-bdid", { select: "service_provider_name,doing_business_as_dba_,general_contact_name,general_contact_email,phone_number,physical_city,physical_state", where: `status='Active' AND service_provider_name in(${l.map((n) => `'${n.replace(/'/g, "''")}'`).join(",")})`, limit: "500" }));
  }));
  const out = sellerAccounts(p.id, years, lines, used, cards);
  await ctx.cache?.set(key, out);
  return out;
}
