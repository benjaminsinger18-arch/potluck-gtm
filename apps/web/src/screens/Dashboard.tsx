import { useMemo, useState, type ReactNode } from "react";
import { motion } from "motion/react";
import { ArrowRight, Maximize2 } from "lucide-react";
import { CALL_SAY, channelOf, groupOf, isProspect, addDays, outbox, sayName, touches, sortByGroup, type ScoredAccount } from "@potluck/core";
import { useWs } from "@/lib/store";
import { go } from "@/lib/router";
import { cn, sayDay, today } from "@/lib/utils";
import { SETTINGS_SECTION, openAccounts, openOnCompanies as openOn } from "@/lib/openOn";
import { Breakdown } from "@/components/Breakdown";
import { PotDialog } from "@/components/PotDialog";
import { coinsOf } from "@/lib/coins";
import { CAN_APOLLO } from "@/lib/meta";
import { sayChange } from "@/components/Fields";
import { CompanyTable } from "@/components/CompanyTable";
import { FindContacts } from "@/components/FindContacts";
import { CHANNEL_ICON, openSent } from "@/lib/draft";
import { Face } from "@/components/Face";
import { SectionTitle, TierBadge } from "@/components/ui";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";

const TIER_COLORS: Record<string, string> = { A: "#f0b429", B: "#a9bab5", C: "#cb8250", CUSTOMER: "#3b82d6", CHECK: "#e08a3a", ENTERPRISE: "#7c5cd6", OFFSHORE: "#748a7c", EXCLUDED: "#4c6255" };
const TIER_NAMES: Record<string, string> = { A: "Group A", B: "Group B", C: "Group C", ENTERPRISE: "Enterprise", CHECK: "To check", CUSTOMER: "Customers", OFFSHORE: "Offshore", EXCLUDED: "Excluded" };
const HOT_KINDS = ["increased", "list_added", "changed"];

function Panel({ title, to, label = "All", children, flush }: { title: ReactNode; to?: () => void; label?: string; children: ReactNode; flush?: boolean }) {
  return (
    <section className="panel min-w-0 overflow-hidden rounded-2xl">
      <div className="flex min-h-14 items-center justify-between gap-3 border-b border-line px-5 py-3">
        <h2 className="font-display text-xl font-bold tracking-tight">{title}</h2>
        {to && <button type="button" onClick={to} className="flex items-center gap-1 rounded-md text-xs text-mute hover:text-zinc-100">{label} <ArrowRight size={13} /></button>}
      </div>
      <div className={cn(!flush && "p-5")}>{children}</div>
    </section>
  );
}

/** A box whose check draws itself in. After Spell UI's "animated-checkbox" (MIT). */
function Tick({ done }: { done: boolean }) {
  return (
    <span className={cn("grid size-4.5 shrink-0 place-items-center rounded-[6px] border-[1.5px]", done ? "border-rind bg-rind text-on-rind" : "border-zinc-600")} aria-hidden>
      <svg viewBox="0 0 20 20" className="size-full"><motion.path d="M5 10.5 L8.2 14 L15 6" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: done ? 1 : 0, opacity: done ? 1 : 0 }} transition={{ duration: 0.35, ease: "easeOut", delay: 0.3 }} /></svg>
    </span>
  );
}

export function Dashboard() {
  const { ws, update, scored: everyone, demo } = useWs();
  const prospects = everyone.filter(isProspect), scored = everyone.filter((s) => !isProspect(s));
  const showing = prospects.length ? prospects : scored, list = prospects.length ? "prospects" : "accounts";
  // Same groups as Companies: customers sit in A, B or C by score.
  const counts = new Map<string, number>();
  for (const s of showing) counts.set(groupOf(s), (counts.get(groupOf(s)) ?? 0) + 1);
  const tierOf = new Map(everyone.map((s) => [s.account.id, s.tier])), drafted = new Set(ws.drafts.map((d) => d.accountId));
  const top: ScoredAccount[] = sortByGroup(showing.filter((s) => ["A", "B", "C"].includes(groupOf(s)))).slice(0, 10);
  // Only non-customers get drafts.
  const ab = everyone.filter((s) => s.tier === "A" || s.tier === "B"), undrafted = ab.filter((s) => !drafted.has(s.account.id)).length;
  const toSend = outbox(ws.drafts, today()).todo.filter((t) => t.state !== "later").length;
  const hot = ws.events.filter((e) => ["A", "B"].includes(tierOf.get(e.accountId) ?? "") && !drafted.has(e.accountId) && HOT_KINDS.includes(e.kind)).length;

  const steps: { done: boolean; label: string; run: () => void }[] = [
    { done: prospects.length > 0, label: "Find prospects", run: () => go("find") },
    { done: ws.customers.length > 0 || ws.accounts.some((a) => !a.prospect), label: "Add customers", run: () => go("lookalike") },
    { done: ws.drafts.length > 0, label: "Draft emails", run: () => go("drafts") },
    { done: ws.log.some((l) => l.kind === "weight"), label: "Tune ranking", run: () => go("scoring") },
  ];
  const done = steps.filter((s) => s.done).length;

  // Sent and not answered yet: one per company, the latest message.
  const waiting = [...touches(ws.drafts)].filter(([, t]) => !t.replied).length, lastSent = ws.drafts.filter((d) => d.sent && !d.replied && !touches(ws.drafts).get(d.accountId)?.replied).sort((a, b) => b.sent!.localeCompare(a.sent!))[0];
  const stats: { label: string; v: number; run: () => void }[] = [
    { label: "Prospects", v: prospects.length, run: () => openAccounts("all", undefined, "prospects") },
    // Prospects are who you might sell to. These are the ones you already have.
    { label: scored.length && scored.every((s) => s.tier === "CUSTOMER") ? "Customers" : "Companies", v: scored.length, run: () => openAccounts("all") },
    { label: "To write", v: undrafted, run: () => go("drafts") },
    { label: "To send", v: toSend, run: () => go("drafts") },
    { label: "No reply yet", v: waiting, run: () => (lastSent ? openSent(lastSent) : go("drafts")) },
    { label: "New changes", v: hot, run: () => go("signals") },
  ];

  // Best first, so the best coins land on top. Customers, excluded and the rest aren't up for grabs: no coin.
  const coins = useMemo(() => coinsOf(showing), [everyone]); // eslint-disable-line react-hooks/exhaustive-deps
  const [potOpen, setPotOpen] = useState(false), logos = CAN_APOLLO && !!ws.icons && !demo;
  const inPot = (counts.get("A") ?? 0) + (counts.get("B") ?? 0), touched = touches(ws.drafts);
  // Who is still left: the ones you already wrote to or called don't need a first call.
  const next = sortByGroup(showing.filter((s) => ["A", "B"].includes(groupOf(s)) && !touched.has(s.account.id))), left = next.length, first = next[0];

  const who = (s: ScoredAccount) => String(s.account.fields.contact ?? "").trim();
  // What went out and what came of it, newest first: one line per message, one per call.
  const latest = ws.drafts.flatMap((d) => (!d.sent ? [] : (d.calls?.length ? d.calls.map((c) => ({ on: c.on, how: c.got === "answered" ? "Answered" : CALL_SAY[c.got], good: c.got === "answered" })) : [{ on: d.replied ?? d.sent, how: d.replied ? "Replied" : channelOf(d) === "call" ? "Called" : "Sent", good: !!d.replied }]).map((x) => ({ ...x, d })))).sort((a, b) => b.on.localeCompare(a.on)).slice(0, 6);

  // Everything lives in this browser. Once there is something to lose, say so, about once a month.
  const day = today(), risky = !demo && (touched.size > 0 || ws.accounts.length >= 25) && (!ws.backedUp || addDays(ws.backedUp, 30) <= day) && (!ws.backupLater || ws.backupLater <= day);

  return (
    <div>
      <SectionTitle title="Dashboard" doc="about" right={<ShimmerButton variant={first ? "ghost" : "melon"} onClick={() => go("find")}>Find prospects</ShimmerButton>}>
        <section aria-label="Your pot" className="pt-14 pb-4 md:pt-20 md:pb-8">
            <p className="max-w-[14ch] font-display text-5xl leading-[1.02] font-extrabold tracking-[-0.03em] text-balance md:text-6xl">
              {coins.length && !inPot ? "No one worth a call yet." : coins.length && !left ? "You reached everyone." : coins.length ? <>{left.toLocaleString()} {left === 1 ? "company" : "companies"} worth a call.</> : "Your pot is empty."}
            </p>
            {first && who(first) && <div className="mt-8 flex items-center gap-4"><Face a={first.account} className="size-16 bg-[#27324a] text-xl ring-2 ring-(--rind)" /><div className="min-w-0"><p className="truncate font-display text-xl font-bold">{who(first)}</p>{!!first.account.fields.contact_title && <p className="truncate text-sm text-mute">{String(first.account.fields.contact_title)}</p>}</div></div>}
            <div className="mt-6 flex flex-wrap gap-3">
            {first && <ShimmerButton size="lg" variant="rind" className="max-w-full" onClick={() => openAccounts("all", first.account.id, list, touched.size ? "new" : undefined)}><span className="truncate">Start with {sayName(first.account.name)}</span> <ArrowRight size={16} className="shrink-0" aria-hidden /></ShimmerButton>}
            {coins.length > 0 && <ShimmerButton size="lg" variant="ghost" onClick={() => setPotOpen(true)}><Maximize2 size={15} aria-hidden /> Open the pot</ShimmerButton>}
            </div>
            {coins.length ? (
              <ul className="mt-10 flex max-w-md flex-col items-start gap-1.5" aria-label="Groups in the pot">
                {([["A", "High potential targets"], ["B", "Contact next"], ["C", "Not a fit yet"]] as const).map(([t, what]) => (
                  <li key={t}>
                    <button type="button" onClick={() => openAccounts(t, undefined, list)} className="-mx-2 flex items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-ink-2">
                      <TierBadge static tier={t} /><span className="font-display text-lg font-bold tabular-nums">{(counts.get(t) ?? 0).toLocaleString()}</span><span className="text-sm text-mute">{what}</span>
                    </button>
                  </li>
                ))}
                {left > 0 && left < inPot && <li className="basis-full text-sm text-mute">{(inPot - left).toLocaleString()} of these already contacted.</li>}
              </ul>
            ) : <p className="mt-6 max-w-xs text-lg text-mute">Each company becomes a coin.</p>}
          <PotDialog open={potOpen} onClose={() => setPotOpen(false)} coins={coins} icons={logos} onIcons={CAN_APOLLO && !demo ? () => update((w) => ({ ...w, icons: true })) : undefined} onPick={(id) => { setPotOpen(false); openAccounts("all", id, list); }} />
        </section>
      </SectionTitle>
      {/* Six zeros say nothing. */}
      {scored.length > 0 && <div className="mb-10 grid grid-cols-3 gap-x-4 gap-y-6 md:grid-cols-6">
          {stats.map((s) => (
            <button key={s.label} type="button" onClick={s.run} className="flex flex-col rounded-lg text-left hover:text-rind">
              <span className="block font-display text-4xl font-bold tracking-tight tabular-nums">{s.v.toLocaleString()}</span>
              <span className="mt-1.5 block text-sm leading-tight text-mute">{s.label}</span>
            </button>
          ))}
      </div>}
      <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <Panel flush title={list === "prospects" ? "Top prospects" : "Top companies"} to={ws.accounts.length ? () => openAccounts("all", undefined, list) : undefined}>
          <FindContacts />
          {top.length ? <CompanyTable rows={top} reach brief icons={!!ws.icons} touched={touched} onOpen={(id) => openAccounts("all", id, list)} />
            : <div className="flex flex-col items-center gap-3 px-4 py-12 text-sm text-mute">None yet.{!ws.accounts.length && <ShimmerButton variant="ghost" onClick={() => openOn("potluck:import")}>Add companies</ShimmerButton>}</div>}
        </Panel>
        <div className="grid gap-8 md:grid-cols-2 xl:grid-cols-1">
          {risky && (
            <Panel title="Back up your work">
              <p className="text-sm text-mute">{ws.backedUp ? `Last backup ${sayDay(ws.backedUp)}.` : "Saved only in this browser."}</p>
              <div className="mt-3 flex items-center gap-2">
                <ShimmerButton size="sm" onClick={() => { sessionStorage.setItem(SETTINGS_SECTION, "data"); go("settings"); }}>Back up</ShimmerButton>
                <button type="button" className="tap px-2 py-1 text-sm font-medium text-mute hover:text-fg" onClick={() => update((w) => ({ ...w, backupLater: addDays(day, 7) }))}>Later</button>
              </div>
            </Panel>
          )}
          {done < steps.length && (
            <Panel title={<>Setup <span className="font-normal text-mute tabular-nums">{done}/{steps.length}</span></>}>
              <ul className="-mx-2 -my-1">
                {steps.map((s) => (
                  <li key={s.label}><button type="button" onClick={s.run} className={cn("flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-sm hover:bg-ink-3", s.done && "text-mute")}>
                    <Tick done={s.done} />{s.label}<span className="sr-only">{s.done ? "(done)" : "(to do)"}</span>
                  </button></li>
                ))}
              </ul>
            </Panel>
          )}
          {[...counts.keys()].some((t) => t.length > 1) && (
            <Panel title="Groups">
              <Breakdown unit={list === "prospects" ? "prospects" : "companies"} onPick={(t) => openAccounts(t === "A" || t === "B" || t === "C" ? t : "other", undefined, list)}
                parts={Object.keys(TIER_NAMES).filter((t) => counts.get(t) || t.length === 1).map((t) => ({ id: t, label: TIER_NAMES[t]!, value: counts.get(t) ?? 0, color: TIER_COLORS[t]! }))} />
            </Panel>
          )}
          {latest.length > 0 && (
            <Panel title="Calls and messages" to={() => openSent(latest[0]!.d)}>
              <ul className="-my-1 divide-y divide-line text-sm">{latest.map(({ d, on, how, good }, i) => { const Icon = CHANNEL_ICON[channelOf(d)]; return (
                <li key={i}><button type="button" onClick={() => openSent(d)} className="flex w-full items-center gap-2.5 py-2 text-left hover:text-rind"><Icon size={15} className={cn("shrink-0", channelOf(d) === "linkedin" ? "text-linkedin" : "text-mute")} aria-hidden /><span className="min-w-0 flex-1 truncate font-medium">{sayName(d.accountName)}</span><span className={cn("shrink-0 text-xs", good ? "font-semibold text-rind" : "text-mute")}>{how} {sayDay(on)}</span></button></li>
              ); })}</ul>
            </Panel>
          )}
          {ws.events.length > 0 && (
            <Panel title="Latest changes" to={() => go("signals")}>
              <ul className="-my-1 divide-y divide-line text-sm">{ws.events.slice(0, 6).map((e, i) => <li key={`${e.accountId}-${i}`} className="py-2">{(() => { const s = everyone.find((x) => x.account.id === e.accountId), line = <><span className="font-medium">{e.accountName}</span> <span className="text-mute">{sayChange(e)}</span></>; return s ? <button type="button" className="line-clamp-2 w-full text-left hover:text-rind" onClick={() => openAccounts("all", e.accountId, isProspect(s) ? "prospects" : "accounts")}>{line}</button> : <span className="line-clamp-2">{line}</span>; })()}</li>)}</ul>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
