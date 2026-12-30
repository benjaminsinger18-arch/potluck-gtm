import { norm, rootDomain } from "@potluck/core";
import { cachedJson, type Source } from "./types";
import { cleanPhone, niceName } from "./discover/util";
import { emailStyle, NEVER, theirs } from "./contacts";
import { isName } from "./people";
import { isCommon, plainName } from "./records";

type Row = { legal_name?: string; dba_name?: string; phy_city?: string; phy_state?: string; phone?: string; email_address?: string; company_officer_1?: string; company_officer_2?: string; power_units?: string; total_drivers?: string; carrier_operation?: string; hm_ind?: string; mcs150_date?: string };
const bare = (n = "") => norm(n).replace(/^(?:the |trustees of (?:the )?)/, "").replace(/(?: (?:inc|incorporated|llc|l l c|ltd|lp|llp|corp|corporation|co|company))+$/, "").trim();
const YEARS = 4;

/** Their server slows down for everybody when asked too much at once: three questions at a time. */
let free = 3;
const queue: (() => void)[] = [];
async function turn<T>(job: () => Promise<T>): Promise<T> {
  if (free > 0) free--; else await new Promise<void>((go) => queue.push(go));
  try { return await job(); } finally { const next = queue.shift(); if (next) next(); else free++; }
}

/** How surely a row is this company. 0: someone else's, like a trucking firm run by one of its employees or graduates. */
export function sameCarrier(r: Row, name: string, domain: string | undefined, city = "", state = ""): number {
  const key = bare(name), names = [r.legal_name, r.dba_name].map(bare).filter(Boolean), mail = rootDomain(r.email_address?.split("@")[1] ?? ""), own = !!domain && mail === rootDomain(domain);
  const near = !!state && r.phy_state?.toUpperCase() === state.toUpperCase(), town = near && !!city && norm(r.phy_city ?? "") === norm(city);
  if (key.length < 3) return 0;
  const exact = names.includes(key), many = key.includes(" "), part = names.some((n) => (many ? ` ${n} `.includes(` ${key} `) : near && n.startsWith(`${key} `)));
  // Two companies may share a name. Their own email address, or the same town, settles it.
  if (!(exact ? own || (town && !isCommon(name)) : part && own)) return 0;
  return (exact ? 4 : 1) + (own ? 4 : 0) + (town ? 3 : near ? 1 : 0);
}

/** Any US company that runs its own trucks, a brewery or a university as much as a carrier, files who to call about them every two years. */
export const truckSource: Source = {
  id: "trucks", label: "Companies with trucks", emoji: "🚛",
  blurb: "For any US company that runs its own trucks or vans: a named officer, a phone number, a work email, trucks and drivers.",
  sends: "The company's name, state and web address, to the US Department of Transportation's open data.",
  hosts: ["data.transportation.gov"], browser: true,
  async run(a, ctx) {
    const f = a.fields, name = plainName(a), domain = rootDomain(a.domain ?? ""), state = String(f.state ?? "").trim(), city = String(f.city ?? "").trim(), land = norm(String(f.country ?? ""));
    if (bare(name).length < 3 || (land && !/^(?:us|usa|united states.*|ca|canada)$/.test(land))) return {};
    const like = bare(name).toUpperCase().split(" ").filter((w) => w !== "AND").join("%"), short = /^[a-z]{2}$/i.test(state) && city;
    const where = [domain ? `upper(email_address) like '%@${domain.toUpperCase().replace(/[^A-Z\d.-]/g, "")}'` : "", short && !isCommon(name) ? `(phy_state='${state.toUpperCase()}' and upper(legal_name) like '${like.replace(/[^\p{L}\d%]/gu, "")}%')` : ""].filter(Boolean).join(" or ");
    if (!where) return {};
    const once = (url: string) => turn(async () => (ctx.signal?.aborted ? null : cachedJson(ctx, url, undefined, 12_000))), ask = (url: string) => once(url).catch((e: Error) => { if (ctx.signal?.aborted || !/too long|returned (?:429|5)/.test(e.message)) throw e; return once(url); });
    const rows = ((await ask(`https://data.transportation.gov/resource/az4n-8mr2.json?${new URLSearchParams({ $select: "legal_name,dba_name,phy_city,phy_state,phone,email_address,company_officer_1,company_officer_2,power_units,total_drivers,carrier_operation,hm_ind,mcs150_date", $where: `status_code='A' and (${where})`, $order: "mcs150_date DESC", $limit: "50" })}`)) ?? []) as Row[];
    // Everybody there who ever filed shows how the company writes its addresses, whoever the filing was for.
    const boxes = rows.filter((r) => domain && rootDomain(r.email_address?.split("@")[1] ?? "") === domain).map((r) => ({ email: r.email_address!.trim().toLowerCase(), names: [r.company_officer_1, r.company_officer_2].map((n) => niceName((n ?? "").trim())).filter(isName) }));
    const style = emailStyle(boxes.flatMap(({ email, names }) => { const n = names.find((x) => theirs(x, email)); return n ? [{ name: n, email }] : []; }), boxes.map((b) => b.email)), hint = style ? { email_style: style } : {};
    // An old filing names people who have left.
    const since = `${new Date().getFullYear() - YEARS}`, best = rows.filter((r) => (r.mcs150_date ?? "") >= since).map((r) => ({ r, n: sameCarrier(r, name, domain, city, state) })).filter((x) => x.n).sort((x, y) => y.n - x.n || Number(y.r.power_units ?? 0) - Number(x.r.power_units ?? 0))[0];
    if (!best) return style ? { fields: hint } : {};
    const { r } = best, box = r.email_address?.trim().toLowerCase() ?? "", mail = domain && rootDomain(box.split("@")[1] ?? "") === domain && !NEVER.test(box.split("@")[0]!.replace(/[._-]+/g, " ")) ? box : "", phone = cleanPhone(r.phone);
    const people = [r.company_officer_1, r.company_officer_2].map((n) => niceName((n ?? "").trim())).filter(isName), who = people.find((p) => mail && theirs(p, mail)) ?? people[0], direct = !!who && !!mail && theirs(who, mail);
    const title = "Officer on the US truck register", trucks = Number(r.power_units), drivers = Number(r.total_drivers), ways = [phone, mail].filter(Boolean).join(", ");
    return {
      fields: {
        ...hint,
        ...(who ? { contact: who, contact_title: title, contact_source: "US truck register", contact_backup: `${who} signs for the company's trucks and can point you to the right person.` } : {}),
        ...(phone ? { phone, phone_for: "Truck fleet office" } : {}), ...(mail ? { email: mail, email_for: direct ? `${who}, truck fleet` : "Truck fleet contact" } : {}),
        // One yard of a big company says nothing about the whole fleet.
        ...(best.n >= 8 && trucks > 0 ? { power_units: trucks, ...(drivers > 0 ? { drivers } : {}), ...(r.carrier_operation === "A" ? { interstate: true } : {}), ...(r.hm_ind === "Y" ? { hazmat: true } : {}) } : {}),
      },
      ...(ways ? { lists: { other_contacts: [`${direct ? `${who}, ${title}` : "Truck fleet contact, US truck register"}: ${ways}`] } } : {}),
    };
  },
};
