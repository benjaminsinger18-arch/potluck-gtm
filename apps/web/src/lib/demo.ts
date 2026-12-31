import { addDays, computeLift, contextFrom, diffSnapshots, draftFor, emailsFor, getPack, localDate, logCall, scoreAll, type Account, type Draft, type Rule } from "@potluck/core";
import { freshWorkspace, type Workspace } from "./workspace";

/**
 * "Look around": a made-up software company selling to made-up banks. Towns are real and the figures are shaped on what
 * banks that size report, but no bank, person or number here is real. Phones use 555-01, which is never given out,
 * and the .bank addresses are not registered to anyone.
 */
type Row = [name: string, city: string, state: string, assetsM: number, depositsM: number, loansM: number, businessPct: number, roa: number, cost: number, staff: number, offices: number, late: number, loanUp: number, depositUp: number, who?: string, title?: string, phone?: string];
const PROSPECTS: Row[] = [
  ["Penobscot Valley Bank", "Bangor", "ME", 1184.6, 978.2, 871.4, 21.8, 0.94, 66.3, 187, 14, 0.61, 11.7, 6.2, "Marcia Thibodeau", "Chief Lending Officer", "(207) 555-0143"],
  ["Granite Notch Bank", "Littleton", "NH", 742.9, 634.8, 588.1, 17.4, 0.71, 74.8, 116, 9, 0.38, 16.4, 3.9, "Kevin Arsenault", "SVP, Commercial Lending", "(603) 555-0118"],
  ["Cumberland Gap Bank & Trust", "Middlesboro", "KY", 468.3, 409.7, 331.5, 24.6, 1.22, 62.1, 94, 8, 1.47, 9.3, 7.8, "Lorraine Asher", "Head of SBA Lending", "(606) 555-0177"],
  ["Brazos Bend Bank", "Richmond", "TX", 1623.8, 1391.5, 1187.9, 29.3, 1.41, 55.7, 203, 12, 0.29, 22.8, 14.6, "Hector Villarreal", "EVP, Chief Lending Officer", "(281) 555-0109"],
  ["Wabash Bend Bank", "Lafayette", "IN", 915.2, 803.4, 667.8, 19.1, 1.06, 64.9, 141, 11, 0.83, 7.6, 2.4, "Dawn Pruitt", "VP, Loan Operations", "(765) 555-0162"],
  ["Allegheny Ridge Bank", "Altoona", "PA", 2247.1, 1902.6, 1698.3, 18.7, 0.88, 68.2, 338, 27, 0.74, 5.4, 1.9, "Tom Kosciolek", "Director of Business Banking", "(814) 555-0135"],
  ["Hocking Hills Savings Bank", "Logan", "OH", 327.4, 281.9, 246.2, 11.3, 0.52, 79.6, 61, 6, 0.95, 4.1, 0.8, "Beth Ann Rausch", "Chief Lending Officer", "(740) 555-0121"],
  ["Palouse Country Bank", "Pullman", "WA", 538.7, 471.3, 379.6, 26.9, 1.18, 63.4, 83, 7, 0.22, 13.2, 9.5, "Erik Lindqvist", "SVP, Credit Administration", "(509) 555-0186"],
  ["Shenandoah Mills Bank", "Harrisonburg", "VA", 1076.5, 921.7, 812.9, 20.5, 1.02, 65.8, 162, 13, 0.47, 8.8, 5.1, "Priscilla Yancey", "Chief Credit Officer", "(540) 555-0154"],
  ["Ouachita River Bank", "Monroe", "LA", 689.4, 602.8, 498.7, 31.4, 1.13, 67.7, 128, 10, 1.92, 12.1, 4.3, "Darnell Broussard", "Commercial Lending Manager"],
  ["Mesabi Range Bank", "Virginia", "MN", 281.6, 247.1, 188.4, 15.2, 0.79, 73.9, 52, 5, 0.68, 2.7, 1.2, "Carol Niemi", "President & CEO", "(218) 555-0190"],
  ["Kishwaukee Valley Bank", "DeKalb", "IL", 803.3, 711.6, 574.2, 23.7, 0.97, 69.1, 119, 9, 1.08, 6.9, 3.3],
  ["Hatteras Coastal Bank", "Morehead City", "NC", 594.8, 528.3, 441.7, 14.8, 1.09, 61.5, 97, 8, 0.31, 18.9, 12.7, "Wes Gaskill", "SVP, Commercial Banking", "(252) 555-0127"],
  ["Pecan Valley State Bank", "Brownwood", "TX", 372.1, 334.6, 221.3, 12.6, 1.34, 58.8, 58, 4, 1.63, -1.8, 2.1, "Judy Kay Stovall", "VP, Lending"],
  ["Driftless State Bank", "Viroqua", "WI", 416.9, 359.2, 318.8, 22.3, 0.84, 71.4, 74, 7, 1.21, 10.4, 5.7, "Nate Halverson", "Chief Lending Officer", "(608) 555-0148"],
  ["Copper Basin Bank", "Globe", "AZ", 198.7, 176.4, 121.9, 16.9, 0.63, 82.7, 41, 4, 2.36, -4.2, -1.6],
  ["Teal Lake Savings Bank", "Ishpeming", "MI", 244.2, 211.8, 187.5, 6.4, 0.41, 86.3, 47, 5, 0.54, 1.3, 0.4, "Paul Rautio", "SVP, Lending"],
  ["Prairie Junction State Bank", "Salina", "KS", 1358.9, 1147.3, 1004.6, 27.8, 1.27, 59.4, 176, 15, 0.56, 14.9, 8.2, "Sheila Obermeyer", "EVP, Commercial Lending", "(785) 555-0111"],
];
const CUSTOMERS: Row[] = [
  ["Pocosin Merchants Bank", "Suffolk", "VA", 1241.7, 1063.2, 934.8, 27.1, 1.11, 62.6, 191, 14, 0.42, 12.4, 6.6, "Renee Copeland", "Chief Lending Officer", "(757) 555-0169"],
  ["Blackwater Bank", "Franklin", "VA", 587.4, 509.8, 443.1, 30.2, 1.03, 66.9, 99, 8, 0.77, 9.9, 4.8, "Alan Whitlow", "SVP, Lending", "(757) 555-0132"],
  ["Auglaize Prairie Bank", "Defiance", "OH", 963.5, 836.1, 718.4, 25.4, 1.16, 61.3, 148, 12, 0.63, 10.7, 5.5, "Gail Overmyer", "Chief Credit Officer", "(419) 555-0104"],
  ["Lake Bemis Savings Bank", "Bemidji", "MN", 412.8, 361.5, 297.6, 22.8, 0.92, 68.8, 71, 6, 0.89, 8.1, 3.7, "Scott Aune", "VP, Commercial Loans"],
];

const idOf = (n: string) => `${n.toLowerCase().replace(/&/g, "").replace(/\s+bank\b.*$/, "").replace(/[^a-z]/g, "")}.bank`;
const RULES = ["Commercial Loan Officer", "Credit Analyst", "SBA Loan Processor", "Loan Documentation Specialist"];

const account = ([name, city, state, assets, deposits, loans, businessPct, roa, cost, staff, offices, late, loanUp, depositUp, who, title, phone]: Row, prospect: boolean, day: string): Account => ({
  id: idOf(name), name, domain: idOf(name), prospect, updatedAt: `${day}T15:12:00.000Z`, lists: {},
  fields: {
    segment: "Community bank", industry: "banking", city, state, country: "US", employees: staff, offices,
    total_assets_usd: Math.round(assets * 1e6), deposits_usd: Math.round(deposits * 1e6), business_loans_usd: Math.round(loans * businessPct * 1e4), business_loan_share_pct: businessPct,
    roa_pct: roa, cost_to_income_pct: cost, bad_loans_pct: late, loan_growth_pct: loanUp, deposit_growth_pct: depositUp, bank_facts_date: "2026-09-30",
    ...(who ? { contact: who, contact_title: title!, email: `${who.split(" ")[0]!.toLowerCase()}.${who.split(" ").at(-1)!.toLowerCase()}@${idOf(name)}` } : {}), ...(who ? { email_for: who } : {}), ...(phone ? { phone, phone_for: who! } : {}),
  },
});

/** What Find turns up in the sample, which has no AI to search with. */
const FINDS: Row[] = [
  ["Cottonwood Falls Trust Bank", "Emporia", "KS", 846.2, 731.9, 602.4, 26.1, 1.14, 61.8, 126, 10, 0.49, 13.6, 7.1, "Janelle Friesen", "Chief Lending Officer", "(620) 555-0158"],
  ["Ninnescah River Bank", "Pratt", "KS", 512.6, 446.3, 371.8, 28.4, 1.21, 60.2, 79, 7, 0.36, 15.8, 8.8, "Curtis Unruh", "SVP, Commercial Lending", "(620) 555-0126"],
  ["Flint Hills Merchants Bank", "Manhattan", "KS", 1287.5, 1094.1, 948.3, 21.9, 1.05, 63.7, 171, 13, 0.58, 10.9, 5.4, "Denise Albers", "Director of Business Banking", "(785) 555-0164"],
  ["Smoky Bluff State Bank", "Hays", "KS", 388.4, 341.7, 268.9, 19.6, 0.93, 70.4, 63, 6, 0.87, 6.2, 2.9, "Roy Dinkel", "President & CEO", "(785) 555-0193"],
  ["Chisholm Crossing Bank", "Newton", "KS", 231.9, 204.6, 158.2, 12.7, 0.68, 78.1, 44, 4, 1.12, 2.4, 1.1],
];
export const demoFinds = (now = new Date()): Account[] => FINDS.map((r) => account(r, false, localDate(now)));

/** What a rep at this company would have settled on after a week of tuning. */
const RANKING: [label: string, field: string, op: Rule["op"], value: Rule["value"], points: number][] = [
  ["$250M to $3B in assets", "total_assets_usd", "between", [250e6, 3e9], 20], ["Merged in the last 2 years", "months_since_merger", "lte", 24, 25], ["Loans grew 10% or more", "loan_growth_pct", "gte", 10, 15],
  ["A fifth or more of loans go to businesses", "business_loan_share_pct", "gte", 20, 12], ["Hiring loan staff", "jobs", "listHas", ["loan", "credit", "sba"], 18], ["Opened a branch this year", "branches_opened_1y", "gte", 1, 8],
  ["On a core system we connect to", "core_provider", "in", ["Fiserv", "Jack Henry"], 7], ["Spends over 80 cents to earn a dollar", "cost_to_income_pct", "gte", 80, -10], ["Shrinking loans", "loan_growth_pct", "lte", 0, -15],
];

export function demoWorkspace(now = new Date()): Workspace {
  const today = localDate(now), ago = (n: number) => addDays(today, -n), month = (n: number) => ago(n).slice(0, 10);
  const make = (r: Row, prospect: boolean) => account(r, prospect, ago(1));
  const all = [...PROSPECTS.map((r) => make(r, true)), ...CUSTOMERS.map((r) => make(r, false))], by = (n: string) => all.find((a) => a.name.startsWith(n))!;
  const add = (n: string, fields: Account["fields"], lists: Record<string, string[]> = {}) => { const a = by(n); Object.assign(a.fields, fields); a.lists = { ...a.lists, ...lists }; };
  add("Penobscot", { months_since_merger: 7, acquired: "Moosehorn Savings Bank", founded: 1889, core_provider: "Jack Henry", about: "Mutual holding company serving central and northern Maine." }, { tech: ["Microsoft 365", "DocuSign"] });
  add("Granite", { open_roles: 3, core_provider: "Fiserv", founded: 1902 }, { jobs: [RULES[0]!, RULES[1]!, "Universal Banker"], tech: ["Google Workspace", "HubSpot"] });
  add("Cumberland", { core_provider: "Jack Henry", founded: 1911 }, { tech: ["Microsoft 365"] });
  add("Brazos", { months_since_merger: 14, acquired: "Bernard Creek State Bank", branches_opened_1y: 2, core_provider: "FIS" }, { new_branches: [`Rosenberg, TX (${month(48)})`, `Katy, TX (${month(131)})`], tech: ["Microsoft 365", "Salesforce", "DocuSign"] });
  add("Wabash", { core_provider: "Fiserv" }, { tech: ["Microsoft 365", "Zendesk"], news: ["Wabash Bend Bank names Dawn Pruitt to lead loan operations"] });
  add("Allegheny", { months_since_merger: 21, acquired: "Tuscarora Hollow Savings Bank", core_provider: "Jack Henry", branches_closed_1y: 3 }, { tech: ["Microsoft 365", "Salesforce"] });
  add("Palouse", { open_roles: 2, core_provider: "Jack Henry" }, { jobs: [RULES[2]!, "Agricultural Lender"], tech: ["Google Workspace"] });
  add("Shenandoah", { core_provider: "FIS" }, { tech: ["Microsoft 365", "DocuSign"] });
  add("Ouachita", { branches_opened_1y: 1 }, { new_branches: [`West Monroe, LA (${month(77)})`] });
  add("Hatteras", { core_provider: "Fiserv", app_rating: 4.6, app_ratings: 812 }, { tech: ["Microsoft 365"] });
  add("Driftless", { open_roles: 1, core_provider: "Jack Henry" }, { jobs: [RULES[3]!] });
  add("Prairie", { months_since_merger: 3, acquired: "Smoky Hill Bank & Trust", core_provider: "Fiserv", branches_opened_1y: 1 }, { new_branches: [`Abilene, KS (${month(62)})`], tech: ["Microsoft 365", "nCino"] });

  // Not everyone prints a direct line, so some lead to the front desk or a shared inbox, and say so.
  add("Ouachita", { phone: "(318) 555-0173", phone_for: "Main line" }); add("Pecan", { phone: "(325) 555-0116", phone_for: "Main line" }); add("Teal", { phone: "(906) 555-0181", phone_for: "Lending team" });
  add("Kishwaukee", { phone: "(815) 555-0139", phone_for: "Lending team", email: "lending@kishwaukeevalley.bank", email_for: "Lending team" }); add("Copper", { phone: "(928) 555-0152", phone_for: "Main line", email: "info@copperbasin.bank", email_for: "Shared inbox" });

  add("Pocosin", { core_provider: "Jack Henry" }); add("Blackwater", { core_provider: "Jack Henry" }); add("Auglaize", { core_provider: "Fiserv" }); add("Lake Bemis", { core_provider: "Jack Henry" });

  const base = freshWorkspace("financial-services"), pack = getPack("financial-services");
  const customers = CUSTOMERS.map(([name]) => ({ name, domain: idOf(name) }));
  const profile = { company: "Harborlight", product: "Harborlight Intake", valueProp: "reads small business loan files and flags what's missing before an underwriter opens them", senderName: "Sam Rivera", postalAddress: "14 Harborlight Wharf, Portland, ME 04101", optOutLine: "", euWarning: false };
  const icp = { pain: "Loan officers chase missing paperwork by email for weeks", buyer: "Chief Lending Officer", user: "Loan processors", size: "$250M to $3B in assets", regions: "United States", triggers: "Just merged, opened branches, or hiring loan staff", disqualifiers: "Over $10B in assets, or trust-only" };
  const ws: Workspace = {
    ...base, onboarded: true, cleaned: true, autoLockMin: 0, icp, profile, accounts: all, customers, sources: [...pack.sources], finders: ["companies"],
    config: { ...base.config, rules: RANKING.map(([label, field, op, value, points], i) => ({ id: `d${i + 1}`, label, field, op, value, points })), tiers: { A: 60, B: 35 } },
    lookalike: { ...base.lookalike, defs: [{ field: "total_assets_usd", buckets: [250e6, 1e9, 3e9] }, { field: "business_loan_share_pct", buckets: [10, 20, 35] }, { field: "core_provider" }, { field: "loan_growth_pct", buckets: [0, 8, 15] }, { field: "offices", buckets: [5, 10, 20] }] },
    sequence: [base.sequence[0]!,
      { id: "f2", label: "2 · Detail", subject: "Re: {{name}}", body: "Hi {{first_name | there}},\n\nOne more detail: most files stall on the same three things, a signed tax return, a rent roll and a current balance sheet. {{product}} asks the borrower for them the same day.\n\nWho looks after loan intake at {{name}}?" },
      { id: "f3", label: "3 · Close", subject: "Re: {{name}}", body: "Hi {{first_name | there}},\n\nI'll leave it here. If loan files start piling up, reply to this and I'll send a two-minute video." }],
    ask: { email: "Plain and calm. Two short paragraphs. One question." },
    brand: { ...base.brand, sound: "Plain and calm. No hype.", avoid: "revolutionary, seamless, synergy", say: "loan file, borrower" },
    log: [
      { at: ago(16), kind: "decision", text: "Start with banks that merged in the last two years" },
      { at: ago(15), kind: "note", text: "Imported 22 companies (CSV)" },
      { at: ago(11), kind: "weight", text: "Merged in the last 2 years +25 (was +15)" },
      { at: ago(9), kind: "decision", text: "Skip banks over $10B: they build this themselves" },
      { at: ago(2), kind: "open", text: "Ask the state bankers group for its member list" },
    ],
  };
  const lifts = computeLift(all.filter((a) => customers.some((c) => c.domain === a.domain)), all.filter((a) => a.prospect), ws.lookalike.defs);
  ws.lookalike = { ...ws.lookalike, lifts };

  // Last week's save, so Changes has something true to say.
  const old = structuredClone(all), was = (n: string, fields: Account["fields"], lists: Record<string, string[]> = {}) => { const a = old.find((x) => x.name.startsWith(n))!; Object.assign(a.fields, fields); a.lists = { ...a.lists, ...lists }; };
  was("Granite", { open_roles: 1 }, { jobs: ["Universal Banker"] });
  was("Palouse", { open_roles: 0 }, { jobs: [] });
  was("Prairie", { offices: 14 }, { new_branches: [] });
  was("Brazos", { employees: 196 });
  was("Hatteras", { contact_title: "VP, Commercial Banking" });
  ws.snapshots = [{ at: `${ago(7)}T16:40:00.000Z`, accounts: old }];
  ws.events = diffSnapshots(old, all, ago(1));

  // Letters: some out, two answered, the rest waiting.
  const scored = new Map(scoreAll(all, ws.config, { customers, excludes: [] }).map((s) => [s.account.name, s])), ctx = contextFrom(icp), get = (n: string) => scored.get(by(n).name)!;
  const sent = (n: string, on: number, replied?: number): Draft[] => emailsFor(get(n), ws.templates, ws.sequence, profile, ctx).map((d, i) => (i ? d : { ...d, sent: ago(on), ...(replied ? { replied: ago(replied) } : {}) }));
  ws.drafts = [
    ...["Brazos", "Prairie", "Allegheny"].map((n) => draftFor(get(n), ws.templates, profile, 1, ctx)),
    ...sent("Penobscot", 6, 2), ...sent("Cumberland", 5), ...sent("Shenandoah", 4), ...sent("Hatteras", 8, 5),
    ...["Penobscot", "Brazos"].map((n) => draftFor(get(n), ws.linkedin.slice(0, 1), profile, 1, ctx, "linkedin")),
    ...["Brazos", "Prairie", "Allegheny"].map((n) => draftFor(get(n), ws.call, profile, 1, ctx, "call")),
    ...([["Cumberland", [["voicemail", 3]]], ["Shenandoah", [["none", 5], ["answered", 1]]]] as const).map(([n, l]) => l.reduce<Draft>((d, [got, on]) => logCall(d, got, ago(on)), draftFor(get(n), ws.call, profile, 1, ctx, "call"))),
  ];
  return ws;
}
