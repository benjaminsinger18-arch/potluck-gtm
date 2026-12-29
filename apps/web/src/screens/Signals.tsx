import { motion } from "motion/react";
import { useState } from "react";
import { Camera, GitCompare, Radar, PenLine, TrendingUp, TrendingDown, Plus, Minus, Sparkles, Trash2 } from "lucide-react";
import { diffSnapshots, isProspect, openerFor, sayName, type SignalEvent } from "@potluck/core";
import { useWs } from "@/lib/store";
import { go } from "@/lib/router";
import { openAccounts } from "@/lib/openOn";
import { startDraft } from "@/lib/draft";
import { sayChange } from "@/components/Fields";
import { cn, localDay, sayDay, today } from "@/lib/utils";
import { Chip, Empty, SectionTitle, TierBadge } from "@/components/ui";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";
import { FluidTabs } from "@/components/watermelon/fluid-tabs";
import { toast } from "@/components/watermelon/toast";

const ICON: Record<SignalEvent["kind"], typeof Radar> = { new_account: Sparkles, removed: Trash2, increased: TrendingUp, decreased: TrendingDown, changed: GitCompare, list_added: Plus, list_removed: Minus };
const COLOR: Record<SignalEvent["kind"], string> = { new_account: "text-grape", removed: "text-zinc-500", increased: "text-rind", decreased: "text-flesh", changed: "text-sky", list_added: "text-peach", list_removed: "text-mute" };
const keyOf = (e: SignalEvent) => `${e.accountId}|${e.kind}|${e.field ?? ""}|${e.detail}`;

export function Signals() {
  const { ws, scored, update, note } = useWs();
  const [tab, setTab] = useState("hot");
  const last = ws.snapshots[ws.snapshots.length - 1];

  const snapshot = () => {
    update((w) => ({ ...w, snapshots: [...w.snapshots.slice(-2), { at: new Date().toISOString(), accounts: structuredClone(w.accounts) }] }));
    note(`Snapshot taken of ${ws.accounts.length} accounts`);
    toast(`Saved ${ws.accounts.length} companies`);
  };
  const compare = () => {
    if (!last) return;
    const ev = diffSnapshots(last.accounts, ws.accounts, today()).filter((e) => !e.field?.startsWith("_src_"));
    // Comparing twice against the same save used to list every change twice.
    const seen = new Set([...ws.events.map(keyOf), ...(last.cleared ?? [])]);
    const fresh = ev.filter((e) => !seen.has(keyOf(e)));
    update((w) => ({ ...w, events: [...fresh, ...w.events].slice(0, 1000) }));
    note(`Compared with snapshot from ${localDay(last.at)}: ${fresh.length} changes`);
    toast(fresh.length ? `${fresh.length} new changes` : "No new changes", fresh.length ? "ok" : "info");
  };
  const clear = () => { // Cleared changes stay away until the next save.
    update((w) => ({ ...w, events: [], snapshots: w.snapshots.map((x, i) => (i === w.snapshots.length - 1 ? { ...x, cleared: [...(x.cleared ?? []), ...w.events.map(keyOf)] } : x)) })); toast("Cleared", "info"); };

  const drafted = new Set(ws.drafts.map((d) => d.accountId));
  const byId = new Map(scored.map((s) => [s.account.id, s]));
  const tierOf = new Map(scored.map((s) => [s.account.id, s.tier]));
  const hot = ws.events.filter((e) => ["A", "B"].includes(tierOf.get(e.accountId) ?? "") && !drafted.has(e.accountId) && ["increased", "list_added", "changed"].includes(e.kind));
  const list = tab === "hot" ? hot : ws.events;

  if (!ws.accounts.length) {
    return (
      <div>
        <SectionTitle title="Changes" doc="changes" />
        <Empty title="No companies yet">
          <ShimmerButton className="mt-2" onClick={() => go("accounts")}><Plus size={16} /> Add companies</ShimmerButton>
        </Empty>
      </div>
    );
  }

  return (
    <div>
      <SectionTitle title="Changes" doc="changes" />

      {/* Two steps, one row. The next step is the filled button. */}
      <div className="panel mb-6 grid gap-3 rounded-2xl p-3 sm:grid-cols-2">
        <div className="flex items-center gap-3 rounded-xl px-2 py-1">
          <span className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-full font-display text-sm font-bold", last ? "bg-rind/15 text-rind" : "bg-rind text-on-rind")}>1</span>
          <div className="min-w-0 flex-1">
            <div className="font-semibold">Save</div>
            <div className="truncate text-xs text-mute">{last ? `Last ${sayDay(localDay(last.at))}` : "Not yet"}</div>
          </div>
          <ShimmerButton size="sm" variant={last ? "ghost" : "melon"} onClick={snapshot}><Camera size={14} /> Save today</ShimmerButton>
        </div>
        <div className="flex items-center gap-3 rounded-xl px-2 py-1">
          <span className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-full font-display text-sm font-bold", last ? "bg-rind text-on-rind" : "bg-ink-3 text-mute")}>2</span>
          <div className="min-w-0 flex-1">
            <div className="font-semibold">Compare</div>
            <div className="truncate text-xs text-mute">{last ? "After new info" : "Save today's list first"}</div>
          </div>
          <ShimmerButton size="sm" variant={last ? "melon" : "ghost"} onClick={compare} disabled={!last}><GitCompare size={14} /> Compare</ShimmerButton>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <FluidTabs active={tab} onChange={setTab} tabs={[{ id: "hot", label: `Act now ${hot.length}` }, { id: "all", label: `All ${ws.events.length}` }]} />
        {!!ws.events.length && <button onClick={clear} className="tap text-xs text-mute hover:text-flesh">Clear</button>}
      </div>
      {list.length === 0 ? (
        <Empty title={tab === "hot" ? "Nothing to act on" : last ? "No changes yet" : "Save today, compare later"} />
      ) : (
        <div className="space-y-2">
          {list.slice(0, 200).map((e, i) => {
            const Icon = ICON[e.kind];
            return (
              <motion.div key={`${keyOf(e)}-${i}`} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: Math.min(i, 20) * 0.02 }}
                className={cn("panel relative flex items-center gap-3 rounded-xl px-4 py-3", byId.has(e.accountId) && "hover:bg-ink-3/40")}>
                <Icon size={18} className={cn("shrink-0", COLOR[e.kind])} aria-hidden />
                {e.kind !== "removed" && tierOf.has(e.accountId) ? <TierBadge tier={tierOf.get(e.accountId)!} /> : <span className="w-6 shrink-0" aria-hidden />}
                <div className="min-w-0 flex-1">
                  {byId.has(e.accountId) ? <button type="button" className="line-clamp-2 text-left font-semibold after:absolute after:inset-0 after:content-['']" onClick={() => openAccounts("all", e.accountId, isProspect(byId.get(e.accountId)!) ? "prospects" : "accounts")}>{e.accountName}</button> : <div className="line-clamp-2 font-semibold">{e.accountName}</div>}
                  <div className="line-clamp-3 text-sm text-zinc-400" title={sayChange(e)}>{sayChange(e)}</div>
                </div>
                <Chip className="hidden shrink-0 tabular-nums sm:inline-flex">{sayDay(e.at)}</Chip>
                {tab === "hot" && <ShimmerButton size="sm" variant="ghost" className="relative" onClick={() => { const s = byId.get(e.accountId); if (s) startDraft(update, ws, s, "email", openerFor(e, sayName(e.accountName))); }} aria-label={`Draft for ${e.accountName}`}><PenLine size={14} /><span className="hidden sm:inline">Draft</span></ShimmerButton>}
              </motion.div>
            );
          })}
          {list.length > 200 && <p className="pt-2 text-center text-xs text-mute">Showing 200 of {list.length}</p>}
        </div>
      )}
    </div>
  );
}
