import { motion } from "motion/react";
import { useState } from "react";
import { Camera, GitCompare, Radar, PenLine, TrendingUp, TrendingDown, Plus, Minus, Sparkles, Trash2 } from "lucide-react";
import { diffSnapshots, type SignalEvent } from "@potluck/core";
import { useWs } from "@/lib/store";
import { go } from "@/lib/router";
import { cn, today } from "@/lib/utils";
import { Card, Chip, Empty, SectionTitle, TierBadge } from "@/components/ui";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";
import { FluidTabs } from "@/components/watermelon/fluid-tabs";
import { toast } from "@/components/watermelon/toast";

const ICON: Record<SignalEvent["kind"], typeof Radar> = { new_account: Sparkles, removed: Trash2, increased: TrendingUp, decreased: TrendingDown, changed: GitCompare, list_added: Plus, list_removed: Minus };
const COLOR: Record<SignalEvent["kind"], string> = { new_account: "text-grape", removed: "text-zinc-500", increased: "text-rind", decreased: "text-flesh", changed: "text-sky", list_added: "text-peach", list_removed: "text-mute" };

export function Signals() {
  const { ws, scored, update, note } = useWs();
  const [tab, setTab] = useState("hot");
  const last = ws.snapshots[ws.snapshots.length - 1];

  const snapshot = () => {
    update((w) => ({ ...w, snapshots: [...w.snapshots.slice(-2), { at: new Date().toISOString(), accounts: structuredClone(w.accounts) }] }));
    note(`Snapshot taken of ${ws.accounts.length} accounts`);
    toast("Snapshot saved. Enrich again later, then compare.");
  };
  const compare = () => {
    if (!last) return;
    const ev = diffSnapshots(last.accounts, ws.accounts, today()).filter((e) => !e.field?.startsWith("_src_"));
    update((w) => ({ ...w, events: [...ev, ...w.events].slice(0, 1000) }));
    note(`Compared with snapshot from ${last.at.slice(0, 10)}: ${ev.length} changes`);
    toast(ev.length ? `${ev.length} changes found` : "No changes since the snapshot", ev.length ? "ok" : "info");
  };

  const drafted = new Set(ws.drafts.map((d) => d.accountId));
  const tierOf = new Map(scored.map((s) => [s.account.id, s.tier]));
  const hot = ws.events.filter((e) => ["A", "B"].includes(tierOf.get(e.accountId) ?? "") && !drafted.has(e.accountId) && ["increased", "list_added", "changed"].includes(e.kind));
  const list = tab === "hot" ? hot : ws.events;

  return (
    <div>
      <SectionTitle title="Signals" sub="Potluck compares snapshots of your accounts and turns every change into a trigger: new roles, new tools, growth, launches."
        right={<div className="flex gap-2">
          <ShimmerButton variant="ghost" onClick={snapshot} disabled={!ws.accounts.length}><Camera size={16} /> Snapshot</ShimmerButton>
          <ShimmerButton onClick={compare} disabled={!last}><GitCompare size={16} /> Compare now</ShimmerButton>
        </div>} />
      <Card className="mb-6">
        <ol className="grid gap-4 text-sm md:grid-cols-3">
          {[["Snapshot", `Saves today's view.${last ? ` Last: ${last.at.slice(0, 10)}` : ""}`], ["Enrich later", "Run Enrich again in a few days or weeks."], ["Compare", "Every difference becomes a dated signal."]].map(([t, d], i) => (
            <li key={t} className="flex gap-3"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-gradient-to-br from-flesh to-peach font-display font-bold text-zinc-100">{i + 1}</span><div><div className="font-semibold">{t}</div><div className="text-mute">{d}</div></div></li>
          ))}
        </ol>
      </Card>
      <FluidTabs layoutId="sig-tabs" active={tab} onChange={setTab} tabs={[{ id: "hot", label: `🔥 Act now ${hot.length}` }, { id: "all", label: `All ${ws.events.length}` }]} className="mb-4" />
      {list.length === 0 ? (
        <Empty icon="📡" title={tab === "hot" ? "No undrafted triggers on A/B accounts" : "No signals yet"}>Take a snapshot, enrich again later, then compare.</Empty>
      ) : (
        <div className="space-y-2">
          {list.slice(0, 200).map((e, i) => {
            const Icon = ICON[e.kind];
            return (
              <motion.div key={`${e.accountId}-${e.kind}-${e.field}-${i}`} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: Math.min(i, 20) * 0.02 }}
                className="glass flex items-center gap-3 rounded-xl px-4 py-3">
                <Icon size={18} className={cn("shrink-0", COLOR[e.kind])} />
                <TierBadge tier={tierOf.get(e.accountId) ?? "C"} />
                <div className="min-w-0 flex-1"><span className="font-semibold">{e.accountName}</span> <span className="text-sm text-zinc-400">{e.detail}</span></div>
                <Chip>{e.at}</Chip>
                {tab === "hot" && <button onClick={() => go("drafts")} className="text-mute hover:text-flesh" aria-label="Draft"><PenLine size={16} /></button>}
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
