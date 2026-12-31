import type { FoundShare } from "@potluck/ai";
import type { Account, MarketQuery, ScoringConfig } from "@potluck/core";
import type { FindStatus, MarketBase, Place, Target, Tip } from "@potluck/sources";

/** Results kept while the app is unlocked, so leaving a screen and coming back doesn't lose them. Not saved, except the last Market answer. */
export interface FindSession { what: string; where: string; miles: number; places: Place[]; place: Place; categoryId: string; targets: Target[]; status: FindStatus[]; fresh: string[] }
export interface MarketSession { text: string; q: MarketQuery; base: MarketBase; low: string; high: string; origin: "source" | "you" | "ai" | "none"; found?: FoundShare; tips: Tip[]; checking: boolean }

export interface NetworkSession { list: Account[]; q: string; type: string; state: string; signal: string; tier: string; sort: "like" | "fit" | "name" }

/** `rulesBefore`: the ranking rules from before the AI or Reset replaced them, for Undo. */
export const session: { rulesBefore: ScoringConfig | null;  networks: NetworkSession | null; tab: string; near: boolean; where: string; find: FindSession | null; market: MarketSession | null; prefill: { what: string; where: string; state?: string } | null } = { rulesBefore: null, networks: null, tab: "all", near: false, where: "United States", find: null, market: null, prefill: null };
export function clearSession() { session.rulesBefore = null; session.networks = null; session.tab = "all"; session.near = false; session.where = "United States"; session.find = null; session.market = null; session.prefill = null; }
