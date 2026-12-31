import { useState, type ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import type { Account, Rule, SignalEvent } from "@potluck/core";
import { SOURCES } from "@potluck/sources";
import { colleagueWay } from "@/lib/reach";
import { cn, sayDay } from "@/lib/utils";
import { LinkedInIcon } from "./LinkedInIcon";

/** Plain names for known columns. Any other column keeps the name you gave it. */
export const NAMES: Record<string, string> = {
  contact: "Contact", contact_title: "Title", contact_source: "Contact from", contact_linkedin: "Their LinkedIn", phone_for: "Phone for", email_for: "Email for", contact_page: "Contact page", email_likely: "Likely email, not confirmed", main_phone: "Main line", email_style: "Email style", email: "Email", phone: "Phone", linkedin: "LinkedIn", about: "About", trigger: "Why now", trigger_date: "When", source: "Source", careers_page: "Careers", site_hiring: "Hiring", employees: "Employees", industry: "Industry", segment: "Type", need: "Need",
  net_type: "Network type", city: "City", state: "State", country: "Country", asn: "ASN", ix_count: "Exchanges", fac_count: "Data centers", data_centers: "Own data centers", footprint: "Sites", max_port_g: "Fastest port (G)", total_port_g: "All fast ports (G)", new_ports: "New ports", traffic: "Traffic",
  school_buyers: "School buyers", optics_sold: "Transceivers sold", third_party_optics: "Third-party ones", third_party_buyers: "Third-party buyers", units_sold: "Units sold", sells_in: "Sells in", strength: "Proof, 0 to 4", found_in: "Found in",
  power_units: "Trucks", drivers: "Drivers", interstate: "Crosses state lines", hazmat: "Carries hazardous goods", builds: "Builds", ai_models: "AI models", ai_datasets: "AI datasets", ai_top: "Top AI model", ai_downloads: "Top AI model, monthly downloads", other_contacts: "Others you can try", members: "Members", care_type: "Kind of care", care_sites: "Registered locations", people: "People", total_assets_usd: "Assets", deposits_usd: "Deposits", offices: "Branches", loan_growth_pct: "Loan growth, 1 year %", deposit_growth_pct: "Deposit growth, 1 year %", cost_to_income_pct: "Cost to income %", roa_pct: "Return on assets %", business_loans_usd: "Business loans", business_loan_share_pct: "Business share of loans %", months_since_merger: "Months since merger", focus: "Focus", charter_type: "Charter", bank_facts_date: "Bank facts as of", fdic_cert: "FDIC number",
  web_rank: "Website rank", web_trend: "Website visits", wiki_views: "Wikipedia readers, last month", wiki_trend: "Wikipedia interest", staff_band: "Staff", sales_eur: "Yearly sales, euros", sales_year: "Sales year", open_offices: "Open offices", bankrupt: "Bankrupt", website_since: "Website since", legal_name: "Legal name", parent: "Parent company", founded: "Founded", ticker: "Stock", app_name: "iPhone app", app_rating: "App rating", app_ratings: "App ratings", app_updated: "App updated", fed_contracts_usd: "Federal contracts, 2 years", agencies: "Agencies", headlines: "Headlines",
  recalls_3y: "Recalls, 3 years", last_recall: "Last recall", recalls: "Recalls", trials_active: "Trials running", trials: "Trials", yearly_income_usd: "Yearly income", filing_year: "Tax year", net_income_usd: "Profit this year", bad_loans_pct: "Late loans %", branches_opened_1y: "Branches opened, 1 year", branches_closed_1y: "Branches closed, 1 year", new_branches: "New branches", acquired: "Bought",
  product_recalls_3y: "Product recalls, 3 years", last_product_recall: "Last product recall", product_recalls: "Product recalls", npm_packages: "Developer packages", npm_top: "Top package", npm_weekly: "Top package, weekly downloads",
  plants: "Plants", plant_towns: "Plants in", plant_inspections_5y: "Plant inspections, 5 years", epa_fines_5y_usd: "Pollution fines, 5 years", research_grants_5y: "Research grants, 5 years", research_grants_usd: "Research grant money", last_grant: "Last research grant", grants: "Research grants",
  github_org: "GitHub", github_repos: "Public projects", github_stars: "GitHub stars", github_active_30d: "Active projects, 30 days", languages: "Languages", hn_mentions: "Hacker News stories", mentions: "Hacker News", new_subdomains_90d: "New web pages, 90 days", subdomains: "New pages",
  email_provider: "Email provider", open_roles: "Open jobs", job_board: "Job board", tech: "Tools", news: "News", role_emails: "Shared inboxes", jobs: "Jobs", notes: "Notes", keyword_hits: "Keywords found",
};
/** A column's name for people: ours when we know it, else yours with a capital and no underscores. */
export const nameOf = (k: string) => NAMES[k] ?? k.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
/** A change with the column's plain name. */
export const sayChange = (e: SignalEvent) => sayRaw(e).replace(/\b\d{4}-\d{2}-\d{2}\b/g, sayDay);
const sayRaw = (e: SignalEvent) => (!e.field ? e.detail : e.detail.startsWith(`${e.field}:`) ? nameOf(e.field) + e.detail.slice(e.field.length) : e.detail.replace(e.field, nameOf(e.field).toLowerCase()));
const FIRST = ["trigger", "trigger_date", "source", "contact", "contact_title", "email", "phone", "contact_source", "segment", "about", "need", "linkedin", "careers_page", "site_hiring"];
const rank = (k: string) => { const i = FIRST.indexOf(k); return i < 0 ? FIRST.length : i; };
/** Kept with the company, but not worth a line: an id, a tick, and the email text, which has its own place in Drafts. */
const HIDDEN = new Set(["place_id", "email_subject", "email_body", "site_checked", "fdic_cert", "ncua_charter", "contact_backup", "contact_checked", "contact_web", "contact_page_for"]);
const link = (v: unknown) => (typeof v === "string" && /^https?:\/\/\S+$/.test(v) ? v : null);

/** The FDIC's letters for who watches over a bank. */
export const CHARTER: Record<string, string> = { N: "National bank", NM: "State bank", SM: "State bank, in the Federal Reserve", SI: "State savings bank", SB: "Federal savings bank", SL: "State savings and loan", OI: "Foreign bank branch" };
const show = (k: string, v: unknown) => (k === "charter_type" && CHARTER[String(v)] ? CHARTER[String(v)] : v === true ? "Yes" : v === false ? "No" : typeof v === "number" && /_usd$/.test(k) ? new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 }).format(v) : String(v).replace(/\b\d{4}-\d{2}-\d{2}\b/g, sayDay));
export const fieldsOf = (a: Account) => Object.entries(a.fields).filter(([k, v]) => !k.startsWith("_src_") && !HIDDEN.has(k) && v !== "" && v != null).sort(([x], [y]) => rank(x) - rank(y));

/** Potluck's own bookkeeping. The numbers and names it belongs to are under "Who to reach", with whose they are. */
const PLUMBING = new Set(["contact_source", "contact_linkedin", "phone_for", "email_for", "email_style", "email_likely", "main_phone", "contact_page", "bank_facts_date", "city", "state", "country", "place_types"]);
const LINE = "flex items-baseline justify-between gap-6 py-2.5";
/** Short facts, one line each. Few and short lists sit on a line too. */
const short = (l: string[]) => l.length <= 6 && l.join(", ").length <= 44;
const listsOf = (a: Account) => Object.entries(a.lists ?? {}).filter(([k, l]) => l.length && k !== "other_contacts" && k !== "role_emails" && k !== "notes");

export function FieldList({ a, skip = [], more = [] }: { a: Account; /** Already on screen. */ skip?: string[]; /** Lines of the screen's own. */ more?: [string, string][] }) {
  const place = [a.fields.city, a.fields.state, a.fields.country === "US" ? "" : a.fields.country].filter(Boolean).join(", ");
  const rows: [string, ReactNode, string?][] = [
    ...(place ? [["Location", place] as [string, string]] : []), ...more,
    ...fieldsOf(a).filter(([k]) => !skip.includes(k) && !PLUMBING.has(k) && !(k === "industry" && a.fields.segment)).map(([k, v]): [string, ReactNode, string?] => {
      const [name, value] = pct(nameOf(k), show(k, v)), src = a.fields[`_src_${k}`], at = link(v);
      return [name, at ? <a href={at} target="_blank" rel="noreferrer noopener" title={at} aria-label={`Open ${value}`} className={cn("inline-flex items-center gap-1 font-medium hover:underline", /linkedin\.com/.test(at) ? "text-linkedin" : "text-rind")}>Open <ExternalLink size={12} aria-hidden /></a> : value, src ? `From ${SOURCES.find((x) => x.id === src)?.label ?? src}` : undefined];
    }),
    ...listsOf(a).filter(([, l]) => short(l)).map(([k, l]): [string, string] => [nameOf(k), l.join(", ").replace(/\b\d{4}-\d{2}-\d{2}\b/g, sayDay)]),
  ];
  return <dl className="mb-6 divide-y divide-line border-y border-line text-sm">{rows.map(([name, value, from]) => <div key={name} className={typeof value === "string" && value.length > 70 ? "py-2.5" : LINE} title={from}><dt className="shrink-0 text-mute">{name}</dt><dd className={cn("min-w-0 break-words", typeof value === "string" && value.length > 70 ? "mt-1" : cn("text-right font-medium", name === "Industry" && "first-letter:uppercase"))}>{value}</dd></div>)}</dl>;
}

/** The longer lists: people, news, jobs. A few lines, the rest on a press. */
export function Lists({ a }: { a: Account }) {
  const [open, setOpen] = useState("");
  return <>{listsOf(a).filter(([, l]) => !short(l)).map(([k, l]) => {
    const some = open === k ? l.slice(0, 60) : l.slice(0, 5);
    return (
      <section key={k} className="mb-6"><h3 className="mb-2 text-xs font-semibold text-mute">{nameOf(k)}</h3>
        <ul className="divide-y divide-line border-y border-line text-sm">{some.map((x, i) => { const cut = k === "people" ? x.indexOf(", ") : -1; return <li key={`${i}-${x}`} className={cut > 0 ? LINE : "py-2.5"}>{cut > 0 ? <><a href={colleagueWay(a, x.slice(0, cut)).href} target="_blank" rel="noreferrer noopener" aria-label={`${x.slice(0, cut)} on LinkedIn`} className="inline-flex shrink-0 items-baseline gap-1.5 font-medium text-linkedin hover:underline"><LinkedInIcon size={13} className="translate-y-0.5" aria-hidden />{x.slice(0, cut)}</a><span className="min-w-0 text-right text-mute">{x.slice(cut + 2).replace(/[\s,]+$/, "")}</span></> : x}</li>; })}</ul>
        {l.length > 5 && <button type="button" className="tap mt-2 text-xs font-semibold text-rind hover:underline" onClick={() => setOpen(open === k ? "" : k)}>{open === k ? "Show less" : `Show all ${l.length}`}</button>}
      </section>
    );
  })}</>;
}

const big = (v: unknown) => { const n = Number(v); return v !== "" && v !== null && typeof v !== "boolean" && Number.isFinite(n) ? n.toLocaleString("en-US", Math.abs(n) >= 1e5 ? { notation: "compact" } : { maximumFractionDigits: 2, useGrouping: Math.abs(n) >= 1e4 }) : String(v ?? ""); };
/** "Late loans %" and "2" → "Late loans" and "2%": the sign belongs to the number. Words stay as they are. */
export function pct(name: string, value: string): [string, string] {
  return / %$/.test(name) ? [name.slice(0, -2), value.replace(/(\d)(\+?)$/, "$1%$2")] : [name, value];
}
/** A ranking rule the way you would say it: "Assets: 250M to 3B", not the column code. */
export function sayRule(r: Rule): string {
  const label = nameOf(r.field), name = pct(label, "")[0], all = (Array.isArray(r.value) ? r.value : [r.value]).map((v) => pct(label, big(v))[1]), any = all.join(" or ");
  switch (r.op) {
    case "between": return `${name}: ${all[0]} to ${all[1] ?? "?"}`;
    case "gte": return `${name}: ${any} or more`;
    case "lte": return `${name}: ${any} or less`;
    case "eq": case "in": return `${name}: ${any}`;
    case "neq": return `${name}: not ${any}`;
    case "contains": case "listHas": return `${name}: mentions ${any}`;
    case "listCount": return `${name}: ${any} or more listed`;
    case "exists": return `${name}: known`;
    case "missing": return `${name}: not known`;
    case "truthy": return `${name}: yes`;
  }
}
