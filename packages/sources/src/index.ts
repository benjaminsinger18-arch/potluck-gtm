import type { Account } from "@potluck/core";
import type { Source, SourceContext, SourceResult } from "./types";
import { dnsSource } from "./dns";
import { jobsSource } from "./jobs";
import { githubSource, hnSource, wikidataSource, peeringdbSource, crtSource } from "./more";
import { websiteSource, edgarSource } from "./bridge";
import { fdicSource } from "./fdic";
import { mapPhoneSource } from "./map-phone";
import { appSource, contractsSource, czechSource, domainAgeSource, finlandSource, franceSource, grantsSource, headlinesSource, legalSource, nonprofitSource, norwaySource, npmSource, plantsSource, productRecallsSource, recallsSource, trialsSource, webRankSource, wikiSource } from "./records";

export * from "./types";
export { peopleFrom } from "./people";
export { jobFit, reachFor, readContacts } from "./contacts";
export { fdicSource } from "./fdic";
export { detectTech, TXT_SIGNATURES } from "./dns";

export const SOURCES: Source[] = [websiteSource, mapPhoneSource, fdicSource, jobsSource, dnsSource, wikidataSource, legalSource, headlinesSource, appSource, contractsSource, plantsSource, grantsSource, domainAgeSource, webRankSource, wikiSource, franceSource, norwaySource, finlandSource, czechSource, recallsSource, productRecallsSource, trialsSource, githubSource, npmSource, hnSource, peeringdbSource, crtSource, nonprofitSource, edgarSource];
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
  // A source that fails five times in a row is down or has had enough of us. The rest of the list goes on without it.
  const bad = new Map<string, number>(), down = (s: Source) => (bad.get(s.id) ?? 0) >= 5;
  const worker = async () => {
    while (next < out.length && !ctx.signal?.aborted) {
      const i = next++;
      let a = out[i]!;
      // Every source is a different server, so one company asks them all at once. Added in order, so the first source still wins.
      const got = await Promise.all(sources.map((s) => (down(s) ? null : s.run(a, ctx).then((r) => { bad.set(s.id, 0); return r; }, (e: Error) => {
        if (!ctx.signal?.aborted) { errors.push({ account: a.name, source: s.id, error: e.message }); bad.set(s.id, (bad.get(s.id) ?? 0) + 1); }
        return null;
      }))));
      got.forEach((r, k) => { if (r) a = mergeResult(a, r, sources[k]!.id); });
      out[i] = a;
      onProgress?.(++done, out.length, a);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, out.length) }, worker));
  return { accounts: out, errors };
}

/** What a lookup changed, put on top of what the others found. The first to change a field keeps it. */
export function addNew(acc: Account, base: Account, found: Account): Account {
  const put = <T,>(to: Record<string, T> = {}, was: Record<string, T> = {}, now: Record<string, T> = {}) => ({ ...to, ...Object.fromEntries(Object.entries(now).filter(([k, v]) => v !== was[k] && to[k] === was[k])) });
  return found === base ? acc : { ...acc, fields: put(acc.fields, base.fields, found.fields), lists: put(acc.lists, base.lists, found.lists) };
}

export * from "./discover";
export * from "./market-data";
export * from "./market-run";
