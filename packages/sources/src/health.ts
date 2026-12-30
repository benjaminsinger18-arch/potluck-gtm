import { norm } from "@potluck/core";
import { cachedJson, type Source } from "./types";
import { cleanPhone, niceName } from "./discover/util";
import { isCommon, plainName } from "./records";
import { jobFit } from "./contacts";

const CARE = /\b(?:health\w*|medic\w*|hospitals?|clinics?|clinical|physicians?|doctors?|dental|dentists?|orthodont\w*|surg\w*|nurs(?:ing|es?)|hospice|therap\w*|rehab\w*|pharmac\w*|laborator\w*|diagnos\w*|radiolog\w*|imaging|optomet\w*|eye care|vision|pediatric\w*|cardiolog\w*|dermatolog\w*|urgent care|home care|behavioral|chiropract\w*|ambulance)\b/i;
type Npi = { results?: { basic?: Record<string, string>; addresses?: { address_purpose?: string; city?: string; state?: string; telephone_number?: string }[]; other_names?: { organization_name?: string }[]; taxonomies?: { desc?: string; primary?: boolean }[] }[] } | null;

/** Every US health care organization names an official and a phone number in this public register. */
export const careSource: Source = {
  id: "npi", label: "US health care register", emoji: "🩺",
  blurb: "For US hospitals, clinics, dentists and pharmacies: the phone number, the official in charge with their title, and what they do.",
  sends: "The company name and state, to the US government's NPI register, through Potluck's server. Others are skipped.",
  hosts: ["npiregistry.cms.hhs.gov"], browser: false, open: true,
  async run(a, ctx) {
    const name = plainName(a), key = norm(name), state = String(a.fields.state ?? "").trim().toUpperCase(), town = norm(String(a.fields.city ?? "")), known = /^[A-Z]{2}$/.test(state);
    if (!CARE.test(`${a.name} ${a.fields.industry ?? ""} ${a.fields.segment ?? ""}`) || key.length < 4 || (isCommon(name) && !known)) return {};
    const ask = name.replace(/,? (?:inc|llc|ltd|corp|co|p\.?c|pllc)\.?$/i, "").replace(/[^\p{L}\d&' -]+/gu, " ").trim();
    const j = (await cachedJson(ctx, `https://npiregistry.cms.hhs.gov/api/?${new URLSearchParams({ version: "2.1", enumeration_type: "NPI-2", organization_name: `${ask}*`, ...(known ? { state } : {}), limit: "50" })}`)) as Npi;
    const at = (r: NonNullable<NonNullable<Npi>["results"]>[number]) => r.addresses?.find((x) => x.address_purpose === "LOCATION") ?? r.addresses?.[0];
    const same = (j?.results ?? []).filter((r) => [r.basic?.organization_name, ...(r.other_names ?? []).map((n) => n.organization_name)].some((n) => n && norm(n) === key));
    const here = town ? same.filter((r) => norm(at(r)?.city ?? "") === town) : [], mine = here[0] ?? (known || new Set(same.map((r) => at(r)?.state)).size === 1 ? same[0] : undefined);
    if (!mine) return {};
    // A chain registers every location, often under a local owner. Only someone who signs for most of them speaks for the company.
    const signs = same.map((r) => norm(`${r.basic?.authorized_official_first_name ?? ""} ${r.basic?.authorized_official_last_name ?? ""}`)), chief = (n: string) => signs.filter((x) => x === n).length * 2 > signs.length;
    const b = mine.basic ?? {}, who = niceName([b.authorized_official_first_name, b.authorized_official_last_name].filter(Boolean).join(" ").toUpperCase()), title = niceName((b.authorized_official_title_or_position ?? "").toUpperCase()).replace(/\b(?:Ceo|Cfo|Coo|Cio|Cto|Cmo|Vp|Svp|Evp)\b/g, (m) => m.toUpperCase());
    const own = cleanPhone(b.authorized_official_telephone_number), desk = cleanPhone(at(mine)?.telephone_number), kind = mine.taxonomies?.find((t) => t.primary)?.desc;
    const sure = who.includes(" ") && chief(norm(who)) && /\b(?:chief|c[efio]o|president|owner|director|administrator|manager|partner|member|vp|vice|officer|founder|principal|head)\b/i.test(title);
    const fits = !!ctx.buyer && jobFit(title, ctx.buyer) >= 45;
    return { fields: {
      ...(sure ? { contact: who, contact_title: title, contact_source: "US health care register", contact_backup: fits ? "" : `${who} signs for them in the US health care register and can point you to the right person.` } : {}),
      ...(desk ? { phone: desk, phone_for: "Main line" } : own && sure ? { phone: own, phone_for: who } : {}),
      ...(kind ? { care_type: kind } : {}), ...(same.length > 1 ? { care_sites: same.length } : {}),
    } };
  },
};
