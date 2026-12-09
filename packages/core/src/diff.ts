import type { Account } from "./types";

export interface SignalEvent {
  at: string;
  accountId: string;
  accountName: string;
  kind: "new_account" | "removed" | "increased" | "decreased" | "changed" | "list_added" | "list_removed";
  field?: string;
  detail: string;
}

/** Compare two snapshots and emit dated events. Ported from the snapshot diff engine. */
export function diffSnapshots(prev: Account[], next: Account[], at = new Date().toISOString().slice(0, 10), watch?: string[]): SignalEvent[] {
  const before = new Map(prev.map((a) => [a.id, a]));
  const after = new Map(next.map((a) => [a.id, a]));
  const out: SignalEvent[] = [];
  const keep = (f: string) => !watch || watch.includes(f);
  for (const a of next) {
    const p = before.get(a.id);
    if (!p) { out.push({ at, accountId: a.id, accountName: a.name, kind: "new_account", detail: "New account appeared" }); continue; }
    for (const f of new Set([...Object.keys(p.fields), ...Object.keys(a.fields)])) {
      if (!keep(f)) continue;
      const x = p.fields[f], y = a.fields[f];
      if (x === y || (x == null && y == null)) continue;
      const nx = Number(x), ny = Number(y);
      if (x !== "" && y !== "" && x != null && y != null && Number.isFinite(nx) && Number.isFinite(ny)) {
        if (nx === ny) continue;
        out.push({ at, accountId: a.id, accountName: a.name, kind: ny > nx ? "increased" : "decreased", field: f, detail: `${f}: ${nx} → ${ny}` });
      } else out.push({ at, accountId: a.id, accountName: a.name, kind: "changed", field: f, detail: `${f}: ${x ?? "—"} → ${y ?? "—"}` });
    }
    for (const f of new Set([...Object.keys(p.lists ?? {}), ...Object.keys(a.lists ?? {})])) {
      if (!keep(f)) continue;
      const xs = new Set(p.lists?.[f] ?? []), ys = new Set(a.lists?.[f] ?? []);
      const added = [...ys].filter((v) => !xs.has(v)).sort();
      const removed = [...xs].filter((v) => !ys.has(v)).sort();
      if (added.length) out.push({ at, accountId: a.id, accountName: a.name, kind: "list_added", field: f, detail: `New ${f}: ${added.slice(0, 5).join(", ")}${added.length > 5 ? ` +${added.length - 5}` : ""}` });
      if (removed.length) out.push({ at, accountId: a.id, accountName: a.name, kind: "list_removed", field: f, detail: `Gone ${f}: ${removed.slice(0, 5).join(", ")}` });
    }
  }
  for (const p of prev) if (!after.has(p.id)) out.push({ at, accountId: p.id, accountName: p.name, kind: "removed", detail: "Account disappeared (acquired? renamed?)" });
  return out.sort((a, b) => a.accountName.localeCompare(b.accountName) || a.kind.localeCompare(b.kind) || (a.field ?? "").localeCompare(b.field ?? ""));
}
