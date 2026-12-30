import type { Account, FieldValue } from "@potluck/core";

export interface SourceContext {
  fetch: typeof fetch;
  /** Simple cache (24h by default) so re-runs don't hammer free APIs. */
  cache?: { get(k: string): Promise<unknown | undefined>; set(k: string, v: unknown): Promise<void>; /** The last answer, up to a week old, for when the source won't answer now. */ old?(k: string): Promise<unknown | undefined> };
  signal?: AbortSignal;
  /** The job you sell to, like "Chief Lending Officer". A company's own site is read for that person, their number and their address. */
  buyer?: string;
  /** The same, when it depends on the company. */
  buyerFor?: (a: Account) => string;
  /** The whole run, when this is one company's copy of it. What a run loads once is kept under this. */
  run?: SourceContext;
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
  /** Potluck's server can ask for it (api/open.ts), so the helper isn't needed on the website. */
  open?: boolean;
  /** Seconds one company takes, for sources that must be asked slowly. They run after the rest, so a stop keeps everything else. */
  late?: number;
  run(a: Account, ctx: SourceContext): Promise<SourceResult>;
}

export async function cachedJson(ctx: SourceContext, url: string, init?: RequestInit, ms = 15_000): Promise<unknown> {
  const key = `src:${url}${typeof init?.body === "string" ? init.body : ""}`;
  const hit = await ctx.cache?.get(key);
  if (hit !== undefined) return hit;
  // One slow server must not hold up the rest. PeeringDB's big lists set their own, longer limit.
  const slow = AbortSignal.timeout(ms);
  const res = await ctx.fetch(url, { ...init, signal: ctx.signal ? AbortSignal.any([ctx.signal, slow]) : slow }).catch((e: unknown) => { throw slow.aborted ? new Error(`${new URL(url).host} took too long`) : e; });
  if (res.status === 404) { await ctx.cache?.set(key, null); return null; }
  if (!res.ok) throw new Error(`${new URL(url).host} returned ${res.status}`);
  const j = await res.json();
  // A name server that failed (DNS status 2) says so with a 200. That is no answer, so don't keep it.
  if ((j as { Status?: unknown } | null)?.Status === 2) throw new Error(`${new URL(url).host} had no answer`);
  await ctx.cache?.set(key, j);
  return j;
}

/** Every way Wikidata may have written a website, as search terms. Exact addresses: searching inside every one takes about a minute. */
export const siteForms = (d: string) => ["https://", "http://"].flatMap((p) => ["www.", ""].flatMap((w) => ["/", ""].map((e) => `<${p}${w}${d}${e}>`))).join(" ");

/** "acme-robotics.com" → ["acmerobotics", "acme-robotics", "acme"]: board/org slug guesses. */
export function slugGuesses(a: Account): string[] {
  const base = (a.domain ?? "").split(".")[0] ?? "";
  const fromName = a.name.toLowerCase().replace(/[^a-z0-9]+/g, "");
  return [...new Set([base.replace(/-/g, ""), base, fromName, base.split("-")[0] ?? ""].filter((s) => s.length >= 2))];
}
