import { useSyncExternalStore } from "react";
import { buildMatcher, type Account, type CustomerType } from "@potluck/core";
import { NETWORK_HOSTS, NEWS_HOSTS, SELLER_HOSTS, checkCompanies, hunt, type HuntId, type HuntOut, type SourceContext } from "@potluck/sources";
import { marketAi } from "./ai";
import { bridgeAlive, bridgeFetch, bridgeToken } from "./bridge";
import { withFeature } from "./egress";
import { aiReady } from "./marketAi";
import { CAN_APOLLO } from "./meta";
import { siteFetch } from "./site";
import { onLock, sourceCache } from "./vault";
import type { Workspace } from "./workspace";

/** The current search. It lives outside the screen, so it carries on while you look at something else. Gone when the app locks; never written to disk. */
export interface HuntState extends HuntOut { busy: boolean; error: string }
const EMPTY: HuntState = { web: [], networks: [], sellers: [], steps: [], types: [], dropped: 0, busy: false, error: "" };
let state = EMPTY, run: AbortController | null = null;
const subs = new Set<() => void>();
const set = (p: Partial<HuntState>) => { state = { ...state, ...p }; subs.forEach((f) => f()); };
export const useHunt = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => state);
export const stopHunt = () => { run?.abort(); run = null; set({ busy: false, steps: state.steps.map((s) => (s.state === "wait" ? { ...s, state: "busy", note: "Stopped" } : s)) }); };
onLock.add(() => { run?.abort(); run = null; set(EMPTY); });

const HOSTS: Partial<Record<HuntId, string[]>> = { news: NEWS_HOSTS, networks: NETWORK_HOSTS, sellers: SELLER_HOSTS };
/** Network and reseller records only help people who sell to those. */
export const huntSources = (ws: Workspace): HuntId[] => (ws.packId === "infra-network" ? ["web", "news", "networks", "sellers"] : ["web", "news"]);
/** Sources that still need a yes, and their sites. */
export function toTurnOn(ws: Workspace): { ids: HuntId[]; hosts: string[] } {
  const ids = huntSources(ws).filter((id) => HOSTS[id] && !ws.finders.includes(id));
  return { ids, hosts: ids.flatMap((id) => HOSTS[id]!) };
}

/** Reads company websites through Potluck's server, or the helper app. */
async function siteReader(signal: AbortSignal): Promise<SourceContext | null> {
  if (CAN_APOLLO) return { fetch: siteFetch, cache: sourceCache, signal };
  const up = await bridgeAlive(bridgeToken()).catch(() => false);
  return up ? { fetch: bridgeFetch(bridgeToken() ?? ""), cache: sourceCache, signal } : null;
}
function knower(ws: Workspace) {
  const theirs = buildMatcher([...ws.accounts, ...ws.customers, ...ws.excludes]);
  return (a: Account) => theirs(a.name, a.domain)?.kind === "exact";
}
const sellerOf = (ws: Workspace) => ({ product: ws.profile.product ?? "", value: ws.profile.valueProp ?? "" });

export async function startHunt(ws: Workspace, types: CustomerType[], where: string) {
  run?.abort();
  const ctl = new AbortController();
  run = ctl;
  set({ ...EMPTY, busy: true, types });
  try {
    const sites = await siteReader(ctl.signal);
    await withFeature("find", () => hunt({
      seller: sellerOf(ws), types, where, ai: aiReady(ws) ? marketAi(ws, ctl.signal) : null, sites, known: knower(ws), use: huntSources(ws),
      open: { fetch: window.fetch.bind(window), cache: sourceCache, signal: ctl.signal },
    }, (r) => { if (run === ctl) set(r); }));
  } catch (e) { if (!ctl.signal.aborted) set({ error: (e as Error).message }); }
  finally { void sourceCache.flush().catch(() => undefined); if (run === ctl) { run = null; set({ busy: false }); } }
}

/** The sample has no AI, so it shows made-up companies after a moment. Nothing goes out. */
export function sampleHunt(types: CustomerType[], web: Account[]) {
  run?.abort(); const ctl = new AbortController(); run = ctl;
  set({ ...EMPTY, busy: true, types, steps: [{ id: "web", label: "Web", state: "wait", count: 0 }] });
  setTimeout(() => { if (run === ctl) { run = null; set({ busy: false, web, steps: [{ id: "web", label: "Web", state: "ok", count: web.length }] }); } }, 900);
}

/** Companies from a chat app's answer go through the same website check. Returns how many held up. */
export async function addFound(ws: Workspace, found: Account[]): Promise<{ kept: number; dropped: number }> {
  const ctl = new AbortController(), known = knower(ws), have = new Set(state.web.map((a) => a.domain));
  const fresh = found.filter((a) => !have.has(a.domain) && !known(a));
  run?.abort(); run = ctl;
  set({ busy: true, error: "" });
  try {
    const r = await withFeature("find", async () => checkCompanies(fresh, { seller: sellerOf(ws), sites: await siteReader(ctl.signal), ai: aiReady(ws) ? marketAi(ws, ctl.signal) : null }));
    if (ctl.signal.aborted) return { kept: 0, dropped: 0 };
    set({ web: [...state.web, ...r.kept], dropped: state.dropped + r.dropped });
    return { kept: r.kept.length, dropped: r.dropped };
  } finally { void sourceCache.flush().catch(() => undefined); if (run === ctl) { run = null; set({ busy: false }); } }
}
