import type { Account } from "@potluck/core";
import type { Source, SourceContext, SourceResult } from "./types";
import { dnsSource } from "./dns";
import { jobsSource } from "./jobs";
import { githubSource, hnSource, wikidataSource, peeringdbSource, crtSource } from "./more";
import { websiteSource, edgarSource } from "./bridge";
import { fdicSource } from "./fdic";
import { creditUnionSource } from "./credit-unions";
import { careSource } from "./health";
import { aiModelsSource, vehicleSource } from "./makers";
import { mapPhoneSource } from "./map-phone";
import { truckSource } from "./trucks";
import { appSource, contractsSource, czechSource, domainAgeSource, finlandSource, franceSource, grantsSource, headlinesSource, legalSource, nonprofitSource, norwaySource, npmSource, plantsSource, productRecallsSource, recallsSource, trialsSource, webRankSource, wikiSource } from "./records";

export * from "./types";
import { isName } from "./people";
export { isName, peopleFrom } from "./people";
export { readBasics, readPerson, searchCompany, withWeb, type WebCompany, type WebPerson } from "./person";
export { linksFrom, robotsBlocks } from "./bridge";
export { emailIn, jobFit, reachFor, readContacts } from "./contacts";
export { fdicSource } from "./fdic";
export { detectTech, TXT_SIGNATURES } from "./dns";

export const SOURCES: Source[] = [websiteSource, mapPhoneSource, fdicSource, creditUnionSource, careSource, vehicleSource, truckSource, jobsSource, dnsSource, wikidataSource, legalSource, headlinesSource, appSource, contractsSource, plantsSource, grantsSource, domainAgeSource, webRankSource, wikiSource, franceSource, norwaySource, finlandSource, czechSource, recallsSource, productRecallsSource, trialsSource, githubSource, npmSource, aiModelsSource, hnSource, peeringdbSource, crtSource, nonprofitSource, edgarSource];
export const getSource = (id: string) => SOURCES.find((s) => s.id === id);

/** What is known about a company, to tell whether a lookup added anything. */
const facts = (a: Account) => JSON.stringify([a.fields, Object.entries(a.lists ?? {}).filter(([, l]) => l.length)]);

/** What belongs together: a number and whose it is, a person and their title. Never half from one source and half from another. */
const TOGETHER = [["phone", "phone_for"], ["email", "email_for"], ["contact", "contact_title", "contact_source", "contact_backup", "contact_linkedin"]];
/** Who to believe about a contact, best first: the company itself, then official registers, then what volunteers keep up. */
const TRUST = ["website", "npi", "nhtsa", "ncua", "norway", "france", "edgar", "wikidata", "trucks", "mapphone", "github"];
const trust = (id: string) => { const i = TRUST.indexOf(id); return i < 0 ? TRUST.length : i; };

const SHARED = /^(?:Main line|Head office|Map listing|Company number|Shared inbox|Company address|Press|Investor|Support)/;

/** Leaves out a source's contact details when better ones are there, and clears the old ones when these are better. */
function settle(have: Account["fields"], found: Account["fields"], id: string) {
  const fields = { ...have }, got = { ...found };
  for (const set of TOGETHER) {
    const main = set[0]!, cur = fields[main], from = String(fields[`_src_${main}`] ?? "");
    if (cur === undefined || cur === null || cur === "" || from === id || String(cur) === String(got[main] ?? "")) continue;
    // A switchboard or shared inbox gives way to a named person, wherever that came from. The main number is kept beside it.
    const plain = main === "phone" && !have.phone_for && !from && (!have.contact || have._src_contact || /^\D*1?\D*8(?:00|33|44|55|66|77|88)\D/.test(String(cur))), whose = (f: Account["fields"]) => String(f[`${main}_for`] ?? "") || (f === fields && plain ? "Company number" : ""), named = (s: string) => isName(s.split(",")[0]!);
    const press = (main === "phone" || main === "email") && ((named(whose(got)) && SHARED.test(whose(fields))) || (/^(?:Press|Investor)/.test(whose(fields)) && !/^(?:Press|Investor)/.test(whose(got))));
    if (press && main === "phone" && got.phone && !fields.main_phone) { fields.main_phone = cur; if (from) fields._src_main_phone = from; }
    if ((!from && !(press && plain)) || !got[main] || (!press && trust(from) <= trust(id))) for (const k of set) delete got[k];
    else for (const k of set) { delete fields[k]; delete fields[`_src_${k}`]; }
  }
  return { fields, got };
}

/** Merge a source result into an account. Existing user-entered fields win over source data. */
export function mergeResult(a: Account, r: SourceResult, sourceId: string): Account {
  const { fields, got } = settle(a.fields, r.fields ?? {}, sourceId);
  for (const [k, v] of Object.entries(got)) {
    const cur = fields[k];
    if (cur === undefined || cur === null || cur === "" || String(fields[`_src_${k}`] ?? "") !== "") {
      fields[k] = v;
      fields[`_src_${k}`] = sourceId;
    }
  }
  const lists = { ...(a.lists ?? {}), ...(r.lists ?? {}) };
  // More people to try, from more than one place. The company's own site first, nobody twice.
  const mine = a.lists?.other_contacts ?? [], more = r.lists?.other_contacts;
  if (more?.length) { const who = new Set<string>(); lists.other_contacts = (sourceId === "website" ? [...more, ...mine] : [...mine, ...more]).filter((o) => { const n = o.split(",")[0]!.toLowerCase(); return !who.has(n) && !!who.add(n); }).slice(0, 8); }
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
      const mine = ctx.buyerFor ? { ...ctx, buyer: ctx.buyerFor(a), run: ctx } : ctx;
      // Every source is a different server, so one company asks them all at once. Added in order, so the first source still wins.
      const got = await Promise.all(sources.map((s) => (down(s) ? null : s.run(a, mine).then((r) => { bad.set(s.id, 0); return r; }, (e: Error) => {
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
