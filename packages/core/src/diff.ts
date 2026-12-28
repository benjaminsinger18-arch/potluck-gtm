import type { Account } from "./types";

export interface SignalEvent {
  at: string;
  accountId: string;
  accountName: string;
  kind: "new_account" | "removed" | "increased" | "decreased" | "changed" | "list_added" | "list_removed";
  field?: string;
  detail: string;
}

/** The user's local calendar date (YYYY-MM-DD), not the UTC one. */
export function localDate(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** A real number: a number, or a string written the way that number prints ("250", "-3.5"), so "05" stays text. */
function asNumber(v: unknown): number | undefined {
  if (typeof v === "number") return Number.isFinite(v) ? v : undefined;
  if (typeof v !== "string") return undefined;
  const s = v.trim(), t = /^-?[1-9]\d{0,2}(,\d{3})+(\.\d+)?$/.test(s) ? s.replace(/,/g, "") : s; // "1,000" is 1000
  if (!/^-?\d+(\.\d+)?$/.test(t)) return undefined;
  const n = Number(t);
  return String(n) === t ? n : undefined;
}

const tidy = (t: string) => t.replace(/\s+/g, " ").trim().toLowerCase();

/** These move a little every day, for no reason. Only a move of a quarter or more says something. */
const DRIFTS = new Set(["web_rank", "wiki_views", "npm_weekly", "app_ratings", "github_stars", "traffic"]);
/** Here a lower number is the better one: the busiest website is number 1. */
const LOW_IS_GOOD = new Set(["web_rank"]);
/** Dates and years of the facts themselves, not news about the company. */
const STAMPS = new Set(["bank_facts_date", "filing_year", "sales_year"]);
const drifted = (f: string, x: number, y: number) => DRIFTS.has(f) && Math.abs(y - x) < Math.max(Math.abs(x), Math.abs(y)) * 0.25;

/** Compare two snapshots and emit dated events. Ported from the snapshot diff engine. */
export function diffSnapshots(prev: Account[], next: Account[], at = localDate(), watch?: string[]): SignalEvent[] {
  const before = new Map(prev.map((a) => [a.id, a]));
  const after = new Map(next.map((a) => [a.id, a]));
  const out: SignalEvent[] = [];
  const keep = (f: string) => !watch || watch.includes(f);
  for (const a of next) {
    const p = before.get(a.id);
    if (!p) { out.push({ at, accountId: a.id, accountName: a.name, kind: "new_account", detail: "New account appeared" }); continue; }
    for (const f of new Set([...Object.keys(p.fields), ...Object.keys(a.fields)])) {
      if (!keep(f) || STAMPS.has(f)) continue;
      const x = p.fields[f], y = a.fields[f];
      if (x === y || ((x == null || x === "") && (y == null || y === ""))) continue;
      const nx = asNumber(x), ny = asNumber(y);
      if (nx !== undefined && ny !== undefined) {
        if (nx === ny || drifted(f, nx, ny)) continue;
        out.push({ at, accountId: a.id, accountName: a.name, kind: ny > nx !== LOW_IS_GOOD.has(f) ? "increased" : "decreased", field: f, detail: `${f}: ${nx} → ${ny}` });
      } else if (typeof x === "string" && typeof y === "string" && tidy(x) === tidy(y)) continue; // only the capitals or spaces moved
      else out.push({ at, accountId: a.id, accountName: a.name, kind: "changed", field: f, detail: `${f}: ${x === "" ? "—" : x ?? "—"} → ${y === "" ? "—" : y ?? "—"}` });
    }
    for (const f of new Set([...Object.keys(p.lists ?? {}), ...Object.keys(a.lists ?? {})])) {
      if (!keep(f)) continue;
      const xs = new Set(p.lists?.[f] ?? []), ys = new Set(a.lists?.[f] ?? []);
      const added = [...ys].filter((v) => !xs.has(v)).sort();
      const removed = [...xs].filter((v) => !ys.has(v)).sort();
      if (added.length) out.push({ at, accountId: a.id, accountName: a.name, kind: "list_added", field: f, detail: `New ${f.replace(/^new_/, "")}: ${added.slice(0, 5).join(", ")}${added.length > 5 ? ` +${added.length - 5}` : ""}` });
      if (removed.length) out.push({ at, accountId: a.id, accountName: a.name, kind: "list_removed", field: f, detail: `Gone ${f}: ${removed.slice(0, 5).join(", ")}` });
    }
  }
  // The number of open jobs says nothing the list of new jobs doesn't.
  const listed = new Set(out.filter((e) => e.field === "jobs").map((e) => e.accountId));
  for (let i = out.length - 1; i >= 0; i--) if (out[i]!.field === "open_roles" && listed.has(out[i]!.accountId)) out.splice(i, 1);
  for (const p of prev) if (!after.has(p.id)) out.push({ at, accountId: p.id, accountName: p.name, kind: "removed", detail: "Removed" });
  return out.sort((a, b) => a.accountName.localeCompare(b.accountName) || a.kind.localeCompare(b.kind) || (a.field ?? "").localeCompare(b.field ?? ""));
}

/** A change as an opening line, when it can be said plainly. "" for the rest: a wrong or clumsy opener is worse than none. */
export function openerFor(e: SignalEvent, name = e.accountName): string {
  const [from = "", to = ""] = e.detail.slice(e.detail.indexOf(": ") + 2).split(" → "), n = (v: string) => Number(v).toLocaleString("en-US");
  if (e.kind === "increased" && /^(employees|people|headcount)$/i.test(e.field ?? "") && Number(from) > 0) return `Saw ${name} grew from ${n(from)} to ${n(to)} people.`;
  if (e.kind === "increased" && /^(offices|branches|locations)$/i.test(e.field ?? "") && Number(from) > 0) return `Saw ${name} went from ${n(from)} to ${n(to)} ${/^locations$/i.test(e.field!) ? "locations" : "branches"}.`;
  if (e.kind === "list_added" && e.field === "jobs") { const job = e.detail.replace(/^New jobs: /, "").split(", ")[0]!.replace(/ \+\d+$/, ""); return job ? `Saw ${name} has a new opening: ${job}.` : ""; }
  if (e.kind === "changed" && e.field === "acquired" && to && to !== "—") return `Saw ${name} merged with ${to}.`;
  return "";
}
