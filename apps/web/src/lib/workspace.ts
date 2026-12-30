import {
  CALL, LINKEDIN, NO_BRAND, getPack, withPersonal, type Account, type Brand, type Draft, type FeatureDef, type Lift, type LogEntry, type Makers, type MatchEntry, type OutreachChannel,
  type ScoringConfig, type SenderProfile, type SignalEvent, type Template,
} from "@potluck/core";
import type { ProviderConfig } from "@potluck/ai";
import { DEFAULT_FIT, type FitWeights, type Place } from "@potluck/sources";

/** A saved Find search. `seen` holds the place ids already shown and `from` the sources that have answered, so a rerun marks only what is new. */
import type { MarketSession } from "./session";

export interface SavedSearch { id: string; what: string; place: Place; miles: number; at: string; seen: string[]; from: string[] }

export interface Workspace {
  v: 1;
  onboarded: boolean;
  packId: string;
  icp: Record<string, string>;
  /** Who decides, where you changed the guess. */
  makers: Makers;
  profile: SenderProfile;
  config: ScoringConfig;
  templates: Template[];
  sequence: Template[];
  linkedin: Template[];
  call: Template[];
  /** How each kind of message should sound, in your own words. */
  ask: Partial<Record<OutreachChannel | "rank", string>>;
  /** Your voice and look, used in messages and in the app. */
  brand: Brand;
  lookalike: { defs: FeatureDef[]; lifts: Lift[]; weight: number };
  accounts: Account[];
  customers: MatchEntry[];
  excludes: MatchEntry[];
  drafts: Draft[];
  log: LogEntry[];
  /** The day you last downloaded or restored a backup, and the day "Later" hides the reminder until. */
  backedUp?: string;
  backupLater?: string;
  /** The old made-up companies were taken out once. After that, a name on that list is yours. */
  cleaned?: boolean;
  /** `cleared`: changes since this save that you cleared, so comparing again leaves them out. */
  snapshots: { at: string; accounts: Account[]; cleared?: string[] }[];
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
  /** The last Market question and its answer. */
  market?: MarketSession;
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
    makers: {},
    profile: { company: "", product: "", valueProp: "", senderName: "", postalAddress: "", optOutLine: "", euWarning: false },
    config: structuredClone(p.scoring),
    templates: structuredClone(p.templates),
    sequence: structuredClone(p.sequence),
    linkedin: structuredClone(LINKEDIN),
    call: structuredClone(CALL),
    ask: {},
    brand: { ...NO_BRAND },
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

/** A saved workspace, with anything newer than it filled in. */
export function openWorkspace(saved: Partial<Workspace>): Workspace {
  const w = { ...freshWorkspace(), ...saved };
  return { ...w, brand: { ...NO_BRAND, ...w.brand }, templates: withPersonal(w.templates) };
}
