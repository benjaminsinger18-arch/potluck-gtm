import type { Account, FieldValue } from "@potluck/core";

export interface SourceContext {
  fetch: typeof fetch;
  /** Simple cache (24h by default) so re-runs don't hammer free APIs. */
  cache?: { get(k: string): Promise<unknown | undefined>; set(k: string, v: unknown): Promise<void> };
  signal?: AbortSignal;
}

export interface SourceResult {
  fields?: Record<string, FieldValue>;
  lists?: Record<string, string[]>;
  notes?: string[];
}

export interface Source {
  id: string;
  label: string;
  emoji: string;
  blurb: string;
  /** Exactly what leaves the device, shown before the user turns the source on. */
  sends: string;
  hosts: string[];
  /** False: the browser can't call it (CORS). It runs through the local CLI bridge. */
  browser: boolean;
  run(a: Account, ctx: SourceContext): Promise<SourceResult>;
}

export async function cachedJson(ctx: SourceContext, url: string, init?: RequestInit): Promise<unknown> {
  const key = `src:${url}`;
  const hit = await ctx.cache?.get(key);
  if (hit !== undefined) return hit;
  const res = await ctx.fetch(url, { ...init, signal: ctx.signal });
  if (res.status === 404) { await ctx.cache?.set(key, null); return null; }
  if (!res.ok) throw new Error(`${new URL(url).host} returned ${res.status}`);
  const j = await res.json();
  await ctx.cache?.set(key, j);
  return j;
}

/** "acme-robotics.com" → ["acmerobotics", "acme-robotics", "acme"]: board/org slug guesses. */
export function slugGuesses(a: Account): string[] {
  const base = (a.domain ?? "").split(".")[0] ?? "";
  const fromName = a.name.toLowerCase().replace(/[^a-z0-9]+/g, "");
  return [...new Set([base.replace(/-/g, ""), base, fromName, base.split("-")[0] ?? ""].filter((s) => s.length >= 2))];
}
