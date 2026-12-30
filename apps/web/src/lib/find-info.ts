import type { Account } from "@potluck/core";
import { addNew, enrich, type Source } from "@potluck/sources";
import { sourceCache } from "./vault";
import { withFeature } from "./egress";
import { bridgeFetch, bridgeToken } from "./bridge";
import { siteFetch } from "./site";
import { openFetch } from "./open";
import { CAN_APOLLO } from "./meta";

/** Company websites, and registers that don't answer web pages, can also be asked by Potluck's server. */
const viaServer = (s: Source) => (s.id === "website" || !!s.open) && CAN_APOLLO;
export const canRun = (s: Source, bridge: boolean) => s.browser || bridge || viaServer(s);

/** Rough minutes for a list, or 0 when it is quick. The slow sources work side by side, so the slowest one sets the time. */
export const minutesFor = (n: number, sources: Source[]) => { const m = (n * Math.max(0, ...sources.map((s) => s.late ?? 0))) / 60; return m < 1 ? 0 : Math.round(m); };

/** Looks companies up in the sources given. Fast ones first; whatever came back is in `accounts`, even after a stop. */
export async function findInfo(targets: Account[], sources: Source[], signal: AbortSignal, onProgress?: (done: number, total: number, name: string) => void, buyerFor?: (a: Account) => string): Promise<{ accounts: Account[]; errors: { account: string; source: string; error: string }[]; failed?: string }> {
  const direct = window.fetch.bind(window);
  const groups = [
    { sources: sources.filter((s) => s.browser && !s.late), fetch: direct, at: 6 },
    { sources: sources.filter((s) => !s.browser && viaServer(s) && !s.open), fetch: siteFetch, at: 6 },
    { sources: sources.filter((s) => !s.browser && viaServer(s) && s.open), fetch: openFetch, at: 6 },
    { sources: sources.filter((s) => !s.browser && !viaServer(s)), fetch: bridgeFetch(bridgeToken() ?? ""), at: 6 },
  ].filter((g) => g.sources.length), late = sources.filter((s) => s.browser && s.late), steps = groups.length + (late.length ? 1 : 0);
  let accounts = targets;
  const errors: { account: string; source: string; error: string }[] = [];
  try {
    await withFeature("enrich", async () => {
      for (const [i, g] of groups.entries()) {
        if (signal.aborted) break;
        const r = await enrich(accounts, g.sources, { fetch: g.fetch, cache: sourceCache, signal, buyerFor }, (d, t, a) => onProgress?.(Math.floor((i * t + d) / steps), t, a.name), g.at);
        accounts = r.accounts; errors.push(...r.errors);
      }
      if (signal.aborted || !late.length) return;
      // The slow ones, last, so a stop keeps everything else. Each goes down the list at its own pace instead of waiting for the slowest.
      const base = accounts, done = late.map(() => 0);
      const got = await Promise.all(late.map((s, k) => enrich(base, [s], { fetch: direct, cache: sourceCache, signal }, (d, t, a) => { done[k] = d; onProgress?.(Math.floor(((groups.length + Math.min(...done) / t) / steps) * t), t, a.name); }, 2)));
      accounts = base.map((a, i) => got.reduce((acc, r) => addNew(acc, a, r.accounts[i]!), a));
      errors.push(...got.flatMap((r) => r.errors));
    });
  } catch (e) { return { accounts, errors, failed: (e as Error).message }; }
  return { accounts, errors };
}
