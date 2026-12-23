import type { Account } from "@potluck/core";
import type { Source, SourceContext, SourceResult } from "./types";
import { dnsSource } from "./dns";
import { jobsSource } from "./jobs";
import { githubSource, hnSource, wikidataSource, peeringdbSource, crtSource } from "./more";
import { websiteSource, edgarSource } from "./bridge";

export * from "./types";
export { detectTech, TXT_SIGNATURES } from "./dns";

export const SOURCES: Source[] = [dnsSource, jobsSource, wikidataSource, githubSource, hnSource, peeringdbSource, crtSource, websiteSource, edgarSource];
export const getSource = (id: string) => SOURCES.find((s) => s.id === id);

/** What is known about a company, to tell whether a lookup added anything. */
const facts = (a: Account) => JSON.stringify([a.fields, Object.entries(a.lists ?? {}).filter(([, l]) => l.length)]);

/** Merge a source result into an account. Existing user-entered fields win over source data. */
export function mergeResult(a: Account, r: SourceResult, sourceId: string): Account {
  const fields = { ...a.fields };
  for (const [k, v] of Object.entries(r.fields ?? {})) {
    const cur = fields[k];
    if (cur === undefined || cur === null || cur === "" || String(fields[`_src_${k}`] ?? "") !== "") {
      fields[k] = v;
      fields[`_src_${k}`] = sourceId;
    }
  }
  const lists = { ...(a.lists ?? {}), ...(r.lists ?? {}) };
  if (r.notes?.length) lists.notes = [...new Set([...(a.lists?.notes ?? []), ...r.notes])];
  const next = { ...a, fields, lists };
  return facts(next) === facts(a) ? a : { ...next, updatedAt: new Date().toISOString() };
}

/** Run sources over accounts with limited concurrency. Errors are collected, not thrown. */
export async function enrich(
  accounts: Account[], sources: Source[], ctx: SourceContext,
  onProgress?: (done: number, total: number, a: Account) => void, concurrency = 4,
): Promise<{ accounts: Account[]; errors: { account: string; source: string; error: string }[] }> {
  const out = [...accounts];
  const errors: { account: string; source: string; error: string }[] = [];
  let next = 0, done = 0;
  const worker = async () => {
    while (next < out.length) {
      const i = next++;
      let a = out[i]!;
      for (const s of sources) {
        if (ctx.signal?.aborted) return;
        try { a = mergeResult(a, await s.run(a, ctx), s.id); }
        catch (e) { errors.push({ account: a.name, source: s.id, error: (e as Error).message }); }
      }
      out[i] = a;
      onProgress?.(++done, out.length, a);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, out.length) }, worker));
  return { accounts: out, errors };
}

export * from "./discover";
export * from "./market-data";
export * from "./market-run";
