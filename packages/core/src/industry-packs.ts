import type { OverrideRule, Rule } from "./types";
import type { Template } from "./drafts";
import type { FeatureDef } from "./lookalike";

/**
 * Industry and audience packs. Source: docs/industry-research.md (endpoints checked 2026-12-08).
 * Rules only fire when an account has the field, from a CSV column or a data source.
 * Leave a rule in place even if you have no data for it yet: it simply scores 0.
 */

/** A free place to look for this industry's buying signals. */
export interface Lookup {
  source: string;
  what: string;
  /** "none" = open, "free-key" = free sign-up key. */
  auth: "none" | "free-key";
  /** true = the browser can call it directly; false = needs the local CLI bridge. */
  browser: boolean;
  url: string;
}

export interface PackMeta {
  /** "you" = packs for who is using Potluck; "sell" = packs for the industry you sell into. */
  group: "you" | "sell";
  channels: string[];
  personas: string[];
  compliance: string[];
  look: Lookup[];
}

export interface PackDef extends PackMeta {
  id: string;
  name: string;
  emoji: string;
  blurb: string;
  sources: string[];
  rules: Rule[];
  overrides?: OverrideRule[];
  templates?: Template[];
  lookalike: FeatureDef[];
}

let n = 0;
const r = (label: string, field: string, op: Rule["op"], value: Rule["value"], points: number): Rule => ({ id: `r${++n}`, label, field, op, value, points });

const n2 = (v: unknown): number | null => { const n = typeof v === "number" ? v : Number(String(v ?? "").replace(/,/g, "")); return Number.isFinite(n) ? n : null; };

/** The number range a numeric rule matches, or null for rules that aren't a plain range. */
function rangeOf(r: Rule): [number, number] | null {
  if (r.op === "gte") { const t = n2(r.value); return t === null ? null : [t, Infinity]; }
  if (r.op === "lte") { const t = n2(r.value); return t === null ? null : [-Infinity, t]; }
  if (r.op === "between" && Array.isArray(r.value)) {
    const a = n2(r.value[0]), b = n2(r.value[1]);
    return a === null || b === null ? null : [Math.min(a, b), Math.max(a, b)];
  }
  return null;
}

/**
 * The highest score one company can really reach: enabled rules only, and on a field where every rule is a
 * number range, only ranges that can hold the same value at once count together (a company can't be both
 * 10-49 and 50-1000 staff).
 */
export function maxScore(rules: Rule[]): number {
  const on = rules.filter((r) => r.enabled !== false && r.points > 0);
  const byField = new Map<string, Rule[]>();
  for (const r of on) byField.set(r.field, [...(byField.get(r.field) ?? []), r]);
  let max = 0;
  for (const group of byField.values()) {
    const ranges = group.map(rangeOf);
    if (ranges.some((x) => x === null)) { max += group.reduce((s, r) => s + r.points, 0); continue; }
    const rs = ranges as [number, number][];
    const points = [...new Set(rs.flat().filter(Number.isFinite))];
    if (!points.length) points.push(0);
    max += Math.max(...points.map((v) => group.reduce((s, r, i) => s + (v >= rs[i]![0] && v <= rs[i]![1] ? r.points : 0), 0)));
  }
  return max;
}

/** Tier cutoffs scale with what a pack can score: A at 55% of the max, B at 35%. */
export function tiersFor(rules: Rule[]) {
  const max = maxScore(rules);
  return { A: Math.round(max * 0.55), B: Math.round(max * 0.35) };
}

const CAN_SPAM = "US cold email: CAN-SPAM (real postal address, working opt-out, honest subject)";
const EU = "EU/UK contacts: lawful basis (legitimate interest) and an Art. 14 notice; Germany needs opt-in";

export const AUDIENCE_PACKS: PackDef[] = [
  {
    id: "college-club", group: "you", name: "College club or student org", emoji: "🎓",
    blurb: "Find sponsors and recruiting partners: companies hiring students near campus.",
    sources: ["jobs", "dns", "wikidata"],
    channels: ["Career fair contacts", "Alumni at the company", "University recruiting team inbox", "LinkedIn", "Local chamber of commerce"],
    personas: ["University recruiting lead", "Campus recruiter", "Employer brand manager", "Community or CSR manager", "Local business owner"],
    compliance: ["Follow your school's sponsorship and logo rules", "No mass email to student lists you didn't collect", CAN_SPAM],
    look: [
      { source: "Greenhouse / Lever / Ashby job boards", what: "Intern and new-grad roles", auth: "none", browser: true, url: "https://boards-api.greenhouse.io/v1/boards/{token}/jobs" },
      { source: "College Scorecard", what: "Schools near you and what they teach", auth: "free-key", browser: true, url: "https://api.data.gov/ed/collegescorecard/v1/schools" },
      { source: "Wikidata", what: "Company size, HQ and industry", auth: "none", browser: true, url: "https://query.wikidata.org/sparql" },
    ],
    rules: [
      r("Hiring interns or new grads", "jobs", "listHas", ["intern", "new grad", "graduate", "entry level", "co-op", "apprentice"], 30),
      r("Hiring in your field", "jobs", "listHas", ["engineer", "analyst", "designer", "marketing", "research"], 15),
      r("Office near campus", "state", "in", [], 20),
      r("Big enough to sponsor (200+ people)", "employees", "gte", 200, 15),
      r("Alumni work there", "alumni", "gte", 1, 15),
      r("Sponsored student groups before", "past_sponsor", "truthy", undefined, 10),
    ],
    templates: [
      { id: "sponsor", label: "Sponsorship ask", when: { list: "jobs" }, subject: "{{product}} x {{name}}: meet the students you're hiring", body: "Hi {{first_name | there}},\n\nI lead {{product}}. {{valueProp}}.\n\nSaw {{name}} is hiring for {{list:jobs}}. Our members are the people you're looking for, and we'd love {{name}} at our next event.\n\nCould we send you our sponsor options? They start small." },
      { id: "default", label: "Default", subject: "Partnering with {{product}}", body: "Hi {{first_name | there}},\n\nI lead {{product}}. {{valueProp}}.\n\nWe're looking for a few partners this semester and {{name}} came up first. Open to a 15-minute call?" },
    ],
    lookalike: [{ field: "employees", buckets: [50, 200, 1000, 5000] }, { field: "industry" }, { field: "state" }],
  },
  {
    id: "small-business", group: "you", name: "Small or local business", emoji: "🏪",
    blurb: "Win local B2B accounts: new openings, permits, hiring and nearby businesses.",
    sources: ["dns", "jobs", "wikidata"],
    channels: ["Walk-in or phone", "Email", "Chamber of commerce and BNI", "Google Business Profile messages", "Local Facebook and Nextdoor groups", "Referrals"],
    personas: ["Owner", "General manager", "Office manager", "Operations manager"],
    compliance: [CAN_SPAM, "Phone and texts: TCPA (no autodialed texts without consent)", "Check the Do Not Call list before cold calls to sole proprietors"],
    look: [
      { source: "City open-data portals (Socrata)", what: "New building permits, business licenses, inspections", auth: "none", browser: true, url: "https://dev.socrata.com/" },
      { source: "Census County Business Patterns", what: "How many businesses of each type in your county", auth: "free-key", browser: true, url: "https://api.census.gov/data/2022/cbp" },
      { source: "DNS (Cloudflare DoH)", what: "Email provider and tools they use", auth: "none", browser: true, url: "https://cloudflare-dns.com/dns-query" },
    ],
    rules: [
      r("In your service area", "city", "in", [], 25),
      r("Right size (5–200 people)", "employees", "between", [5, 200], 20),
      r("New permit or opening in the last 6 months", "permits_12m", "gte", 1, 20),
      r("Hiring right now", "jobs", "listCount", 1, 15),
      r("Has a website", "domain", "exists", undefined, 5),
      r("Personal or free-mail domain", "domain", "in", ["gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "icloud.com"], -10),
    ],
    templates: [
      { id: "local", label: "Neighbor intro", subject: "A neighbor who can help {{name}}", body: "Hi {{first_name | there}},\n\nI run {{product}}, just down the road. {{valueProp}}.\n\nCould I stop by for 10 minutes next week, or send a quick quote?" },
    ],
    lookalike: [{ field: "employees", buckets: [5, 20, 50, 200] }, { field: "industry" }, { field: "city" }],
  },
  {
    id: "public-sector", group: "you", name: "Government or public-sector team", emoji: "🏛️",
    blurb: "Economic development, workforce boards, city IT: find employers and partners to bring into programs.",
    sources: ["jobs", "wikidata", "dns"],
    channels: ["Email from an official .gov address", "Chamber and industry associations", "Business roundtables and events", "Phone", "Partner referrals (SBDC, workforce board)"],
    personas: ["CEO or owner", "HR or talent director", "Plant or site manager", "Government affairs", "CFO (incentives)"],
    compliance: ["Public records: assume every email can be released", "Follow your agency's procurement and ethics rules; no gifts", "Use official channels, not personal accounts", "Non-commercial outreach is outside CAN-SPAM, but still include an opt-out"],
    look: [
      { source: "Federal Register", what: "Grants and rules affecting local industries", auth: "none", browser: true, url: "https://www.federalregister.gov/api/v1/documents.json" },
      { source: "EPA ECHO", what: "Regulated facilities in your area, by industry", auth: "none", browser: true, url: "https://echodata.epa.gov/echo/echo_rest_services.get_facilities" },
      { source: "Census County Business Patterns", what: "Employer counts by industry and county", auth: "free-key", browser: true, url: "https://api.census.gov/data/2022/cbp" },
      { source: "City open-data portals", what: "Permits and new business licenses", auth: "none", browser: true, url: "https://dev.socrata.com/" },
    ],
    rules: [
      r("Located in your jurisdiction", "county", "in", [], 25),
      r("Expanding (new permits or facilities)", "permits_12m", "gte", 1, 20),
      r("Hiring 10+ roles", "jobs", "listCount", 10, 20),
      r("Hiring right now", "jobs", "listCount", 1, 10),
      r("Mid-size employer (50–1000)", "employees", "between", [50, 1000], 15),
      r("Target sector for your program", "industry", "in", [], 15),
    ],
    templates: [
      { id: "program", label: "Program invite", subject: "{{product}}: support for {{name}}", body: "Hi {{first_name | there}},\n\nI'm with {{product}}. {{valueProp}}.\n\n{{name}} stood out because {{why}}. Could we set up a short call to see if the program fits?" },
    ],
    lookalike: [{ field: "employees", buckets: [50, 200, 1000] }, { field: "industry" }, { field: "county" }],
  },
  {
    id: "nonprofit-partners", group: "you", name: "Nonprofit raising support", emoji: "🤝",
    blurb: "Find corporate partners and sponsors: local employers, giving programs, mission fit.",
    sources: ["jobs", "wikidata", "dns"],
    channels: ["Warm intros from board members", "Email", "Local business associations", "Events and galas", "Employee volunteer programs"],
    personas: ["Community relations or CSR manager", "Foundation director", "CEO or owner (small firms)", "HR (volunteer programs)", "Marketing (sponsorships)"],
    compliance: ["Follow state charitable solicitation registration rules", "Honor donor privacy and opt-outs", CAN_SPAM],
    look: [
      { source: "ProPublica Nonprofit Explorer", what: "Company foundations and their 990 giving", auth: "none", browser: false, url: "https://projects.propublica.org/nonprofits/api/v2/search.json" },
      { source: "Wikidata", what: "Company size, HQ and industry", auth: "none", browser: true, url: "https://query.wikidata.org/sparql" },
      { source: "Job boards", what: "Growing local employers", auth: "none", browser: true, url: "https://boards-api.greenhouse.io/v1/boards/{token}/jobs" },
    ],
    rules: [
      r("Has a corporate foundation or giving program", "has_foundation", "truthy", undefined, 25),
      r("Big local employer", "state", "in", [], 20),
      r("200+ employees", "employees", "gte", 200, 15),
      r("Mission fit", "industry", "in", [], 15),
      r("Gave to similar causes", "past_giving", "truthy", undefined, 15),
      r("Employee volunteer program", "volunteer_program", "truthy", undefined, 10),
    ],
    templates: [
      { id: "partner", label: "Partnership ask", subject: "{{name}} and {{product}}", body: "Hi {{first_name | there}},\n\nI'm with {{product}}. {{valueProp}}.\n\n{{name}} cares about {{cause | [hypothesis: the cause they already support]}}, and we think there's a natural fit. Open to a short call about partnering this year?" },
    ],
    lookalike: [{ field: "employees", buckets: [50, 200, 1000, 5000] }, { field: "industry" }, { field: "state" }],
  },
];

/** Playbook for the "Telecom, ISPs & data centers" pick (infra-network): channels, people, rules and free data. */
export const INFRA_PLAYBOOK: Pick<PackMeta, "channels" | "personas" | "compliance" | "look"> = {
  channels: ["Email", "NANOG and regional NOG meetings", "IX member meetings", "Trade shows (PTC, MetroConnect, DCD)", "WISPA, Fiber Broadband Assoc., NTCA", "Phone for small ISPs", "Distributors and VARs"],
  personas: ["CTO", "VP Network Engineering", "Network architect", "Peering coordinator", "NOC manager", "Data center ops director", "Owner/GM"],
  compliance: ["Don't use PeeringDB contacts for marketing (AUP)", "No sales posts on NANOG lists", CAN_SPAM, EU],
  look: [
    { source: "PeeringDB", what: "Networks, IX ports, facilities", auth: "none", browser: true, url: "https://www.peeringdb.com/api/net" },
    { source: "RIPEstat", what: "Announced prefixes per ASN", auth: "none", browser: true, url: "https://stat.ripe.net/data/announced-prefixes/data.json" },
    { source: "ARIN RDAP", what: "Who owns an ASN", auth: "none", browser: true, url: "https://rdap.arin.net/registry/autnum/{asn}" },
    { source: "USAC E-Rate Form 470", what: "Schools and libraries buying connectivity", auth: "none", browser: true, url: "https://opendata.usac.org/resource/jt8s-3q52.json" },
  ],
};

n += 7; // the removed telecom pack's 7 rules: keeps later rule ids stable for saved setups

export const INDUSTRY_PACKS: PackDef[] = [
  {
    id: "manufacturing", group: "sell", name: "Manufacturing & industrial", emoji: "🏭",
    blurb: "Plants and factories: size, sites, certifications, EPA and OSHA records.",
    sources: ["jobs", "dns", "wikidata", "epa"],
    channels: ["Trade shows (IMTS, FABTECH, PACK EXPO)", "Distributors and reps", "Phone", "Email", "MEP centers", "Associations (NAM, SME)", "LinkedIn (engineering, ops)"],
    personas: ["Plant manager", "VP Operations", "COO", "CFO", "Manufacturing engineering director", "Quality manager", "EHS manager", "Supply chain director", "IT/OT manager"],
    compliance: [CAN_SPAM, "Defense suppliers: ITAR/CMMC; never ask for controlled technical data"],
    look: [
      { source: "EPA ECHO", what: "Facilities and violations by NAICS and state", auth: "none", browser: true, url: "https://echodata.epa.gov/echo/echo_rest_services.get_facilities" },
      { source: "openFDA device registrations", what: "Medical device makers", auth: "none", browser: true, url: "https://api.fda.gov/device/registrationlisting.json" },
      { source: "USPTO Open Data Portal", what: "Patents (R&D activity)", auth: "free-key", browser: true, url: "https://api.uspto.gov/api/v1/patent/applications/search" },
      { source: "Census County Business Patterns", what: "Plant density by county", auth: "free-key", browser: true, url: "https://api.census.gov/data/2022/cbp" },
    ],
    rules: [
      r("50–1000 employees", "employees", "between", [50, 1000], 15),
      r("2+ facilities", "facilities", "gte", 2, 5),
      r("ISO certified", "iso_certified", "in", ["9001", "13485", "AS9100", "14001"], 5),
      r("5+ years in business", "years_in_business", "gte", 5, 5),
      r("Hiring engineers or plant roles", "jobs", "listHas", ["engineer", "maintenance", "quality", "operator", "plant"], 15),
      r("EPA violation in last 3 years (EHS sellers)", "echo_violations_3y", "gte", 1, 10),
      r("OSHA serious citation (safety sellers)", "osha_serious_citations", "gte", 1, 10),
    ],
    lookalike: [{ field: "employees", buckets: [50, 200, 1000] }, { field: "naics" }, { field: "state" }],
  },
  {
    id: "healthcare", group: "sell", name: "Healthcare providers", emoji: "🏥",
    blurb: "Hospitals and clinics: beds, ownership, EHR and locations from CMS data.",
    sources: ["dns", "jobs"],
    channels: ["Email", "GPO contracts (Vizient, Premier, HealthTrust)", "EHR marketplaces", "HIMSS, HFMA, MGMA events", "State hospital associations", "Peer references"],
    personas: ["CIO", "CMIO", "CNIO", "CISO", "CFO", "VP Revenue Cycle", "COO", "Value analysis director", "Practice administrator", "Compliance/privacy officer"],
    compliance: ["HIPAA: never ask for or send patient data", "Anti-Kickback Statute: no gifts or inducements", CAN_SPAM],
    look: [
      { source: "CMS NPPES (NPI registry)", what: "Every provider organization by state and specialty", auth: "none", browser: false, url: "https://npiregistry.cms.hhs.gov/api/?version=2.1" },
      { source: "CMS Provider Data Catalog", what: "Hospital type, ownership, star rating", auth: "none", browser: false, url: "https://data.cms.gov/provider-data/" },
      { source: "HHS OCR breach portal", what: "Reported HIPAA breaches", auth: "none", browser: false, url: "https://ocrportal.hhs.gov/ocr/breach/breach_report.jsf" },
    ],
    rules: [
      r("Acute care hospital", "hospital_type", "eq", "Acute Care Hospitals", 10),
      r("Non-profit or for-profit (not government)", "ownership", "in", ["Voluntary non-profit", "Proprietary"], 5),
      r("100–500 beds", "beds", "between", [100, 500], 15),
      r("Independent (not in a system)", "system_affiliated", "eq", false, 5),
      r("EHR you integrate with", "ehr_vendor", "in", ["Epic", "Oracle Health", "Cerner", "MEDITECH", "athenahealth"], 15),
      r("5+ clinic locations", "clinic_locations", "gte", 5, 10),
      r("Hiring IT or revenue cycle", "jobs", "listHas", ["informatics", "revenue cycle", "epic", "security", "it "], 10),
    ],
    lookalike: [{ field: "beds", buckets: [25, 100, 300, 500] }, { field: "ownership" }, { field: "ehr_vendor" }],
  },
  {
    id: "life-sciences", group: "sell", name: "Life sciences & biotech", emoji: "🧬",
    blurb: "Biotech and pharma: trial phase, recruiting trials, funding and FDA records.",
    sources: ["jobs", "dns", "wikidata", "nsf"],
    channels: ["Email", "BIO, DIA and ASCO conferences", "Biotech cluster events (Boston, SF, San Diego, RTP)", "Investor and incubator intros", "LinkedIn"],
    personas: ["CEO/CSO", "VP Clinical Operations", "Head of R&D", "VP Quality", "Head of Regulatory", "CFO", "Lab operations manager"],
    compliance: ["No off-label claims", "Never request patient-level trial data", CAN_SPAM, EU],
    look: [
      { source: "ClinicalTrials.gov v2", what: "Trials by sponsor, phase and status", auth: "none", browser: true, url: "https://clinicaltrials.gov/api/v2/studies" },
      { source: "openFDA enforcement", what: "Recalls and enforcement actions", auth: "none", browser: true, url: "https://api.fda.gov/drug/enforcement.json" },
      { source: "PubMed E-utilities", what: "Publications by company", auth: "none", browser: true, url: "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi" },
      { source: "SEC EDGAR", what: "Form D raises and filings", auth: "none", browser: true, url: "https://data.sec.gov/submissions/CIK{cik10}.json" },
    ],
    rules: [
      r("Phase 2 or 3 trial", "max_trial_phase", "in", ["PHASE2", "PHASE3"], 20),
      r("Recruiting a trial now", "recruiting_trials", "gte", 1, 15),
      r("Raised in the last 12 months", "months_since_raise", "lte", 12, 15),
      r("20–500 employees", "employees", "between", [20, 500], 10),
      r("In a biotech cluster", "cluster", "in", ["Boston", "SF Bay", "San Diego", "RTP", "NJ"], 5),
      r("FDA action in last 2 years (QA sellers)", "fda_enforcement_2y", "gte", 1, 10),
      r("Hiring clinical or quality roles", "jobs", "listHas", ["clinical", "quality", "regulatory", "cmc"], 10),
    ],
    lookalike: [{ field: "max_trial_phase" }, { field: "employees", buckets: [20, 100, 500] }, { field: "cluster" }],
  },
  {
    id: "financial-services", group: "sell", name: "Banks, credit unions & insurers", emoji: "🏦",
    blurb: "Community banks and credit unions: assets, branches, mergers, core provider.",
    sources: ["website", "fdic", "ncua", "dns", "jobs"],
    channels: ["Email", "State bankers and credit union leagues", "ICBA, America's Credit Unions events", "Core-provider marketplaces (Fiserv, Jack Henry, FIS)", "Peer referrals"],
    personas: ["CEO", "CFO", "CIO/CTO", "CISO", "Chief Risk Officer", "COO", "Chief Lending Officer", "Head of Digital"],
    compliance: ["Expect vendor due diligence (SOC 2, GLBA)", "No consumer data in outreach", CAN_SPAM],
    look: [
      { source: "FDIC BankFind", what: "Banks: assets, offices, ROA, mergers", auth: "none", browser: true, url: "https://api.fdic.gov/banks/institutions" },
      { source: "NCUA locator", what: "Credit unions and members", auth: "none", browser: false, url: "https://mapping.ncua.gov/" },
      { source: "HMDA", what: "Mortgage lending volume", auth: "none", browser: false, url: "https://ffiec.cfpb.gov/v2/data-browser-api/" },
    ],
    rules: [
      r("$250M–$10B in assets", "total_assets_usd", "between", [250e6, 10e9], 20),
      r("3–50 branches", "offices", "between", [3, 50], 10),
      r("ROA under 0.5% (cost pressure)", "roa_pct", "lte", 0.5, 10),
      r("Merger in the last 2 years", "months_since_merger", "lte", 24, 15),
      r("Core provider you integrate with", "core_provider", "in", ["Fiserv", "Jack Henry", "FIS"], 15),
      r("10,000+ credit union members", "cu_members", "gte", 10000, 10),
    ],
    lookalike: [{ field: "total_assets_usd", buckets: [250e6, 1e9, 5e9] }, { field: "charter_type" }, { field: "state" }],
  },
  {
    id: "construction", group: "sell", name: "Construction & real estate", emoji: "🏗️",
    blurb: "Contractors, builders and property managers: permits, project value, safety.",
    sources: ["dns", "jobs"],
    channels: ["Phone", "Email", "AGC, ABC and NAHB chapters", "Supplier counters and distributors", "Plan rooms and bid boards", "Trade shows (World of Concrete, IBS)"],
    personas: ["Owner/president", "VP Operations", "Project executive", "Estimator", "Safety director", "Controller", "Property manager"],
    compliance: [CAN_SPAM, "Public bids: follow the agency's contact rules during the bid period"],
    look: [
      { source: "City building permits (Socrata)", what: "Permits and project value by contractor", auth: "none", browser: true, url: "https://dev.socrata.com/" },
      { source: "DOL OSHA inspections", what: "Inspections and citations", auth: "free-key", browser: false, url: "https://apiprod.dol.gov/v4/get/OSHA/inspection/json" },
      { source: "Census CBP", what: "Contractor counts by county", auth: "free-key", browser: true, url: "https://api.census.gov/data/2022/cbp" },
    ],
    rules: [
      r("10+ permits in 12 months", "permits_12m", "gte", 10, 20),
      r("$5M+ permit value in 12 months", "permit_valuation_12m_usd", "gte", 5e6, 15),
      r("20–500 employees", "employees", "between", [20, 500], 10),
      r("OSHA citation (safety sellers)", "osha_citations", "gte", 1, 10),
      r("500+ units managed", "units_under_management", "gte", 500, 10),
      r("Hiring project or field roles", "jobs", "listHas", ["project manager", "superintendent", "estimator", "foreman"], 10),
    ],
    lookalike: [{ field: "company_type" }, { field: "permits_12m", buckets: [1, 10, 50] }, { field: "state" }],
  },
  {
    id: "logistics", group: "sell", name: "Logistics & freight", emoji: "🚚",
    blurb: "Carriers, brokers and 3PLs: fleet size, drivers, new authority, safety.",
    sources: ["dns", "jobs"],
    channels: ["Phone", "Email", "Load boards and TMS marketplaces", "TIA and state trucking associations", "Trade shows (MATS, Manifest)", "Factoring and insurance partners"],
    personas: ["Owner-operator", "President", "Director of operations", "Safety director", "Fleet manager", "Dispatch manager", "CFO"],
    compliance: [CAN_SPAM, "Texts and autodialed calls need consent (TCPA)"],
    look: [
      { source: "DOT Company Census (Socrata)", what: "Every carrier: power units, drivers, hazmat", auth: "none", browser: true, url: "https://data.transportation.gov/resource/az4n-8mr2.json" },
      { source: "FMCSA QCMobile", what: "Authority and safety status", auth: "free-key", browser: true, url: "https://mobile.fmcsa.dot.gov/qc/services/carriers/{dot}" },
    ],
    rules: [
      r("10–500 power units", "power_units", "between", [10, 500], 20),
      r("10+ drivers", "drivers", "gte", 10, 10),
      r("New authority (under 12 months)", "authority_age_months", "lte", 12, 15),
      r("Interstate", "interstate", "truthy", undefined, 5),
      r("Hiring drivers or dispatch", "jobs", "listHas", ["driver", "cdl", "dispatch", "fleet"], 15),
      r("Hazmat (if you serve it)", "hazmat", "truthy", undefined, 5),
    ],
    lookalike: [{ field: "entity_type" }, { field: "power_units", buckets: [10, 50, 200] }, { field: "state" }],
  },
  {
    id: "retail-ecommerce", group: "sell", name: "Retail & e-commerce", emoji: "🛍️",
    blurb: "DTC brands and online stores: platform, catalog size, price point, apps.",
    sources: ["dns", "jobs"],
    channels: ["Email", "Shopify and BigCommerce app stores", "Agency partners", "LinkedIn", "DTC communities and Slack groups", "Trade shows (NRF, Shoptalk)"],
    personas: ["Founder/CEO", "Head of e-commerce", "Head of growth", "Director of retention/CRM", "Head of operations", "CFO"],
    compliance: [CAN_SPAM, "Never add buyers to marketing lists without consent"],
    look: [
      { source: "Store /products.json", what: "Catalog size and prices (Shopify)", auth: "none", browser: false, url: "https://{domain}/products.json" },
      { source: "iTunes Search", what: "Do they have an app?", auth: "none", browser: true, url: "https://itunes.apple.com/search" },
      { source: "Tranco list", what: "Site popularity rank", auth: "none", browser: true, url: "https://tranco-list.eu/api/ranks/domain/{domain}" },
    ],
    rules: [
      r("Shopify or BigCommerce", "platform", "in", ["shopify", "shopify_plus", "bigcommerce"], 15),
      r("20–2000 products", "product_count", "between", [20, 2000], 10),
      r("Median price $30+", "median_price_usd", "gte", 30, 10),
      r("Top 1M site", "tranco_rank", "lte", 1000000, 10),
      r("Sells subscriptions", "has_subscriptions", "truthy", undefined, 10),
      r("Has a mobile app", "has_mobile_app", "truthy", undefined, 5),
      r("5–200 employees", "employees", "between", [5, 200], 10),
    ],
    lookalike: [{ field: "platform" }, { field: "product_count", buckets: [20, 200, 2000] }, { field: "median_price_usd", buckets: [30, 75, 150] }],
  },
  {
    id: "education", group: "sell", name: "Education (K-12 & universities)", emoji: "🏫",
    blurb: "School districts and colleges: enrollment, funding, E-Rate filings, budget timing.",
    sources: ["dns", "jobs", "nsf"],
    channels: ["Email", "State edtech associations (ISTE, CoSN)", "Purchasing co-ops (Sourcewell, OMNIA)", "Resellers", "Conferences", "RFPs and E-Rate filings"],
    personas: ["Superintendent", "CTO/Director of technology", "Curriculum director", "Business manager/CFO", "Provost", "CIO", "Procurement officer"],
    compliance: ["Student data: FERPA and COPPA; sign the state's data privacy agreement", "Follow district procurement rules and RFP quiet periods", CAN_SPAM],
    look: [
      { source: "Education Data Portal (NCES, IPEDS)", what: "Districts and colleges: enrollment, spending", auth: "none", browser: true, url: "https://educationdata.urban.org/api/v1/" },
      { source: "USAC E-Rate Form 470", what: "Districts asking for bids on network gear", auth: "none", browser: true, url: "https://opendata.usac.org/resource/jt8s-3q52.json" },
      { source: "College Scorecard", what: "Colleges by size and type", auth: "free-key", browser: true, url: "https://api.data.gov/ed/collegescorecard/v1/schools" },
    ],
    rules: [
      r("2,500–50,000 students", "enrollment", "between", [2500, 50000], 15),
      r("40%+ free/reduced lunch (Title I funds)", "frl_share", "gte", 40, 10),
      r("Filed E-Rate Form 470 in last 12 months", "recent_form_470_months", "lte", 12, 20),
      r("3–6 months before fiscal year starts", "months_to_fiscal_year_start", "between", [3, 6], 15),
      r("Public or private nonprofit", "control", "in", ["public", "private nonprofit"], 5),
    ],
    lookalike: [{ field: "enrollment", buckets: [2500, 10000, 25000] }, { field: "locale" }, { field: "state" }],
  },
  {
    id: "energy", group: "sell", name: "Energy, utilities & solar", emoji: "🔋",
    blurb: "Utilities, co-ops and installers: customers, interconnection queue, solar permits.",
    sources: ["dns", "jobs", "epa"],
    channels: ["Email", "APPA, NRECA and state co-op associations", "Solar installer networks", "Trade shows (DISTRIBUTECH, RE+)", "Phone"],
    personas: ["General manager/CEO", "VP Operations", "Director of grid engineering", "Key accounts manager", "Procurement", "Installer owner"],
    compliance: [CAN_SPAM, "Utility procurement often runs through formal RFPs"],
    look: [
      { source: "EIA API", what: "Utilities: customers, sales, generation", auth: "free-key", browser: true, url: "https://api.eia.gov/v2/" },
      { source: "NREL/NLR API", what: "Utility rates and solar data", auth: "free-key", browser: true, url: "https://developer.nlr.gov/" },
      { source: "City permits (Socrata)", what: "Solar permits by installer", auth: "none", browser: true, url: "https://dev.socrata.com/" },
    ],
    rules: [
      r("Co-op or investor-owned", "ownership", "in", ["Cooperative", "Investor Owned"], 10),
      r("10,000–1M customers", "customers", "between", [10000, 1000000], 15),
      r("50+ MW in interconnection queue", "queued_mw", "gte", 50, 15),
      r("20+ solar permits a quarter (installers)", "solar_permits_quarter", "gte", 20, 15),
      r("NABCEP certified", "nabcep_certified", "truthy", undefined, 5),
      r("Hiring field or grid roles", "jobs", "listHas", ["lineworker", "grid", "solar", "installer", "engineer"], 10),
    ],
    lookalike: [{ field: "ownership" }, { field: "customers", buckets: [10000, 100000, 1000000] }, { field: "state" }],
  },
  {
    id: "professional-services", group: "sell", name: "Agencies & professional services", emoji: "💼",
    blurb: "Agencies, law and accounting firms: headcount, offices, partner tiers, PE backing.",
    sources: ["dns", "jobs"],
    channels: ["Email", "LinkedIn", "Partner directories (HubSpot, Google, Clio, QuickBooks)", "State bar and CPA societies", "Referrals"],
    personas: ["Managing partner", "Founder/CEO", "COO", "Director of operations", "Head of IT", "Practice lead"],
    compliance: [CAN_SPAM, "Law firms: bar rules on solicitation apply to them, not you, but expect caution"],
    look: [
      { source: "Partner directories", what: "Agency tiers and specialties", auth: "none", browser: false, url: "https://ecosystem.hubspot.com/marketplace/solutions" },
      { source: "Job boards", what: "Open roles (growth)", auth: "none", browser: true, url: "https://boards-api.greenhouse.io/v1/boards/{token}/jobs" },
      { source: "DNS (Cloudflare DoH)", what: "Tools they use", auth: "none", browser: true, url: "https://cloudflare-dns.com/dns-query" },
    ],
    rules: [
      r("10–250 professionals", "professionals", "between", [10, 250], 15),
      r("2+ offices", "offices", "gte", 2, 10),
      r("Gold/platinum/elite partner", "partner_tier", "in", ["gold", "platinum", "elite"], 10),
      r("PE-backed", "pe_backed", "truthy", undefined, 10),
      r("3+ open roles", "jobs", "listCount", 3, 15),
    ],
    lookalike: [{ field: "professionals", buckets: [10, 50, 250] }, { field: "practice" }, { field: "state" }],
  },
  {
    id: "hospitality", group: "sell", name: "Hospitality & restaurants", emoji: "🍽️",
    blurb: "Restaurants and hotels: locations, openings, liquor licenses, inspections.",
    sources: ["dns", "jobs"],
    channels: ["Walk-in", "Phone", "Email", "State restaurant associations", "POS marketplaces (Toast, Square)", "Food distributors"],
    personas: ["Owner", "General manager", "Director of operations", "Executive chef", "Franchise development", "Hotel GM"],
    compliance: [CAN_SPAM, "Texts need consent (TCPA)"],
    look: [
      { source: "City inspections and licenses (Socrata)", what: "New openings, inspection results, liquor licenses", auth: "none", browser: true, url: "https://dev.socrata.com/" },
      { source: "Job boards", what: "Hiring for a new location", auth: "none", browser: true, url: "https://boards-api.greenhouse.io/v1/boards/{token}/jobs" },
    ],
    rules: [
      r("3–50 locations", "locations", "between", [3, 50], 15),
      r("Opening within 90 days", "days_to_opening", "between", [-90, 90], 20),
      r("Full on-premises liquor license", "liquor_license_type", "contains", "on-premises", 5),
      r("Critical inspection violation (training sellers)", "inspection_critical_violations", "gte", 1, 10),
      r("80+ rooms or seats", "rooms_or_seats", "gte", 80, 5),
      r("Hiring managers or chefs", "jobs", "listHas", ["general manager", "chef", "kitchen manager", "opening"], 10),
    ],
    lookalike: [{ field: "concept" }, { field: "locations", buckets: [3, 10, 50] }, { field: "city" }],
  },
  {
    id: "nonprofits", group: "sell", name: "Selling to nonprofits", emoji: "💚",
    blurb: "Charities and foundations: revenue, growth, mission area, donor mix.",
    sources: ["dns", "jobs"],
    channels: ["Email", "State nonprofit associations", "AFP and NTEN events", "Tech partner programs (Salesforce.org, Blackbaud)", "Board member referrals"],
    personas: ["Executive director", "Development director", "Finance director", "Operations director", "Program director"],
    compliance: [CAN_SPAM, "Offer nonprofit pricing up front; budgets are often grant-funded"],
    look: [
      { source: "ProPublica Nonprofit Explorer", what: "Revenue and growth from Form 990", auth: "none", browser: false, url: "https://projects.propublica.org/nonprofits/api/v2/search.json" },
      { source: "IRS exempt org files", what: "NTEE code and ruling year", auth: "none", browser: false, url: "https://www.irs.gov/charities-non-profits/exempt-organizations-business-master-file-extract-eo-bmf" },
    ],
    rules: [
      r("$1M–$50M revenue", "total_revenue_usd", "between", [1e6, 50e6], 20),
      r("15%+ revenue growth over 3 years", "revenue_growth_3y_pct", "gte", 15, 15),
      r("501(c)(3)", "subsection", "contains", "501(c)(3)", 5),
      r("10–500 employees", "employees", "between", [10, 500], 10),
      r("Half or more from donations (fundraising tools)", "contributions_share", "gte", 50, 10),
      r("3+ years since IRS ruling", "years_since_ruling", "gte", 3, 5),
    ],
    lookalike: [{ field: "ntee_major" }, { field: "total_revenue_usd", buckets: [1e6, 5e6, 20e6] }, { field: "state" }],
  },
];
