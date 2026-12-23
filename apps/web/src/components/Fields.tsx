import { Fragment } from "react";
import type { Account } from "@potluck/core";
import { SOURCES } from "@potluck/sources";

/** Plain names for known columns. Any other column keeps the name you gave it. */
export const NAMES: Record<string, string> = {
  contact: "Contact", contact_title: "Title", contact_source: "Contact from", email: "Email", phone: "Phone", linkedin: "LinkedIn", about: "About", trigger: "Why now", trigger_date: "When", source: "Source", careers_page: "Careers", site_hiring: "Hiring", employees: "Employees", industry: "Industry", segment: "Type", need: "Need",
  net_type: "Network type", city: "City", state: "State", country: "Country", asn: "ASN", ix_count: "Exchanges", fac_count: "Data centers", data_centers: "Own data centers", footprint: "Sites", max_port_g: "Fastest port (G)", total_port_g: "All fast ports (G)", new_ports: "New ports", traffic: "Traffic",
  school_buyers: "School buyers", optics_sold: "Transceivers sold", third_party_optics: "Third-party ones", third_party_buyers: "Third-party buyers", units_sold: "Units sold", sells_in: "Sells in", strength: "Proof, 0 to 4", found_in: "Found in",
  email_provider: "Email provider", open_roles: "Open jobs", job_board: "Job board", tech: "Tools", news: "News", role_emails: "Shared inboxes", jobs: "Jobs", notes: "Notes", keyword_hits: "Keywords found",
};
const FIRST = ["trigger", "trigger_date", "source", "contact", "contact_title", "email", "phone", "contact_source", "segment", "about", "need", "linkedin", "careers_page", "site_hiring"];
const rank = (k: string) => { const i = FIRST.indexOf(k); return i < 0 ? FIRST.length : i; };
/** Kept with the company, but not worth a line: an id, a tick, and the email text, which has its own place in Drafts. */
const HIDDEN = new Set(["place_id", "email_subject", "email_body", "site_checked"]);
const link = (v: unknown) => (typeof v === "string" && /^https?:\/\/\S+$/.test(v) ? v : null);

export const fieldsOf = (a: Account) => Object.entries(a.fields).filter(([k, v]) => !k.startsWith("_src_") && !HIDDEN.has(k) && v !== "" && v != null).sort(([x], [y]) => rank(x) - rank(y));

export function FieldList({ a }: { a: Account }) {
  return (
    <dl className="mb-5 grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
      {fieldsOf(a).map(([k, v]) => <Fragment key={k}><dt className="truncate text-mute">{NAMES[k] ?? k}</dt><dd className="min-w-0 break-words" title={a.fields[`_src_${k}`] ? `From ${SOURCES.find((x) => x.id === a.fields[`_src_${k}`])?.label ?? a.fields[`_src_${k}`]}` : undefined}>
        {link(v) ? <a href={link(v)!} target="_blank" rel="noreferrer noopener" className="text-rind hover:underline">{link(v)!.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}</a> : v === true ? "Yes" : v === false ? "No" : String(v)}</dd></Fragment>)}
    </dl>
  );
}
