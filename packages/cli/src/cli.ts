import { parseArgs } from "node:util";
import { readFile, writeFile, mkdir, access, readdir, copyFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { dirname, join, extname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  PACKS, getPack, accountsFromCsv, accountsFromDomains, scoreAll, dedupe, toCsv, draftFor, sequenceFor, nextBatch, toEml,
  diffSnapshots, localDate, computeLift, applyLookalike, type Account, type ScoringConfig, type SenderProfile, type MatchEntry,
  type Draft, type ScoredAccount, type SignalEvent,
} from "@potluck/core";
import { matchCategory, roundCount, sizeMarket, totalUnit, unitOf } from "@potluck/core";
import { DEFAULT_FIT, DISCOVERERS, answerMarket, discover, findPlaces, findersFor, fitOf, independents, type MarketAi, type SourceContext } from "@potluck/sources";
import { serve } from "./serve";
import { osStore, findKey, readSecret, checkKey, checkProvider, envName, type KeyStore } from "./keys";
import { AI_KINDS, providerFor, rewriteDrafts } from "./ai";

declare const __VERSION__: string;
const VERSION = typeof __VERSION__ === "string" ? __VERSION__ : "dev";
const here = dirname(fileURLToPath(import.meta.url));

const HELP = `potluck ${VERSION}

  serve                  run the app here, with the helper for more sources
  find <type>            find local businesses     --near town [--miles 25] [-o out.csv]
  market <who, where>    market size and channels   [--ai groq]
  packs                  list packs
  score <file>           rank companies             [--pack id] [-o out.csv]
  draft <file>           draft emails, never sent   [--ai provider] [--eml dir]
  weekly <file>          rank, compare, draft, summarize
  signals <old> <new>    what changed
  lookalike <file>       like your customers        --customers won.csv
  key <cmd> <provider>   AI keys in OS keychain      set | list | test | remove

Guide: https://github.com/benjaminsinger18-arch/potluck-gtm/blob/main/docs/guide.md#command-line
`;

async function readAccounts(file: string): Promise<Account[]> {
  const text = await readFile(file, "utf8");
  const looksCsv = /\.(csv|tsv)$/i.test(file) || /[,;\t]/.test(text.split("\n")[0] ?? "");
  return dedupe(looksCsv ? accountsFromCsv(text).accounts : accountsFromDomains(text));
}

async function readEntries(file?: string): Promise<MatchEntry[]> {
  if (!file) return [];
  return (await readAccounts(file)).map((a) => ({ name: a.name, domain: a.domain }));
}

async function out(text: string, file?: string) {
  if (file) { await writeFile(file, text); process.stderr.write(`Wrote ${file}\n`); }
  else process.stdout.write(text);
}

async function config(packId?: string, file?: string): Promise<ScoringConfig> {
  if (file) return JSON.parse(await readFile(file, "utf8")) as ScoringConfig;
  if (packId && !PACKS.some((p) => p.id === packId)) throw new Error(`Unknown pack "${packId}". Run: potluck packs`);
  return getPack(packId ?? "generic-b2b").scoring;
}

const scoredRows = (list: ReturnType<typeof scoreAll>) => [
  ["name", "domain", "tier", "score", "lookalike_pct", "why"],
  ...list.map((s) => [s.account.name, s.account.domain ?? "", s.tier, s.blend ?? s.score, s.lookalikePct ?? "", s.why.join("; ")]),
];

function openBrowser(url: string) {
  const cmd = process.platform === "darwin" ? "open" : process.platform === "win32" ? "cmd" : "xdg-open";
  const args = process.platform === "win32" ? ["/c", "start", "", url] : [url];
  spawn(cmd, args, { stdio: "ignore", detached: true }).on("error", () => {}).unref();
}

async function webDir() {
  for (const d of [join(here, "..", "web"), join(here, "..", "..", "..", "apps", "web", "dist")]) {
    try { await access(join(d, "index.html")); return d; } catch { /* next */ }
  }
  throw new Error("Web build not found. Run: npm run build");
}

export interface Deps { fetch?: typeof fetch; store?: KeyStore; today?: string; log?: (l: string) => void }

function profileFrom(text?: string): SenderProfile {
  return { company: "", product: "", valueProp: "", senderName: "", postalAddress: "", optOutLine: "", euWarning: false, ...(text ? JSON.parse(text) : {}) };
}

const countChecks = (drafts: Draft[]) => drafts.reduce((n, d) => n + (`${d.subject}\n${d.body}`.match(/\[(verify|hypothesis)[^\]]*\]/g)?.length ?? 0), 0);

const draftRows = (drafts: Draft[], batch: ScoredAccount[]) => [["account", "domain", "step", "template", "subject", "body", "flags"],
  ...drafts.map((d) => [d.accountName, batch.find((s) => s.account.id === d.accountId)?.account.domain ?? "", d.step, d.templateId, d.subject, d.body, d.flags.join(" ")])];

async function writeEml(dir: string, drafts: Draft[]) {
  await mkdir(dir, { recursive: true });
  for (const d of drafts) await writeFile(join(dir, `${d.accountId}-step${d.step}.eml`), toEml(d));
}

/** Newest earlier snapshot in the weekly folder, if any. */
async function lastSnapshot(dir: string, today: string): Promise<string | undefined> {
  let days: string[];
  try { days = (await readdir(dir)).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d < today).sort(); } catch { return undefined; }
  for (const d of days.reverse()) {
    const f = (await readdir(join(dir, d))).find((x) => /^snapshot\.(csv|tsv|txt)$/.test(x));
    if (f) return join(dir, d, f);
  }
  return undefined;
}

export function weeklySummary(o: { today: string; last?: string; scored: ScoredAccount[]; events: SignalEvent[]; actNow: ScoredAccount[]; drafts: Draft[]; batch: ScoredAccount[]; checks: number; ai?: string; aiFailed: number }): string {
  const tiers = o.scored.reduce<Record<string, number>>((m, s) => ((m[s.tier] = (m[s.tier] ?? 0) + 1), m), {});
  const tierLine = Object.keys(tiers).sort().map((t) => `${t} ${tiers[t]}`).join(", ");
  const byId = new Map(o.events.map((e) => [e.accountId, [] as SignalEvent[]]));
  for (const e of o.events) byId.get(e.accountId)!.push(e);
  const lines = [
    `# Potluck weekly: ${o.today}`, "",
    `- Companies: ${o.scored.length} (${tierLine})`,
    o.last ? `- Changes since last snapshot: ${o.events.length} across ${byId.size} companies` : "- First run. Next week shows what changed.",
    `- Drafts: ${o.drafts.length} for ${o.batch.length} companies${o.ai ? `, rewritten by ${o.ai}${o.aiFailed ? ` (${o.aiFailed} kept as written)` : ""}` : ""}. ${o.checks} spots to check. Nothing was sent.`,
    "",
  ];
  if (o.actNow.length) {
    lines.push("## Act now", "Changed this week and in group A or B. Drafted first.", "");
    for (const s of o.actNow) lines.push(`- **${s.account.name}** (${s.tier}, ${s.blend ?? s.score}): ${(byId.get(s.account.id) ?? []).map((e) => e.detail).slice(0, 3).join("; ")}`);
    lines.push("");
  }
  lines.push("## Top 10", "");
  for (const s of o.scored.slice(0, 10)) lines.push(`- ${s.tier} ${s.blend ?? s.score}  ${s.account.name}${s.account.domain ? ` (${s.account.domain})` : ""}`);
  lines.push("", "## Files", "", "- `scored.csv`: every company, ranked", "- `changes.csv`: what changed", "- `drafts.csv` and `eml/`: unsent drafts", "- `snapshot` file: this week's list, compared next week", "");
  lines.push("Next: check every [verify] and [hypothesis] spot, then send from your own mail app.", "");
  return lines.join("\n");
}

export async function main(argv = process.argv.slice(2), deps: Deps = {}) {
  const { values: v, positionals: [cmd, ...files] } = parseArgs({
    args: argv, allowPositionals: true, strict: true,
    options: {
      help: { type: "boolean", short: "h" }, version: { type: "boolean", short: "v" },
      pack: { type: "string" }, config: { type: "string" }, customers: { type: "string" }, excludes: { type: "string" },
      profile: { type: "string" }, cap: { type: "string" }, sequence: { type: "boolean" }, eml: { type: "string" },
      out: { type: "string", short: "o" }, port: { type: "string" }, allow: { type: "string", multiple: true },
      origin: { type: "string", multiple: true }, "no-open": { type: "boolean" }, ua: { type: "string" },
      ai: { type: "string" }, model: { type: "string" }, "base-url": { type: "string" }, "no-shield": { type: "boolean" },
      dir: { type: "string" }, last: { type: "string" }, near: { type: "string" }, miles: { type: "string" },
    },
  });
  const store = deps.store ?? osStore();
  const log = deps.log ?? ((l: string) => void process.stderr.write(`${l}\n`));
  const aiOpts = () => ({ kind: v.ai!, model: v.model, baseUrl: v["base-url"], shield: !v["no-shield"], store });

  if (v.version) return void process.stdout.write(`${VERSION}\n`);
  if (v.help || !cmd) return void process.stdout.write(HELP);

  // Free public sources only. The name tells each service which app is asking.
  const web: SourceContext = { fetch: ((u: string, i?: RequestInit) => (deps.fetch ?? fetch)(u, { ...i, headers: { ...(i?.headers as Record<string, string>), "user-agent": v.ua ?? `potluck-gtm/${VERSION}` } })) as typeof fetch };

  switch (cmd) {
    case "find": {
      const what = files.join(" ");
      if (!what || !v.near) throw new Error('Usage: potluck find dentists --near "Dayton, OH"');
      const miles = Number(v.miles ?? 25);
      if (!(miles >= 1 && miles <= 50)) throw new Error("--miles must be 1 to 50");
      const m = matchCategory(what);
      if (!m.hit) throw new Error(m.close.length ? `Did you mean: ${m.close.map((c) => c.label).join(", ")}?` : `Unknown business type "${what}"`);
      const place = (await findPlaces(v.near, web))[0];
      if (!place) throw new Error(`Place not found: ${v.near}`);
      if (place.big) throw new Error("Add a town or ZIP");
      log(`${m.hit.label} within ${miles} miles of ${place.label}`);
      const r = await discover({ category: m.hit, place, miles }, findersFor(m.hit), () => web);
      log(r.status.map((s) => `${s.label}: ${s.state === "ok" ? s.count : "busy"}`).join(", "));
      if (r.status.every((s) => s.state !== "ok")) throw new Error("No source answered. Try again later");
      const indep = independents(r.targets);
      const rows = r.targets.map((t) => ({ t, fit: fitOf(t, DEFAULT_FIT, miles, indep.has(t.id)) })).sort((a, b) => b.fit.score - a.fit.score || a.t.name.localeCompare(b.t.name));
      return out(toCsv([["name", "domain", "phone", "address", "city", "state", "zip", "miles", "independent", "fit", "sources"],
        ...rows.map(({ t, fit }) => [t.name, t.website ?? "", t.phone ?? "", t.address ?? "", t.city ?? "", t.state ?? "", t.zip ?? "", t.miles ?? "", indep.has(t.id) ? "yes" : "no", fit.score, t.sources.map((id) => DISCOVERERS.find((d) => d.id === id)?.label ?? id).join("; ")])]), v.out);
    }
    case "market": {
      const text = files.join(" ");
      if (!text) throw new Error('Usage: potluck market "pet owners in New England"');
      let ai: MarketAi | null = null;
      if (v.ai) {
        const { provider } = await providerFor(aiOpts());
        process.stderr.write(`Asking ${provider.label}\n`);
        ai = {
          quick: async (p) => ({ text: provider.quick ? await provider.quick(p) : await provider.complete({ ...p, model: v.model }) }),
          ...(provider.search ? { search: (p, o) => provider.search!({ ...p, signal: o?.signal }) } : {}),
        };
      }
      const a = await answerMarket(text, ai, web, () => {}), { q, base, share, found } = a;
      const unit = unitOf(q), area = base.area ?? q.label, total = base.rows.reduce((n, r) => n + r.value, 0);
      const size = share && sizeMarket(base.rows, share), p = (n: number) => `${Number((n * 100).toPrecision(3))}%`;
      return out([
        size ? `${roundCount(size.low)}${roundCount(size.low) === roundCount(size.high) ? "" : ` to ${roundCount(size.high)}`} ${unit} in ${area}` : `${roundCount(total)} ${totalUnit(q)} in total in ${area}. ${a.issue ? a.issue.startsWith("Free AI") ? a.issue : `AI: ${a.issue}` : "Add --ai groq to size this group"}`,
        `  Base: ${total.toLocaleString("en-US")} (${base.source}${base.year ? `, ${base.year}` : ""})`,
        ...(share && (a.from !== "source" || q.segment?.share) ? [`  Share: ${p(share.low)}${share.low === share.high ? "" : ` to ${p(share.high)}`} (${a.from === "source" ? q.segment!.share!.sources.map((s) => `${s.label} ${s.year}`).join("; ") : found?.source ? `${found.source.label}: ${found.source.url}` : "AI guess"})`] : []),
        ...(found?.why ? [`  ${found.why}`] : []),
        ...(found?.broad ? ["  At most: the figure covers a wider group"] : []),
        ...(base.assumed ? ["  Estimate: filters were combined as if unrelated"] : []),
        ...(q.loose ? [`  Not counted: "${q.loose}"`] : []),
        ...base.ignored.filter((k) => k.includes(" ") || q[k as "age"]).map((k) => `  Not counted: ${k}`), "",
        ...(a.tips.length ? ["Reach them", ...a.tips.map((c, i) => `  ${i + 1}. ${c.name}: ${c.first}${c.url ? `\n     ${c.url}` : ""}`), ""] : []),
      ].join("\n"), v.out);
    }
    case "packs": {
      for (const g of ["you", "sell"] as const) {
        process.stdout.write(g === "you" ? "Who you are\n" : "\nIndustry you sell to\n");
        for (const p of PACKS.filter((x) => (x.group ?? "you") === g)) process.stdout.write(`  ${p.id.padEnd(24)} ${p.emoji} ${p.name}\n`);
      }
      return;
    }
    case "score": {
      if (!files[0]) throw new Error("Give an accounts file: potluck score accounts.csv");
      const cfg = await config(v.pack, v.config);
      const scored = scoreAll(await readAccounts(files[0]), cfg, { customers: await readEntries(v.customers), excludes: await readEntries(v.excludes) });
      const counts = scored.reduce<Record<string, number>>((m, s) => ((m[s.tier] = (m[s.tier] ?? 0) + 1), m), {});
      process.stderr.write(`Scored ${scored.length}: ${Object.entries(counts).map(([t, n]) => `${t} ${n}`).join(", ")}\n`);
      return out(toCsv(scoredRows(scored)), v.out);
    }
    case "draft": {
      if (!files[0]) throw new Error("Give an accounts file: potluck draft accounts.csv");
      const pack = getPack(v.pack ?? "generic-b2b");
      const profile = profileFrom(v.profile ? await readFile(v.profile, "utf8") : undefined);
      const scored = scoreAll(await readAccounts(files[0]), await config(v.pack, v.config), { customers: await readEntries(v.customers), excludes: await readEntries(v.excludes) });
      const batch = nextBatch(scored, new Set(), Number(v.cap ?? 25));
      let drafts = batch.flatMap((s) => (v.sequence ? sequenceFor(s, pack.sequence, profile) : [draftFor(s, pack.templates, profile)]));
      if (v.ai) {
        drafts = (await rewriteDrafts(drafts, scored, profile, aiOpts(), log)).drafts;
      }
      if (v.eml) { await writeEml(v.eml, drafts); log(`Wrote ${drafts.length} unsent .eml files to ${v.eml}`); }
      log(`Drafted ${drafts.length} for ${batch.length} accounts. ${countChecks(drafts)} spots to check before sending. Nothing was sent.`);
      return out(toCsv(draftRows(drafts, batch)), v.out);
    }
    case "weekly": {
      if (!files[0]) throw new Error("Give this week's accounts file: potluck weekly accounts.csv");
      const today = deps.today ?? localDate();
      const root = v.dir ?? "weekly";
      const day = join(root, today);
      const last = v.last ?? await lastSnapshot(root, today);
      const pack = getPack(v.pack ?? "generic-b2b");
      const profile = profileFrom(v.profile ? await readFile(v.profile, "utf8") : undefined);
      const accounts = await readAccounts(files[0]);
      const scored = scoreAll(accounts, await config(v.pack, v.config), { customers: await readEntries(v.customers), excludes: await readEntries(v.excludes) });
      const events = last ? diffSnapshots(await readAccounts(last), accounts, today) : [];
      const changed = new Set(events.map((e) => e.accountId));
      const cap = Number(v.cap ?? 25);
      const actNow = scored.filter((s) => changed.has(s.account.id) && (s.tier === "A" || s.tier === "B"));
      const batch = [...actNow, ...nextBatch(scored, new Set(actNow.map((s) => s.account.id)), cap)].slice(0, cap);
      let drafts = batch.flatMap((s) => (v.sequence ? sequenceFor(s, pack.sequence, profile) : [draftFor(s, pack.templates, profile)]));
      let aiFailed = 0;
      if (v.ai) {
        const r = await rewriteDrafts(drafts, scored, profile, aiOpts(), log);
        drafts = r.drafts; aiFailed = r.failed;
      }
      await mkdir(day, { recursive: true });
      await copyFile(files[0], join(day, `snapshot${extname(files[0]).toLowerCase() || ".csv"}`));
      await writeFile(join(day, "scored.csv"), toCsv(scoredRows(scored)));
      await writeFile(join(day, "changes.csv"), toCsv([["date", "account", "kind", "field", "detail"], ...events.map((e) => [e.at, e.accountName, e.kind, e.field ?? "", e.detail])]));
      await writeFile(join(day, "drafts.csv"), toCsv(draftRows(drafts, batch)));
      await writeEml(join(day, "eml"), drafts);
      const checks = countChecks(drafts);
      const summary = weeklySummary({ today, last, scored, events, actNow, drafts, batch, checks, ai: v.ai, aiFailed });
      await writeFile(join(day, "summary.md"), summary);
      log(`${last ? `Compared with ${last}: ${events.length} changes, ${actNow.length} to act on now.` : "First run: saved a snapshot for next week."}`);
      log(`Drafted ${drafts.length} for ${batch.length} companies (${checks} spots to check). Nothing was sent.`);
      log(`Wrote ${day}/ (summary.md, scored.csv, changes.csv, drafts.csv, eml/, snapshot)`);
      return;
    }
    case "key": {
      const [sub, prov] = files;
      if (sub === "list") {
        for (const k of AI_KINDS.filter((x) => x !== "mock" && x !== "ollama" && x !== "lmstudio")) {
          const f = await findKey(k, store);
          process.stdout.write(`  ${k.padEnd(12)} ${f ? `saved (${f.from})` : "-"}\n`);
        }
        return;
      }
      if (!prov || !["set", "remove", "test"].includes(sub ?? "")) throw new Error("Usage: potluck key set|remove|test <provider>, or potluck key list");
      checkProvider(prov);
      if (!(AI_KINDS as readonly string[]).includes(prov)) throw new Error(`Unknown provider "${prov}". Use one of: ${AI_KINDS.join(", ")}`);
      if (sub === "remove") { log((await store.remove(prov)) ? `Removed the ${prov} key from ${store.name}.` : `No ${prov} key in ${store.name}.`); return; }
      if (sub === "set") {
        const key = checkKey(await readSecret(`Paste your ${prov} key (hidden): `));
        await store.set(prov, key);
        if ((await store.get(prov)) !== key) throw new Error(`Saved, but reading it back from ${store.name} failed`);
        log(`Saved to ${store.name}. Test it with: potluck key test ${prov}`);
        if (process.env[envName(prov)]) log(`Note: ${envName(prov)} is set and wins over the keychain.`);
        return;
      }
      const { provider } = await providerFor({ kind: prov, model: v.model, baseUrl: v["base-url"], shield: true, store });
      const models = await provider.models();
      log(`${prov} key works. ${models.length} models available.`);
      return;
    }
    case "signals": {
      if (files.length < 2) throw new Error("Give two snapshots: potluck signals before.csv after.csv");
      const events = diffSnapshots(await readAccounts(files[0]!), await readAccounts(files[1]!));
      process.stderr.write(`${events.length} changes\n`);
      return out(toCsv([["date", "account", "kind", "field", "detail"], ...events.map((e) => [e.at, e.accountName, e.kind, e.field ?? "", e.detail])]), v.out);
    }
    case "lookalike": {
      if (!files[0] || !v.customers) throw new Error("Usage: potluck lookalike accounts.csv --customers won.csv");
      const pack = getPack(v.pack ?? "generic-b2b");
      const accounts = await readAccounts(files[0]);
      const won = await readAccounts(v.customers);
      const lifts = computeLift(won, accounts, pack.lookalike);
      process.stderr.write(lifts.length ? `Top traits:\n${lifts.slice(0, 8).map((l) => `  ${l.lift >= 0 ? "+" : ""}${l.lift.toFixed(2)}  ${l.feature} (${l.customers} customers)`).join("\n")}\n` : "Not enough customers yet (need 3+ sharing a trait).\n");
      const scored = applyLookalike(scoreAll(accounts, await config(v.pack, v.config)), lifts, pack.lookalike);
      return out(toCsv(scoredRows(scored)), v.out);
    }
    case "serve": {
      const port = Number(v.port ?? 4777);
      const s = await serve({ port, webDir: await webDir(), allow: v.allow ?? [], origins: v.origin ?? [], userAgent: v.ua ?? `potluck-gtm/${VERSION} (local bridge)`, log: (l) => process.stderr.write(`  ${l}\n`) });
      process.stderr.write(`\n  Potluck is running at ${s.url}\n  Bridge: 127.0.0.1:${port} only. Token changes every run. Ctrl+C to stop.\n\n`);
      if (!v["no-open"]) openBrowser(s.url);
      process.on("SIGINT", () => { s.close(); process.exit(0); });
      return;
    }
    default:
      throw new Error(`Unknown command "${cmd}". Run: potluck --help`);
  }
}
