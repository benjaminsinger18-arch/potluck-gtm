import { cachedJson } from "../types";
import type { Discoverer, FindQuery, Target } from "./types";
import { box, cleanPhone, cleanSite, milesBetween, near, niceName, withRetry } from "./util";

type Row = Record<string, string | undefined>;
interface Register {
  host: string; set: string;
  /** Null when this register has nothing for that business or place. Otherwise the Socrata question. */
  ask(q: FindQuery): Record<string, string> | null;
  row(r: Row, q: FindQuery): Partial<Target> & { id: string; name: string; who?: string; title?: string; email?: string } | null;
}

const lit = (s: string) => `'${s.replace(/'/g, "''")}'`;
const inState = (q: FindQuery, s: string) => (q.place.state === s && q.place.city ? `upper(city)=${lit(q.place.city.toUpperCase())}` : null);
/** "DOE SMITH, JANE A." and "JANE A DOE" both give "Jane Doe Smith" or "Jane Doe". */
export function personName(v?: string): string | undefined {
  const [last, first] = (v ?? "").split(",").map((x) => x.trim()), whole = (first ? `${first} ${last}` : last ?? "").replace(/\s+[A-Z]\.?(?=\s|$)/g, "").replace(/\s+/g, " ").trim();
  return /^\p{L}[\p{L}.'-]+( \p{L}[\p{L}.'-]*){1,3}$/u.test(whole) && !/\b(llc|inc|corp|company|co|trust)\b/i.test(whole) ? niceName(whole.toUpperCase()) : undefined;
}
/** What each trade is called in a register, or in a company's own name. */
const TRADES: Record<string, RegExp> = {
  builder: /general|residential|framing|carpentry|construction|builder|remodel|contract/i, roofer: /roof/i, plumber: /plumb/i, electrician: /electric/i,
  hvac: /hvac|heat|air.?cond|cooling|refrig/i, landscaper: /landscap|lawn|irrigation|tree/i,
};
const words: Record<string, string[]> = { roofer: ["ROOF"], plumber: ["PLUMB"], electrician: ["ELECTRIC"], hvac: ["HVAC", "HEATING", "COOLING"], landscaper: ["LANDSCAP", "LAWN"] };
const like = (cols: string[], cat: string) => (words[cat] ? `(${cols.flatMap((c) => words[cat]!.map((w) => `upper(${c}) like '%25${w}%25'`)).join(" OR ")})` : null);

const REGISTERS: Register[] = [
  { host: "data.wa.gov", set: "m8qx-ubtq",
    ask: (q) => { const c = inState(q, "WA"), t = TRADES[q.category.id]; if (!c || !t) return null; return { $where: [c, "contractorlicensestatus='ACTIVE'", like(["businessname", "specialtycode1desc", "contractorlicensetypecodedesc"], q.category.id)].filter(Boolean).join(" AND "), $limit: "500" }; },
    row: (r) => (r.contractorlicensenumber && r.businessname ? { id: r.contractorlicensenumber, name: r.businessname.replace(/^\W+/, ""), phone: r.phonenumber, address: r.address1, city: r.city, state: r.state, zip: r.zip, who: personName(r.primaryprincipalname), title: "Principal" } : null) },
  { host: "data.oregon.gov", set: "g77e-6bhs",
    ask: (q) => { const c = inState(q, "OR"), t = TRADES[q.category.id]; if (!c || !t) return null; return { $where: [c, like(["full_name"], q.category.id)].filter(Boolean).join(" AND "), $limit: "500" }; },
    row: (r) => (r.license_number && r.full_name ? { id: r.license_number, name: r.full_name, phone: r.phone_number, address: r.address, city: r.city, state: r.state, zip: r.zip_code, who: personName(r.rmi_name), title: "Responsible manager" } : null) },
  { host: "data.texas.gov", set: "bc5r-88dy",
    ask: (q) => { const c = inState(q, "TX"); return c && q.category.id === "childcare" ? { $where: `${c} AND operation_type='Licensed Center' AND operation_status='Y'`, $limit: "500" } : null; },
    row: (r) => (r.operation_id && r.operation_name ? { id: r.operation_id, name: r.operation_name, phone: r.phone_number, website: r.website_address, address: r.address_line, city: r.city, state: r.state, zip: r.zipcode, who: personName(r.administrator_director_name), title: "Director", email: r.email_address } : null) },
  { host: "data.cityofnewyork.us", set: "43nn-pn8j",
    ask: (q) => {
      if (!["restaurant", "cafe"].includes(q.category.id) || milesBetween(q.place, { lat: 40.72, lon: -73.95 }) > 15) return null;
      const b = box(q.place, q.miles), f = "camis,dba,boro,building,street,zipcode,phone,latitude,longitude";
      return { $select: f, $group: f, $where: `latitude::number between ${b.south} and ${b.north} AND longitude::number between ${b.west} and ${b.east}${q.category.id === "cafe" ? " AND cuisine_description='Coffee/Tea'" : " AND cuisine_description!='Coffee/Tea'"}`, $limit: "500" };
    },
    row: (r) => (r.camis && r.dba ? { id: r.camis, name: r.dba, phone: r.phone, address: `${r.building ?? ""} ${r.street ?? ""}`, city: r.boro, state: "NY", zip: r.zipcode, lat: Number(r.latitude), lon: Number(r.longitude) } : null) },
  { host: "health.data.ny.gov", set: "vn5v-hh5r",
    ask: (q) => { const kind = ({ "senior-care": "Residential Health Care Facility - SNF", doctor: "Diagnostic and Treatment Center" } as Record<string, string>)[q.category.id], c = inState(q, "NY"); return kind && c ? { $where: `${c} AND description=${lit(kind)}`, $limit: "500" } : null; },
    row: (r) => (r.fac_id && r.facility_name ? { id: r.fac_id, name: r.facility_name, phone: r.fac_phone, website: r.fac_website, address: r.address1, city: r.city, state: "NY", zip: r.fac_zip, lat: Number(r.latitude), lon: Number(r.longitude) } : null) },
];

/** Public license registers. Many name the person in charge, which the map never does. */
export const registerFinder: Discoverer = {
  id: "registers", label: "State and city registers", hosts: REGISTERS.map((r) => r.host), browser: true,
  supports: (c) => c.id in TRADES || ["childcare", "restaurant", "cafe", "senior-care", "doctor"].includes(c.id),
  async find(q, raw) {
    if (q.place.country !== "US") return [];
    const ctx = withRetry(raw), out = new Map<string, Target>();
    for (const g of REGISTERS) {
      const p = g.ask(q);
      if (!p) continue;
      const url = `https://${g.host}/resource/${g.set}.json?${Object.entries(p).map(([k, v]) => `${k}=${encodeURIComponent(v.replace(/%25/g, "%"))}`).join("&")}`;
      const rows = (await cachedJson(ctx, url)) as Row[] | null;
      if (!Array.isArray(rows)) throw new Error("Unexpected answer");
      for (const r of rows) {
        const x = g.row(r, q);
        if (!x || out.has(`${g.set}-${x.id}`)) continue;
        const spot = Number.isFinite(x.lat) && x.lat ? { lat: x.lat, lon: x.lon } : {}, email = x.email?.trim().toLowerCase();
        const fields = { ...(x.who ? { contact: x.who, contact_title: x.title!, ...(x.phone ? { phone_for: "Company number" } : {}) } : {}), ...(email && /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(email) ? { email } : {}) };
        const t = near({ id: `${g.set}-${x.id}`, name: niceName(x.name), sources: ["registers"], ...Object.fromEntries(Object.entries({ phone: cleanPhone(x.phone), website: cleanSite(x.website), address: x.address?.trim() && niceName(x.address), city: x.city && niceName(x.city), state: x.state, zip: x.zip?.slice(0, 5) }).filter(([, v]) => v)), ...spot, ...(Object.keys(fields).length ? { extra: { fields, lists: {} } } : {}) }, q.place, q.miles);
        if (t) out.set(t.id, t);
      }
    }
    return [...out.values()];
  },
};
