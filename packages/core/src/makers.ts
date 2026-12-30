import type { Account } from "./types";

/** Who signs for what you sell: it depends on the size of the company and on what kind of company it is. */
export type Size = "small" | "mid" | "large";
export const SIZES: { id: Size; label: string; hint: string }[] = [{ id: "small", label: "Small", hint: "Under 50 people" }, { id: "mid", label: "Medium", hint: "50 to 999 people" }, { id: "large", label: "Large", hint: "1,000 people or more" }];
export type Team = "Lending" | "IT" | "Finance" | "HR" | "Marketing" | "Sales" | "Purchasing" | "Operations" | "Risk" | "Engineering";
export type Kind = "bank" | "health" | "school" | "maker" | "food" | "transport" | "build" | "shop" | "stay" | "software" | "nonprofit" | "public" | "energy" | "firm" | "other";
/** What you set yourself, by kind of company and size. Anything left out uses the guess. */
export type Makers = Partial<Record<Kind, Partial<Record<Size, string>>>>;

export const KINDS: { id: Kind; label: string; is: RegExp }[] = [
  { id: "bank", label: "Banks and credit unions", is: /\b(?:banks?|banking|bancorp|bankshares|credit unions?|savings|lenders?|financial institution)\b/i },
  { id: "health", label: "Hospitals and clinics", is: /\b(?:hospitals?|clinics?|health ?care|health system|medical|dent(?:al|ists?)|physicians?|nursing|pharmac\w+|veterinar\w+|vet)\b/i },
  { id: "school", label: "Schools and universities", is: /\b(?:universit\w+|colleges?|schools?|school district|education|academy|institute of technology)\b/i },
  { id: "food", label: "Food and drink makers", is: /\b(?:brew\w+|winer\w+|distiller\w+|food (?:production|products|processing|manufactur\w+)|food|foods|bak(?:ery|eries|ing)|dairy|beverages?|snacks?|meat)\b/i },
  { id: "transport", label: "Trucking and logistics", is: /\b(?:truck\w*|freight|logistics|carriers?|shipping|transport\w*|warehous\w+|3pl|courier)\b/i },
  { id: "build", label: "Construction and property", is: /\b(?:construct\w+|contractors?|builders?|roofing|plumb\w+|hvac|electrical contract\w+|real estate|property manage\w+|architect\w*)\b/i },
  { id: "stay", label: "Restaurants and hotels", is: /\b(?:restaurants?|hotels?|hospitality|cafes?|bars?|catering|resorts?|casinos?)\b/i },
  { id: "energy", label: "Energy and utilities", is: /\b(?:energy|utilit\w+|electric (?:power|cooperative)|solar|oil|gas|water district|power company)\b/i },
  { id: "software", label: "Software and tech", is: /\b(?:software|saas|internet|technology|tech|fintech|cloud|hosting|isp|telecom\w*|networks?|data cent\w+|ai|artificial intelligence|video games?|semiconductors?)\b/i },
  { id: "maker", label: "Manufacturers", is: /\b(?:manufactur\w+|machin\w+|steel|industrial|plastics?|chemicals?|automo\w+|aerospace|factory|fabricat\w+|electronics|tools?|robotics)\b/i },
  { id: "shop", label: "Shops and online stores", is: /\b(?:retail\w*|e-?commerce|online store|shops?|stores?|grocer\w*|supermarkets?|apparel|fashion|shoes|cosmetics|sporting goods|consumer goods)\b/i },
  { id: "nonprofit", label: "Nonprofits", is: /\b(?:non-?profits?|charit\w+|foundation|ngo|church|association|museum)\b/i },
  { id: "public", label: "Government", is: /\b(?:government|city of|county of|municipal\w*|agency|public sector|state of|police|fire department)\b/i },
  { id: "firm", label: "Law, accounting and consulting", is: /\b(?:law firm|attorneys?|legal services|accounting|accountants?|cpa|consult\w+|advis\w+|agency|staffing|insurance)\b/i },
];
export const kindLabel = (k: Kind) => KINDS.find((x) => x.id === k)?.label ?? "Everyone else";

/** What kind of company it is: by its industry, else by its own name. */
export function kindOf(a: Account): Kind {
  const f = a.fields, said = [f.industry, f.segment, f.care_type, f.charter_type].filter(Boolean).join(" ");
  if (f.fdic_cert || f.ncua_charter) return "bank";
  return (said && KINDS.find((k) => k.is.test(said))?.id) || KINDS.find((k) => k.is.test(a.name))?.id || "other";
}

const count = (v: unknown) => { const n = Number(String(v ?? "").replace(/[,+\s]/g, "").match(/\d+(?:\.\d+)?k?/i)?.[0]?.replace(/k$/i, "000") ?? NaN); return Number.isFinite(n) ? n : 0; };
/** How big it is, or null when nothing says so. */
export function sizeOf(a: Account): Size | null {
  const f = a.fields, staff = count(f.employees) || count(f.staff_band), assets = Number(f.total_assets_usd) || 0;
  if (staff) return staff < 50 ? "small" : staff < 1000 ? "mid" : "large";
  if (assets) return assets < 2e8 ? "small" : assets < 1e10 ? "mid" : "large";
  if (f.ticker) return "large";
  return Number(f.power_units) >= 200 || Number(f.offices) >= 100 ? "large" : null;
}

const TEAMS: [Team, RegExp][] = [
  ["Lending", /\b(?:lend\w*|loans?|credit officer|underwrit\w*|borrowers?)\b/i],
  ["HR", /\b(?:hr|human resources|people (?:ops|team|operations)|recruit\w*|hiring|payroll|talent|benefits|employees? engagement)\b/i],
  ["Finance", /\b(?:cfo|financ\w*|accounting|controller|treasur\w+|invoic\w*|accounts payable|month[- ]end|expenses?|billing)\b/i],
  ["Risk", /\b(?:risk|complian\w*|audits?|legal|counsel|privacy|fraud)\b/i],
  ["IT", /\b(?:cio|ciso|it|information technology|security|cyber\w*|network\w*|infrastructure|servers?|optics|transceivers?|wi-?fi|hosting)\b/i],
  ["Engineering", /\b(?:cto|engineer\w*|developers?|devops|apis?|sdk|code|r ?& ?d)\b/i],
  ["Marketing", /\b(?:cmo|marketing|brand\w*|advertis\w*|seo|social media|content|sponsorships?|e-?commerce|growth)\b/i],
  ["Sales", /\b(?:cro|sales|revenue|crm|pipeline|prospect\w*|leads)\b/i],
  ["Purchasing", /\b(?:purchas\w*|procure\w*|sourcing|suppl(?:y|ier|iers))\b/i],
  ["Operations", /\b(?:coo|operat\w*|plant|fleet|dispatch|schedul\w*|logistics|facilit\w*|maintenance|office)\b/i],
];
export const teamOf = (text: string): Team | null => TEAMS.find(([, re]) => re.test(text))?.[0] ?? null;

/** The usual title that signs, by team: small, medium, large. A big company's chief hardly ever picks a tool, so there it is one step down. */
const USUAL: Record<Team, [string, string, string]> = {
  Lending: ["President", "Chief Lending Officer", "Head of Commercial Lending"], IT: ["Owner", "IT Director", "VP of IT"], Finance: ["Owner", "CFO", "VP of Finance"], HR: ["Owner", "HR Director", "VP of Human Resources"],
  Marketing: ["Owner", "Marketing Director", "VP of Marketing"], Sales: ["Owner", "Sales Director", "VP of Sales"], Purchasing: ["Owner", "Purchasing Manager", "Director of Procurement"], Operations: ["Owner", "Director of Operations", "VP of Operations"],
  Risk: ["Owner", "Compliance Director", "Chief Compliance Officer"], Engineering: ["Founder", "VP of Engineering", "Director of Engineering"],
};
/** Where a trade has its own title for it. */
const TRADE: Partial<Record<Kind, Partial<Record<Team, [string, string, string]>>>> = {
  bank: { Lending: USUAL.Lending, IT: ["President", "Chief Information Officer", "Head of Digital Banking"], Finance: ["President", "CFO", "Treasurer"], Risk: ["President", "Chief Risk Officer", "Head of Compliance"], Operations: ["President", "Chief Operating Officer", "Head of Operations"], Marketing: ["President", "Marketing Director", "Chief Marketing Officer"], HR: ["President", "HR Director", "Head of Human Resources"], Sales: ["President", "Chief Banking Officer", "Head of Commercial Banking"] },
  health: { IT: ["Practice Manager", "IT Director", "Chief Information Officer"], Operations: ["Practice Manager", "Chief Operating Officer", "VP of Operations"], Finance: ["Practice Manager", "CFO", "VP of Revenue Cycle"], HR: ["Practice Manager", "HR Director", "VP of Human Resources"], Purchasing: ["Practice Manager", "Materials Manager", "Director of Supply Chain"], Risk: ["Practice Manager", "Compliance Officer", "Chief Compliance Officer"] },
  school: { IT: ["Head of School", "Director of Technology", "Chief Information Officer"], Finance: ["Business Manager", "Business Manager", "VP of Finance"], Operations: ["Head of School", "Director of Facilities", "VP of Operations"], HR: ["Head of School", "HR Director", "VP of Human Resources"], Marketing: ["Head of School", "Director of Communications", "VP of Enrollment"], Purchasing: ["Business Manager", "Purchasing Manager", "Director of Procurement"] },
  maker: { Operations: ["Owner", "Plant Manager", "VP of Manufacturing"], Engineering: ["Owner", "Engineering Manager", "VP of Engineering"], Purchasing: ["Owner", "Purchasing Manager", "VP of Supply Chain"] },
  food: { Operations: ["Owner", "Plant Manager", "VP of Operations"], Purchasing: ["Owner", "Purchasing Manager", "VP of Supply Chain"], Marketing: ["Owner", "Brand Manager", "VP of Marketing"] },
  transport: { Operations: ["Owner", "Fleet Manager", "VP of Operations"], IT: ["Owner", "IT Manager", "VP of Technology"], HR: ["Owner", "Driver Recruiting Manager", "VP of Human Resources"], Risk: ["Owner", "Safety Director", "VP of Safety"] },
  build: { Operations: ["Owner", "Operations Manager", "VP of Construction"], Finance: ["Owner", "Controller", "CFO"], Risk: ["Owner", "Safety Director", "VP of Safety"] },
  stay: { Operations: ["Owner", "General Manager", "VP of Operations"], Marketing: ["Owner", "Marketing Manager", "VP of Marketing"], Purchasing: ["Owner", "General Manager", "Director of Procurement"], HR: ["Owner", "General Manager", "VP of Human Resources"] },
  software: { IT: ["Founder", "Head of IT", "Director of IT"], Operations: ["Founder", "Head of Operations", "VP of Operations"], Sales: ["Founder", "Head of Sales", "VP of Sales"], Marketing: ["Founder", "Head of Marketing", "VP of Marketing"], Finance: ["Founder", "Head of Finance", "VP of Finance"], HR: ["Founder", "Head of People", "VP of People"], Risk: ["Founder", "Head of Security", "Chief Information Security Officer"], Purchasing: ["Founder", "Head of Operations", "Director of Procurement"] },
  shop: { Operations: ["Owner", "Operations Manager", "VP of Store Operations"], Marketing: ["Owner", "Head of E-commerce", "VP of E-commerce"], IT: ["Owner", "IT Manager", "VP of Technology"] },
  nonprofit: { Operations: ["Executive Director", "Operations Director", "Chief Operating Officer"], Finance: ["Executive Director", "Finance Director", "CFO"], Marketing: ["Executive Director", "Development Director", "Chief Development Officer"], IT: ["Executive Director", "IT Manager", "IT Director"], HR: ["Executive Director", "HR Manager", "HR Director"] },
  public: { IT: ["City Manager", "IT Director", "Chief Information Officer"], Operations: ["City Manager", "Public Works Director", "Director of Operations"], Finance: ["City Clerk", "Finance Director", "CFO"], Purchasing: ["City Clerk", "Purchasing Manager", "Chief Procurement Officer"], HR: ["City Manager", "HR Director", "HR Director"] },
  energy: { Operations: ["General Manager", "Operations Manager", "VP of Operations"], IT: ["General Manager", "IT Manager", "VP of IT"], Engineering: ["General Manager", "Engineering Manager", "Director of Grid Engineering"] },
  firm: { Operations: ["Managing Partner", "Director of Operations", "Chief Operating Officer"], IT: ["Managing Partner", "IT Director", "Chief Information Officer"], Finance: ["Managing Partner", "Finance Director", "CFO"], Marketing: ["Managing Partner", "Marketing Director", "Chief Marketing Officer"], HR: ["Managing Partner", "HR Director", "Chief People Officer"], Sales: ["Managing Partner", "Business Development Director", "Head of Business Development"] },
};
const BOSS = /^(?:(?:co-?)?founders?|owners?|ceo|chief executive(?: officer)?|president|managing director|department head|(?:founder|owner)\/(?:ceo|president|gm))$/i;

export interface MakerInput { /** The buyer named in the playbook. */ buyer?: string; /** What you sell, in your words. */ sells?: string; /** Set by hand. */ makers?: Makers; /** The usual buyer in your field, when nothing else says. */ usual?: string }
/** The best guess at who decides, before anything you changed. */
export function guessMaker(kind: Kind, size: Size, m: MakerInput): string {
  const buyer = (m.buyer || m.usual || "").split(/\s*(?:[,;|\n]|\bor\b|\band\b)\s*/i)[0]!.trim().slice(0, 60), boss = !buyer || BOSS.test(buyer), at = SIZES.findIndex((s) => s.id === size);
  const team = (!boss && teamOf(buyer)) || teamOf(m.sells ?? "") || "Operations", usual = TRADE[kind]?.[team] ?? USUAL[team];
  // The title you named is right for the companies in the middle. Smaller ones don't have it, and in big ones somebody under them picks.
  return !boss && (size === "mid" || (size === "large" && !/^(?:chief|c[a-z]o\b)/i.test(buyer))) ? buyer : boss && buyer && size === "small" && m.buyer ? buyer : usual[at]!;
}
/** Who decides at a company of this kind and size: your own choice first. */
export const makerFor = (kind: Kind, size: Size, m: MakerInput): string => m.makers?.[kind]?.[size]?.trim() || guessMaker(kind, size, m);
export const makerAt = (a: Account, m: MakerInput): string => makerFor(kindOf(a), sizeOf(a) ?? "mid", m);

/** Asks an AI to fill in the whole table for what you sell. */
export const makersPrompt = (sells: string, buyer: string, kinds: Kind[]) => ({
  system: "You know who signs for a purchase in every kind of company. Answer with JSON only.",
  user: `I sell: ${sells || "business software"}\nMy usual buyer: ${buyer || "not sure"}\n\nFor each kind of company below, give the ONE job title that decides on buying this, at three sizes: small (under 50 people), mid (50 to 999), large (1,000 or more). Use the real title that trade uses. At a large company name the head of the team that uses it, not the CEO or founder. Titles only, at most 5 words.\n\nKinds:\n${kinds.map((k) => `${k}: ${kindLabel(k)}`).join("\n")}\n\nJSON: {"${kinds[0] ?? "bank"}":{"small":"","mid":"","large":""}}`,
});
export function readMakers(answer: string): Makers {
  let j: unknown; try { j = JSON.parse(answer.slice(answer.indexOf("{"), answer.lastIndexOf("}") + 1)); } catch { return {}; }
  const out: Makers = {};
  for (const k of [...KINDS.map((x) => x.id), "other" as const]) { const row = (j as Record<string, unknown>)?.[k] as Record<string, unknown> | undefined; for (const { id } of SIZES) { const t = row?.[id]; if (typeof t === "string" && /^[\p{L}][\p{L} ,&/.'-]{2,59}$/u.test(t.trim())) (out[k] ??= {})[id] = t.trim(); } }
  return out;
}
