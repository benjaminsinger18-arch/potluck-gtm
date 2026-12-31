import type { Account } from "@potluck/core";
import { createProvider } from "@potluck/ai";
import { fillFrom, loadNetworks, matchOwn, searchCompany, withWeb } from "@potluck/sources";
import { marketAi } from "./ai";
import { withFeature } from "./egress";
import { aiReady } from "./marketAi";
import { buyerOf } from "./reach";
import { today } from "./utils";
import { sourceCache } from "./vault";
import type { Workspace } from "./workspace";

const has = (a: Account, k: string) => String(a.fields[k] ?? "").trim() !== "";
/** The connected AI can search the web by itself. */
export const canSearch = (ws: Workspace) => aiReady(ws) && !!createProvider(ws.ai)?.search;
/** Worth a web search: nobody named, no website or no size, and not searched before. */
export const wantsWeb = (a: Account) => !!a.name.trim() && !has(a, "contact_web") && (!has(a, "contact") || !a.domain || !has(a, "employees"));

/** One company through the AI's web search. What it finds fills blanks. `spare`: nobody asked for it. */
export async function webLook(ws: Workspace, a: Account, signal: AbortSignal, spare = false): Promise<Account> {
  const w = await searchCompany(a, buyerOf(ws, a), marketAi(ws, signal, spare));
  return w ? withWeb(a, w, today()) : a;
}

let loading: Promise<Account[]> | null = null;
/** PeeringDB's list. Whoever asks while it loads gets the same answer: it has an hourly limit. */
export const networks = (): Promise<Account[]> => (loading ??= withFeature("find", () => loadNetworks({ fetch: window.fetch.bind(window), cache: sourceCache }))
  .finally(() => { loading = null; void sourceCache.flush().catch(() => undefined); }));

/** Networks in PeeringDB, matched on this device: no company name goes out. */
export async function fromRegistry(accounts: Account[]): Promise<Account[]> {
  const nets = await networks();
  const own = matchOwn(nets, accounts), mine = new Map(accounts.map((a) => [a.id, a]));
  return nets.flatMap((n) => { const m = mine.get(own.get(n.id) ?? ""); return m && m.id !== n.id && m.fields.net_type === undefined ? [fillFrom(m, n)] : []; });
}

/** `got` fills blanks in `now`: what you changed meanwhile wins. */
export const fillBlanks = (now: Account, got: Account): Account => ({ ...got, ...now, domain: now.domain || got.domain, fields: { ...got.fields, ...now.fields }, lists: { ...got.lists, ...now.lists } });
