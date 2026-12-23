import type { ReactNode } from "react";
import { ArrowRight, Check, Circle } from "lucide-react";
import { groupOf, isProspect, sortByGroup, type ScoredAccount } from "@potluck/core";
import { useWs } from "@/lib/store";
import { go } from "@/lib/router";
import { cn } from "@/lib/utils";
import { openOnCompanies as openOn } from "@/lib/openOn";
import { Breakdown } from "@/components/Breakdown";
import { CompanyTable } from "@/components/CompanyTable";
import { SectionTitle } from "@/components/ui";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";
import { openAccounts } from "./Accounts";

const TIER_COLORS: Record<string, string> = { A: "var(--rind)", B: "#d9a520", C: "#9fb2a5", CUSTOMER: "#3b82d6", CHECK: "#e08a3a", ENTERPRISE: "#7c5cd6", OFFSHORE: "#748a7c", EXCLUDED: "#4c6255" };
const TIER_NAMES: Record<string, string> = { A: "Group A", B: "Group B", C: "Group C", ENTERPRISE: "Enterprise", CHECK: "To check", CUSTOMER: "Customers", OFFSHORE: "Offshore", EXCLUDED: "Excluded" };
const HOT_KINDS = ["increased", "list_added", "changed"];

function Panel({ title, to, label = "All", children, flush }: { title: ReactNode; to?: () => void; label?: string; children: ReactNode; flush?: boolean }) {
  return (
    <section className="panel min-w-0 overflow-hidden rounded-2xl">
      <div className="flex min-h-11 items-center justify-between gap-3 border-b border-line px-4 py-2">
        <h2 className="text-sm font-semibold">{title}</h2>
        {to && <button type="button" onClick={to} className="flex items-center gap-1 rounded-md text-xs text-mute hover:text-zinc-100">{label} <ArrowRight size={13} /></button>}
      </div>
      <div className={cn(!flush && "p-4")}>{children}</div>
    </section>
  );
}

export function Dashboard() {
  const { ws, scored: everyone } = useWs();
  const prospects = everyone.filter(isProspect), scored = everyone.filter((s) => !isProspect(s));
  const showing = prospects.length ? prospects : scored, list = prospects.length ? "prospects" : "accounts";
  // Same groups as Companies: customers sit in A, B or C by score.
  const counts = new Map<string, number>();
  for (const s of showing) counts.set(groupOf(s), (counts.get(groupOf(s)) ?? 0) + 1);
  const tierOf = new Map(everyone.map((s) => [s.account.id, s.tier])), drafted = new Set(ws.drafts.map((d) => d.accountId));
  const top: ScoredAccount[] = sortByGroup(showing.filter((s) => ["A", "B", "C"].includes(groupOf(s)))).slice(0, 10);
  // Only non-customers get drafts.
  const ab = everyone.filter((s) => s.tier === "A" || s.tier === "B"), undrafted = ab.filter((s) => !drafted.has(s.account.id)).length;
  const hot = ws.events.filter((e) => ["A", "B"].includes(tierOf.get(e.accountId) ?? "") && !drafted.has(e.accountId) && HOT_KINDS.includes(e.kind)).length;

  const steps: { done: boolean; label: string; run: () => void }[] = [
    { done: ws.accounts.length > 0, label: "Add companies", run: () => openOn("potluck:import") },
    { done: prospects.length > 0, label: "Find prospects", run: () => go("find") },
    { done: ws.log.some((l) => l.kind === "weight"), label: "Tune ranking", run: () => go("scoring") },
    { done: ws.customers.length > 0, label: "Add customers", run: () => go("lookalike") },
    { done: ws.drafts.length > 0, label: "Draft emails", run: () => go("drafts") },
  ];
  const done = steps.filter((s) => s.done).length;

  const stats: { label: string; v: number; run: () => void }[] = [
    { label: "Prospects", v: prospects.length, run: () => openAccounts("all", undefined, "prospects") },
    { label: "Group A and B, no draft", v: undrafted, run: () => go("drafts") },
    { label: "Drafted", v: drafted.size, run: () => go("drafts") },
    { label: "New changes", v: hot, run: () => go("signals") },
    { label: "Companies", v: scored.length, run: () => openAccounts("all") },
  ];

  return (
    <div>
      <SectionTitle title="Dashboard" doc="about" right={<ShimmerButton onClick={() => go("find")}>Find prospects</ShimmerButton>} />
      <div className="panel mb-5 grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-line sm:grid-cols-5" style={{ background: "var(--line)" }}>
        {stats.map((s) => (
          <button key={s.label} type="button" onClick={s.run} className="bg-ink-2 px-4 py-3 text-left -outline-offset-2 transition-colors last:col-span-2 hover:bg-ink-3 sm:last:col-span-1">
            <span className="block truncate text-xs text-mute" title={s.label}>{s.label}</span>
            <span className="mt-0.5 block text-2xl font-semibold tabular-nums">{s.v.toLocaleString()}</span>
          </button>
        ))}
      </div>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <Panel flush title={list === "prospects" ? "Top prospects" : "Top companies"} to={ws.accounts.length ? () => openAccounts("all", undefined, list) : undefined}>
          {top.length ? <CompanyTable rows={top} icons={!!ws.icons} onOpen={(id) => openAccounts("all", id, list)} />
            : <div className="flex flex-col items-center gap-3 px-4 py-12 text-sm text-mute">None yet.{!ws.accounts.length && <ShimmerButton variant="ghost" onClick={() => openOn("potluck:import")}>Add companies</ShimmerButton>}</div>}
        </Panel>
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-1">
          {done < steps.length && (
            <Panel title={<>Setup <span className="font-normal text-mute tabular-nums">{done}/{steps.length}</span></>}>
              <ul className="-mx-2 -my-1">
                {steps.map((s) => (
                  <li key={s.label}><button type="button" onClick={s.run} className={cn("flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-sm hover:bg-ink-3", s.done && "text-mute")}>
                    {s.done ? <Check size={15} className="text-rind" aria-hidden /> : <Circle size={15} className="text-zinc-600" aria-hidden />}{s.label}<span className="sr-only">{s.done ? "(done)" : "(to do)"}</span>
                  </button></li>
                ))}
              </ul>
            </Panel>
          )}
          <Panel title="Groups">
            {!counts.size ? <p className="text-sm text-mute">Nothing ranked yet.</p> : (
              <Breakdown unit={list === "prospects" ? "prospects" : "companies"} onPick={(t) => openAccounts(t === "A" || t === "B" || t === "C" ? t : "other", undefined, list)}
                parts={Object.keys(TIER_NAMES).filter((t) => counts.get(t) || t.length === 1).map((t) => ({ id: t, label: TIER_NAMES[t]!, value: counts.get(t) ?? 0, color: TIER_COLORS[t]! }))} />
            )}
          </Panel>
          {ws.events.length > 0 && (
            <Panel title="Latest changes" to={() => go("signals")}>
              <ul className="space-y-1.5 text-sm">{ws.events.slice(0, 6).map((e, i) => <li key={`${e.accountId}-${i}`} className="truncate"><span className="font-medium">{e.accountName}</span> <span className="text-mute">{e.detail}</span></li>)}</ul>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
