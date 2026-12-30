import { norm, type Account, type FieldValue } from "@potluck/core";
import type { Source, SourceContext } from "./types";
import { cleanPhone, niceName } from "./discover/util";

/** One line of the file scripts/credit-unions.mjs makes. */
type Row = [id: number, name: string, names: string, city: string, state: string, phone: string, year: number, members: number, assets: number, deposits: number, loans: number, late: number, business: number, staff: number, branches: number, income: number];
interface File { date: string; rows: Row[] }

const KIND = /\bcredit unions?\b|\b[fe]?cu\b/i;
/** "Navy Federal Credit Union", "NAVY FCU" and "Navy" are one name here. */
const bare = (n: string) => norm(n.replace(/&/g, " and ").replace(/\b(?:federal |state |employees'? )?credit union\b|\bf\.?c\.?u\.?\b|\be?cu\b|\bfederal\b|\binc\b\.?|^the\s/gi, " "));

let file: Promise<File> | undefined;
/** The app's own copy, so nobody is told which credit union you look up. */
const load = (ctx: SourceContext) => (file ??= (async () => {
  const at = `${"location" in globalThis ? "" : "https://potluck-gtm.vercel.app"}/credit-unions.json`, r = await ctx.fetch(at);
  if (!r.ok) throw new Error("The credit union list didn't load");
  return (await r.json()) as File;
})().catch((e: unknown) => { file = undefined; throw e; }));

/** The one credit union this is, or none: many share a name, so the state and town have to agree when they are known. */
export function findUnion(a: Account, rows: Row[]): Row | undefined {
  const key = bare(a.name), state = String(a.fields.state ?? "").trim().toUpperCase(), town = norm(String(a.fields.city ?? "")), site = (a.domain ?? "").toLowerCase().replace(/^www\./, "");
  const all = rows.filter((r) => [r[1], ...r[2].split("|")].some((n) => n && ((key.length > 1 && bare(n) === key) || (site && n.toLowerCase() === site))));
  const here = /^[A-Z]{2}$/.test(state) ? all.filter((r) => r[4] === state) : all;
  return here.length === 1 ? here[0] : town ? (here.filter((r) => norm(r[3]) === town).length === 1 ? here.find((r) => norm(r[3]) === town) : undefined) : undefined;
}

/** Official numbers every US credit union files each quarter. */
export const creditUnionSource: Source = {
  id: "ncua", label: "US credit union facts (NCUA)", emoji: "🏦",
  blurb: "For US credit unions: head office phone, members, staff, assets, deposits, late loans and branches.",
  sends: "Nothing. The official list comes with Potluck and is searched on your device.",
  hosts: [], browser: true,
  async run(a, ctx) {
    if (!KIND.test(`${a.name} ${a.fields.industry ?? ""} ${a.fields.segment ?? ""} ${a.domain ?? ""}`)) return {};
    const f = await load(ctx), r = findUnion(a, f.rows);
    if (!r) return {};
    const [id, , , city, state, tel, year, members, assets, deposits, loans, late, business, staff, branches, income] = r, phone = cleanPhone(tel), share = (n: number) => Math.round((n / loans) * 1000) / 10;
    const fields: Record<string, FieldValue> = { ncua_charter: id, city: niceName(city), state, country: "US", bank_facts_date: f.date, net_income_usd: income };
    if (phone) { fields.phone = phone; fields.phone_for = "Head office"; }
    for (const [k, v] of Object.entries({ founded: year, members, total_assets_usd: assets, deposits_usd: deposits, business_loans_usd: business, employees: staff, offices: branches })) if (v) fields[k] = v;
    if (loans) { fields.bad_loans_pct = share(late); if (business) fields.business_loan_share_pct = share(business); }
    return { fields };
  },
};
