import { checkPrompt, findPrompt, knowPrompt, readJson, resultsPrompt, searchPrompt, storiesPrompt, wordsPrompt, type Seller } from "@potluck/ai";
import { applyChecks, fromSite, parked, pickResults, proof, readFound, readResults, readStories, readWords, sameCompany, type Account, type CompanySite, type CustomerType } from "@potluck/core";
import type { MarketAi } from "../market-run";
import type { SourceContext } from "../types";
import { readCompany } from "./company-site";
import { fillFrom, loadNetworks, matchOwn } from "./networks";
import { findNews, placeOf } from "./news";
import { loadSellers } from "./sellers";

export type HuntId = "web" | "news" | "networks" | "sellers";
export interface HuntStep { id: HuntId; label: string; state: "wait" | "ok" | "busy" | "off"; count: number; note?: string }
export const HUNT_LABELS: Record<HuntId, string> = { web: "Web search", news: "News", networks: "Networks", sellers: "Resellers" };

export interface HuntInput {
  seller: Seller; types: CustomerType[]; where: string;
  /** Which places to search this time. Left out: a new handful each run. */
  spots?: string[];
  /** Null without a connected AI. `search` is missing when it can't search the web. */
  ai: MarketAi | null;
  open: SourceContext;
  /** Reads company websites, through the server or the helper. Null when neither is there. */
  sites: SourceContext | null;
  use: HuntId[];
  /** True for companies you already have, customers and excluded ones: they aren't worth a check. */
  known: (a: Account) => boolean;
}
export interface HuntOut { web: Account[]; networks: Account[]; sellers: Account[]; steps: HuntStep[]; types: CustomerType[]; dropped: number }

/** Searching state by state finds the firms a nationwide search buries. */
const SPOTS = ["Texas", "California", "Florida", "New York", "Illinois", "Ohio", "Georgia", "North Carolina", "Pennsylvania", "Michigan", "New Jersey", "Virginia", "Washington state", "Arizona", "Massachusetts", "Tennessee", "Indiana", "Missouri", "Maryland", "Wisconsin", "Colorado", "Minnesota", "Alabama", "Utah", "Oregon", "Kentucky", "Nevada", "Kansas"];
export function spotsFor(where: string, n = 5, from = Math.floor(Math.random() * SPOTS.length)): string[] {
  const p = placeOf(where);
  if (p.state || !p.us) return [`in ${p.name}`, `${p.name} list of top`, `${p.name} award winning`];
  return Array.from({ length: n }, (_, i) => SPOTS[(from + i * 5) % SPOTS.length]!);
}

const say = (e: unknown) => { const m = (e as Error)?.message ?? ""; return m && m.length < 90 ? m : "No answer"; };

/** Reads each company's website: the wrong ones go, the rest get facts and, with an AI, a contact. One AI call covers ten companies. `real`: from actual search results, so a site that gives no page is turning robots away, not made up. */
export async function checkCompanies(found: Account[], o: Pick<HuntInput, "seller" | "sites" | "ai">, real = false): Promise<{ kept: Account[]; dropped: number }> {
  if (!o.sites || !found.length) return { kept: found.map(proof), dropped: 0 };
  const sites = o.sites, read: { account: Account; site: CompanySite & { place: string } }[] = [], unread: Account[] = [], queue = [...found];
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let a = queue.shift(); a; a = queue.shift()) {
      if (sites.signal?.aborted) return;
      const s = await readCompany(a.domain!, sites);
      // No page: made up, gone, or closed to automated readers. Kept only when a real headline or search result named it.
      if (s === "silent" || s === "closed") { if (real || a.fields.trigger || s === "closed") unread.push(a); }
      else if (!parked(s) && sameCompany(a.name, a.domain!, s)) read.push({ account: fromSite(a, s), site: s });
    }
  }));
  let kept = read.map((r) => r.account);
  if (o.ai && read.length) {
    const out: Account[] = [];
    for (let i = 0; i < read.length; i += 10) {
      const part = read.slice(i, i + 10);
      try {
        const t = await o.ai.quick(checkPrompt({ seller: o.seller, sites: part.map(({ account: a, site: s }) => ({ name: a.name, type: String(a.fields.segment ?? ""), about: `${s.title}. ${s.about ?? ""} ${s.text.slice(0, 500)}`, people: s.people, place: s.place })) }));
        out.push(...applyChecks(part, readJson(t.text)));
      } catch { if (sites.signal?.aborted) break; out.push(...part.map((r) => r.account)); }
    }
    kept = out;
  }
  const all = [...kept, ...unread].map(proof);
  return { kept: all, dropped: found.length - all.length };
}

/** Runs every source at once and reports as each one gets somewhere. One failing never stops the others. */
export async function hunt(o: HuntInput, onUpdate: (r: HuntOut) => void): Promise<HuntOut> {
  const out: HuntOut = { web: [], networks: [], sellers: [], steps: o.use.map((id) => ({ id, label: HUNT_LABELS[id], state: "wait", count: 0 })), types: o.types, dropped: 0 };
  const signal = o.open.signal, tell = () => { if (!signal?.aborted) onUpdate({ ...out, steps: out.steps.map((s) => ({ ...s })) }); };
  const set = (id: HuntId, p: Partial<HuntStep>) => { Object.assign(out.steps.find((s) => s.id === id)!, p); tell(); };
  const tried = new Set<string>();

  /** Checks new companies and adds what holds up. */
  const take = async (id: HuntId, l: Account[], real = false) => {
    const fresh = l.filter((a) => a.domain && !tried.has(a.domain) && !o.known(a));
    fresh.forEach((a) => tried.add(a.domain!));
    const r = await checkCompanies(fresh, o, real);
    if (signal?.aborted) return;
    out.web = [...out.web, ...r.kept]; out.dropped += r.dropped;
    set(id, { count: out.steps.find((s) => s.id === id)!.count + r.kept.length });
  };

  let cities: string[] = [];
  /** The words to search with, for kinds that came without any. One call for all of them, shared by web and news. */
  const plan = (async () => {
    const bare = out.types.filter((t) => !t.words.length);
    if (!o.ai || !bare.length) return;
    const p = placeOf(o.where), answer = await o.ai.quick(wordsPrompt(bare.map((t) => t.label), o.seller, p.us && !p.state ? "" : p.name)).then((r) => readJson(r.text), () => null);
    const got = readWords(answer, bare.length), said = (answer as { cities?: unknown } | null)?.cities;
    if (Array.isArray(said) && !(p.us && !p.state)) cities = said.filter((x): x is string => typeof x === "string" && /^[\p{L} .'-]{2,40}$/u.test(x)).slice(0, 3).map((x) => `${x.trim()} ${p.name}`);
    out.types = out.types.map((t) => (t.words.length ? t : { ...t, words: got[bare.indexOf(t)] ?? [] }));
    tell();
  })();
  const wordsOf = (t: CustomerType) => (t.words.length ? t.words : [t.label.replace(/\s*\/\s*/g, " ")]);

  /** No search results to read from this AI. It names companies, and only those whose own website answers and matches stay. */
  const ask = async (ai: MarketAi) => {
    if (!o.sites) { set("web", { state: "off", note: "can't check websites" }); return; }
    const p = placeOf(o.where), where = p.us && !p.state ? `the United States, mostly ${(o.spots ?? spotsFor(o.where)).join(", ")}` : p.name;
    let failed: unknown, got = 0;
    if (!ai.find && !ai.search) set("web", { label: "AI" });
    const add = async (how: string, t: CustomerType, answer: Promise<{ text: string }>) => {
      try {
        const l = readFound(readJson((await answer).text), [t.label]);
        got += l.length;
        l.forEach((a) => { a.fields.found_in = how; });
        await take("web", l);
      } catch (e) { if (signal?.aborted) throw e; failed = e; }
    };
    for (const t of out.types) {
      const had = out.web.length, known = () => add("AI", t, ai.quick(knowPrompt({ seller: o.seller, type: t.label, where, each: 12 })));
      // What it knows comes in seconds, its search in up to a minute, so both run at once.
      await Promise.all([known(), ...(ai.find ? [add("Web search", t, ai.find(findPrompt({ seller: o.seller, types: [t.label], where, each: 12 })))] : [])]);
      // Some answers hold nothing that checks out. One more go, for others.
      if (out.web.length === had && !signal?.aborted) await known();
    }
    if (!got && failed) throw failed;
  };

  const jobs: Record<HuntId, () => Promise<void>> = {
    web: async () => {
      if (!o.ai) { set("web", { state: "off", note: "needs an AI" }); return; }
      if (!o.ai.search) return ask(o.ai);
      await plan;
      const had = out.web.length;
      try { for (const t of out.types) {
        const results = readResults((await o.ai.search(searchPrompt({ words: wordsOf(t).slice(0, 2), spots: o.spots ?? [...spotsFor(o.where).slice(0, cities.length ? 2 : 5), ...cities] }))).pages ?? "").slice(0, 60);
        if (!results.length) continue;
        const pick = async () => pickResults(readJson((await o.ai!.quick(resultsPrompt({ type: t.label, where: placeOf(o.where).name, results }))).text), results, t.label);
        let l = await pick();
        if (!l.length && results.length > 9) l = await pick(); // now and then a model answers with an empty list
        await take("web", l, true);
      } } catch (e) {
        // The free searches ran out or failed. What the AI knows still helps, when websites can be checked.
        if (signal?.aborted || !o.sites) throw e;
        await ask(o.ai).catch(() => { throw e; });
      }
      if (out.web.length === had && o.sites && !signal?.aborted) await ask(o.ai);
    },
    news: async () => {
      if (!o.ai) { set("news", { state: "off", note: "needs an AI" }); return; }
      await plan;
      for (const t of out.types) {
        const stories = (await findNews(o.open, wordsOf(t), o.where)).slice(0, 60);
        if (stories.length) await take("news", readStories(readJson((await o.ai.quick(storiesPrompt({ type: t.label, titles: stories.map((s) => s.title) }))).text), stories, t.label));
      }
    },
    networks: async () => { out.networks = await loadNetworks(o.open); set("networks", { count: out.networks.length }); },
    sellers: async () => { out.sellers = await loadSellers(o.open); set("sellers", { count: out.sellers.length }); },
  };
  const us = placeOf(o.where).us;
  await Promise.all(o.use.map(async (id) => {
    if (!us && (id === "networks" || id === "sellers")) { set(id, { state: "off", note: "US only" }); return; }
    try { await jobs[id](); if (out.steps.find((s) => s.id === id)!.state === "wait") set(id, { state: "ok" }); }
    catch (e) { set(id, { state: "busy", note: say(e) }); }
  }));
  if (signal?.aborted) throw new DOMException("Stopped", "AbortError");
  return out;
}

/** One row per company: what the registers know is added to a company found on the web, and the rest follow. */
export function mergeFound(web: Account[], ...registers: Account[][]): Account[] {
  let out = [...web];
  for (const list of registers) {
    const own = matchOwn(list, out), by = new Map<string, Account>(), rest: Account[] = [];
    for (const a of list) { const id = own.get(a.id); if (id) { if (!by.has(id)) by.set(id, a); } else rest.push(a); }
    out = [...out.map((a) => { const n = by.get(a.id); return n ? fillFrom(a, n) : a; }), ...rest];
  }
  return out;
}
