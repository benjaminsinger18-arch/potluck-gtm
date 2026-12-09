import { parseArgs } from "node:util";
import { readFile, writeFile, mkdir, access } from "node:fs/promises";
import { spawn } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  PACKS, getPack, accountsFromCsv, accountsFromDomains, scoreAll, dedupe, toCsv, draftFor, sequenceFor, nextBatch, toEml,
  diffSnapshots, computeLift, applyLookalike, type Account, type ScoringConfig, type SenderProfile, type MatchEntry,
} from "@potluck/core";
import { serve } from "./serve";

declare const __VERSION__: string;
const VERSION = typeof __VERSION__ === "string" ? __VERSION__ : "dev";
const here = dirname(fileURLToPath(import.meta.url));

const HELP = `potluck ${VERSION}: free, local-first go-to-market from your terminal

Usage
  potluck serve [--port 4777] [--allow host]... [--origin url]... [--no-open]
      Run the web app on this computer, plus a local bridge for data sources a
      browser can't reach. Only listens on 127.0.0.1; every bridge call needs a
      random per-session token.

  potluck packs
      List the playbook packs.

  potluck score <accounts.csv|domains.txt> [--pack id] [--config scoring.json]
                [--customers won.csv] [--excludes skip.csv] [-o scored.csv]
      Score and tier every account. Writes CSV (stdout if no -o).

  potluck draft <accounts.csv> [--pack id] [--profile profile.json] [--cap 25]
                [--sequence] [--eml dir] [-o drafts.csv]
      Draft the next batch (tier A, then B). Nothing is ever sent.

  potluck signals <before.csv> <after.csv> [-o events.csv]
      Compare two snapshots and list what changed.

  potluck lookalike <accounts.csv> --customers won.csv [--pack id] [-o out.csv]
      Learn which traits your customers share and blend that into the score.

Everything runs offline except "serve" bridge requests, which you trigger from the app.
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

export async function main(argv = process.argv.slice(2)) {
  const { values: v, positionals: [cmd, ...files] } = parseArgs({
    args: argv, allowPositionals: true, strict: true,
    options: {
      help: { type: "boolean", short: "h" }, version: { type: "boolean", short: "v" },
      pack: { type: "string" }, config: { type: "string" }, customers: { type: "string" }, excludes: { type: "string" },
      profile: { type: "string" }, cap: { type: "string" }, sequence: { type: "boolean" }, eml: { type: "string" },
      out: { type: "string", short: "o" }, port: { type: "string" }, allow: { type: "string", multiple: true },
      origin: { type: "string", multiple: true }, "no-open": { type: "boolean" }, ua: { type: "string" },
    },
  });

  if (v.version) return void process.stdout.write(`${VERSION}\n`);
  if (v.help || !cmd) return void process.stdout.write(HELP);

  switch (cmd) {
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
      const profile: SenderProfile = { company: "", product: "", valueProp: "", senderName: "", postalAddress: "", optOutLine: "", euWarning: false,
        ...(v.profile ? JSON.parse(await readFile(v.profile, "utf8")) : {}) };
      const scored = scoreAll(await readAccounts(files[0]), await config(v.pack, v.config), { customers: await readEntries(v.customers), excludes: await readEntries(v.excludes) });
      const batch = nextBatch(scored, new Set(), Number(v.cap ?? 25));
      const drafts = batch.flatMap((s) => (v.sequence ? sequenceFor(s, pack.sequence, profile) : [draftFor(s, pack.templates, profile)]));
      if (v.eml) {
        await mkdir(v.eml, { recursive: true });
        for (const d of drafts) await writeFile(join(v.eml, `${d.accountId}-step${d.step}.eml`), toEml(d));
        process.stderr.write(`Wrote ${drafts.length} unsent .eml files to ${v.eml}\n`);
      }
      const checks = drafts.reduce((n, d) => n + (`${d.subject}\n${d.body}`.match(/\[(verify|hypothesis)[^\]]*\]/g)?.length ?? 0), 0);
      process.stderr.write(`Drafted ${drafts.length} for ${batch.length} accounts. ${checks} spots to check before sending. Nothing was sent.\n`);
      return out(toCsv([["account", "domain", "step", "template", "subject", "body", "flags"], ...drafts.map((d) => [d.accountName, batch.find((s) => s.account.id === d.accountId)?.account.domain ?? "", d.step, d.templateId, d.subject, d.body, d.flags.join(" ")])]), v.out);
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
