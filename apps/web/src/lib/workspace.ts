import {
  getPack, type Account, type Draft, type FeatureDef, type Lift, type LogEntry, type MatchEntry,
  type ScoringConfig, type SenderProfile, type SignalEvent, type Template,
} from "@potluck/core";
import type { ProviderConfig } from "@potluck/ai";
import { PACK_DEMOS } from "./demo-data";
import { DEFAULT_FIT, type FitWeights, type Place } from "@potluck/sources";

/** A saved Find search. `seen` holds the place ids already shown and `from` the sources that have answered, so a rerun marks only what is new. */
export interface SavedSearch { id: string; what: string; place: Place; miles: number; at: string; seen: string[]; from: string[] }

export interface Workspace {
  v: 1;
  onboarded: boolean;
  packId: string;
  icp: Record<string, string>;
  profile: SenderProfile;
  config: ScoringConfig;
  templates: Template[];
  sequence: Template[];
  lookalike: { defs: FeatureDef[]; lifts: Lift[]; weight: number };
  accounts: Account[];
  customers: MatchEntry[];
  excludes: MatchEntry[];
  drafts: Draft[];
  log: LogEntry[];
  snapshots: { at: string; accounts: Account[] }[];
  events: SignalEvent[];
  ai: ProviderConfig;
  sources: string[];
  /** Find sources turned on (finder ids), plus "market" for the Market screen. */
  finders: string[];
  searches: SavedSearch[];
  fit: FitWeights;
  piiShield: boolean;
  autoLockMin: number;
  batchCap: number;
}

export function freshWorkspace(packId = "generic-b2b"): Workspace {
  const p = getPack(packId);
  return {
    v: 1,
    onboarded: false,
    packId: p.id,
    icp: {},
    profile: { company: "", product: "", valueProp: "", senderName: "", postalAddress: "", optOutLine: "", euWarning: false },
    config: structuredClone(p.scoring),
    templates: structuredClone(p.templates),
    sequence: structuredClone(p.sequence),
    lookalike: { defs: structuredClone(p.lookalike), lifts: [], weight: 0.4 },
    accounts: [],
    customers: [],
    excludes: [],
    drafts: [],
    log: [],
    snapshots: [],
    events: [],
    ai: { kind: "none" },
    sources: [],
    finders: [],
    searches: [],
    fit: { ...DEFAULT_FIT },
    piiShield: true,
    autoLockMin: 15,
    batchCap: 25,
  };
}

/** Demo data: fictional companies on reserved .example domains. No real customers or prospects. */
export function demoAccounts(packId?: string): Account[] {
  // Each pack has its own demo set, so the picked field shows A, B and C at once.
  const own = packId ? PACK_DEMOS[packId] : undefined;
  if (own) return own.map((a) => ({ ...structuredClone(a), id: a.domain ?? a.name }));
  const rows: [string, number, string, string, string[], string[]][] = [
    ["Orbitline Logistics", 420, "logistics", "us", ["Senior Data Engineer", "RevOps Manager", "AE, Mid-Market"], ["Google Workspace", "HubSpot", "Atlassian"]],
    ["Pinecrest Analytics", 140, "software", "us", ["Platform Engineer", "SRE"], ["Google Workspace", "Slack", "Atlassian", "Okta"]],
    ["Halcyon Freight", 2600, "logistics", "us", [], ["Microsoft 365", "Salesforce"]],
    ["Tidewater Health Tech", 85, "software", "us", ["Product Designer"], ["Google Workspace", "Intercom"]],
    ["Copperleaf Manufacturing", 760, "manufacturing", "us", ["Controls Engineer", "Plant IT Lead", "ERP Analyst", "Buyer"], ["Microsoft 365", "Proofpoint", "DocuSign"]],
    ["Quanta Ledger", 55, "fintech", "uk", ["Backend Engineer"], ["Google Workspace", "Stripe", "Slack"]],
    ["Bluebird Studio", 12, "media", "us", [], ["Google Workspace"]],
    ["Northwind Robotics", 310, "manufacturing", "us", ["Robotics Engineer", "Field Service Tech"], ["Microsoft 365", "HubSpot", "Zoom"]],
    ["Vellum Docs", 38, "software", "de", ["Frontend Engineer"], ["Google Workspace", "Notion", "Slack"]],
    ["Megacorp Global", 48000, "manufacturing", "us", ["Many roles"], ["Microsoft 365", "Salesforce", "Workday"]],
    ["Saltmarsh Retail", 900, "retail", "us", ["Store Manager"], ["Microsoft 365"]],
    ["Ironbridge Capital", 220, "fintech", "us", ["Compliance Analyst", "Data Engineer"], ["Microsoft 365", "Salesforce", "Okta", "DocuSign"]],
  ];
  return rows.map(([name, employees, industry, country, jobs, tech]) => {
    const domain = `${name.split(" ")[0]!.toLowerCase()}.example`;
    return { id: domain, name, domain, fields: { employees, industry, country }, lists: { jobs, tech } };
  });
}
