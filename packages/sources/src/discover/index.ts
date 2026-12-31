import type { Category } from "@potluck/core";
import type { SourceContext } from "../types";
import { mergeTargets } from "./merge";
import { osmFinder, overpassFinder } from "./osm";
import { bankFinder, breweryFinder, collegeFinder, contractorFinder, healthFinder, nonprofitFinder } from "./registries";
import { registerFinder } from "./states";
import type { Discoverer, FindQuery, FindStatus, Target } from "./types";

export * from "./types";
export * from "./merge";
export * from "./networks";
export * from "./news";
export * from "./sellers";
export * from "./company-site";
export { findPlaces, PLACE_HOSTS } from "./place";
export { splitCircle } from "./osm";
export { cleanPhone, cleanSite, milesBetween, niceName, withRetry, NOMINATIM_GAP_MS } from "./util";

export const DISCOVERERS: Discoverer[] = [osmFinder, overpassFinder, contractorFinder, breweryFinder, bankFinder, collegeFinder, healthFinder, nonprofitFinder, registerFinder];
export const findersFor = (c: Category) => DISCOVERERS.filter((d) => d.supports(c));

/**
 * Ask every source at once. `ctxFor` returns null when a source can't run here (no helper).
 * `onUpdate` fires as each one answers, so results show up early. One failure never stops the others; a stop does.
 */
export async function discover(
  q: FindQuery, list: Discoverer[], ctxFor: (d: Discoverer) => SourceContext | null,
  onUpdate?: (targets: Target[], status: FindStatus[]) => void,
): Promise<{ targets: Target[]; status: FindStatus[] }> {
  const status: FindStatus[] = list.map((d) => ({ id: d.id, label: d.label, state: "wait", count: 0 }));
  const lists: Target[][] = list.map(() => []);
  let signal: AbortSignal | undefined;
  const tell = () => onUpdate?.(mergeTargets(lists), status.map((s) => ({ ...s })));
  await Promise.all(list.map(async (d, i) => {
    const ctx = ctxFor(d);
    if (!ctx) { status[i]!.state = "helper"; return; }
    signal ??= ctx.signal;
    try {
      lists[i] = await d.find(q, ctx);
      status[i] = { ...status[i]!, state: "ok", count: lists[i]!.length };
    } catch { status[i]!.state = "busy"; }
    if (!ctx.signal?.aborted) tell();
  }));
  if (signal?.aborted) throw new DOMException("Stopped", "AbortError");
  return { targets: mergeTargets(lists), status };
}
export * from "./hunt";
