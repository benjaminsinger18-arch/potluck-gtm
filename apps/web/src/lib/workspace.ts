import {
  getPack, type Account, type Draft, type FeatureDef, type Lift, type LogEntry, type MatchEntry,
  type ScoringConfig, type SenderProfile, type SignalEvent, type Template,
} from "@potluck/core";
import type { ProviderConfig } from "@potluck/ai";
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
  /** The user's own Apollo key. */
  apolloKey?: string;
  /** Show company icons, read from their own websites. */
  icons?: boolean;
  sources: string[];
  /** Find sources turned on (finder ids), plus "market" for the Market screen. */
  finders: string[];
  searches: SavedSearch[];
  /** The kinds of customer Find looks for, with the words it searches by. */
  who: { label: string; words: string[]; on: boolean }[];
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
    who: [],
    fit: { ...DEFAULT_FIT },
    piiShield: true,
    autoLockMin: 15,
    batchCap: 25,
  };
}
