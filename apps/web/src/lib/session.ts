import type { FoundShare } from "@potluck/ai";
import type { Account, MarketQuery } from "@potluck/core";
import type { FindStatus, MarketBase, Place, Target, Tip } from "@potluck/sources";

/** Results kept while the app is unlocked, so leaving a screen and coming back doesn't lose them. Never written to disk. */
export interface FindSession { what: string; where: string; miles: number; places: Place[]; place: Place; categoryId: string; targets: Target[]; status: FindStatus[]; fresh: string[] }
export interface MarketSession { text: string; q: MarketQuery; base: MarketBase; low: string; high: string; origin: "source" | "you" | "ai" | "none"; found?: FoundShare; tips: Tip[]; checking: boolean }

export interface NetworkSession { list: Account[]; q: string; type: string; state: string; signal: string; tier: string; sort: "like" | "fit" | "name"; mine: boolean }

export const session: { networks: NetworkSession | null; local: boolean; find: FindSession | null; market: MarketSession | null; prefill: { what: string; where: string } | null } = { networks: null, local: false, find: null, market: null, prefill: null };
export function clearSession() { session.networks = null; session.local = false; session.find = null; session.market = null; session.prefill = null; }
