import type { ReactNode } from "react";
import { motion } from "motion/react";
import { ArrowRight, Check, Radar, PenLine, Upload, SlidersHorizontal, Lock, Cpu, Globe, Timer, Building2, Target, Trophy, Medal, MapPin, type LucideIcon } from "lucide-react";
import { groupOf, sortByGroup, isProspect, type ScoredAccount } from "@potluck/core";
import { CAN_APOLLO } from "@/lib/meta";
import { useWs } from "@/lib/store";
import { go, type Route } from "@/lib/router";
import { cn } from "@/lib/utils";
import { openOnCompanies } from "@/lib/openOn";
import { Breakdown } from "@/components/Breakdown";
import { Card, CountUp, CompanyIcon, ScoreBar, SectionTitle, TierBadge } from "@/components/ui";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";
import { PotOfGold } from "./PotOfGold";
import { openAccounts } from "./Accounts";

const TIER_COLORS: Record<string, string> = { A: "#0b7d47", B: "#f6c443", C: "#9fb2a5", CUSTOMER: "#3b82d6", CHECK: "#f5933a", ENTERPRISE: "#7c5cd6", OFFSHORE: "#748a7c", EXCLUDED: "#4c6255" };
const TIER_NAMES: Record<string, string> = { A: "Group A", B: "Group B", C: "Group C", ENTERPRISE: "Enterprise", CHECK: "To check", CUSTOMER: "Customers", OFFSHORE: "Offshore", EXCLUDED: "Excluded" };
const TIER_ORDER = ["A", "B", "C", "ENTERPRISE", "CHECK", "CUSTOMER", "OFFSHORE", "EXCLUDED"];
const HOT_KINDS = ["increased", "list_added", "changed"];

/** Go to Companies and open a modal there (same as the command palette). */
const openOn = openOnCompanies;

function H2({ children, to, label = "All" }: { children: ReactNode; to?: () => void; label?: string }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="font-display text-base font-bold">{children}</h2>
      {to && <button onClick={to} className="flex items-center gap-1 rounded-md text-xs text-mute hover:text-zinc-100">{label} <ArrowRight size={13} /></button>}
    </div>
  );
}

export function Dashboard() {
  const { ws, scored: everyone } = useWs();
  const prospects = everyone.filter(isProspect);
  const scored = everyone.filter((s) => !isProspect(s));
  const counts = new Map<string, number>();
  // Same groups as Companies: customers sit in A, B or C by score.
  for (const s of scored) counts.set(groupOf(s), (counts.get(groupOf(s)) ?? 0) + 1);
  const count = (t: string) => counts.get(t) ?? 0;
  const tiers = TIER_ORDER.map((t) => ({ t, n: count(t) })).filter((x) => x.n > 0);

  const tierOf = new Map(everyone.map((s) => [s.account.id, s.tier]));
  const draftedIds = new Set(ws.drafts.map((d) => d.accountId));
  // Prospects first: they are the ones to write to.
  const best = (l: ScoredAccount[]) => sortByGroup(l.filter((s) => ["A", "B"].includes(groupOf(s)))).slice(0, 6);
  const topIsProspects = prospects.length > 0;
  const top = best(topIsProspects ? prospects : scored);
  const list = topIsProspects ? "prospects" : "accounts";
  // Only non-customers get drafts.
  const ab = everyone.filter((s) => s.tier === "A" || s.tier === "B");
  const undrafted = ab.filter((s) => !draftedIds.has(s.account.id)).length;
  const hot = ws.events.filter((e) => ["A", "B"].includes(tierOf.get(e.accountId) ?? "") && !draftedIds.has(e.accountId) && HOT_KINDS.includes(e.kind)).length;
  const enriched = ws.accounts.some((a) => a.updatedAt);
  const withDomain = ws.accounts.filter((a) => a.domain).length;

  const steps: { done: boolean; label: string; run: () => void }[] = [
    { done: ws.accounts.length > 0, label: "Add companies", run: () => openOn("potluck:import") },
    { done: enriched, label: "Find info", run: () => openOn("potluck:enrich") },
    { done: ws.log.some((l) => l.kind === "weight"), label: "Tune ranking", run: () => go("scoring") },
    { done: ws.customers.length > 0, label: "Add customers", run: () => go("lookalike") },
    { done: ws.drafts.length > 0, label: "Draft emails", run: () => go("drafts") },
  ];
  const done = steps.filter((s) => s.done).length;

  // The one thing to do now.
  const next: { title: string; sub: string; cta: string; icon: LucideIcon; run: () => void } =
    ws.accounts.length === 0 ? { title: "Add companies", sub: "Spreadsheet or a list of domains.", cta: "Add companies", icon: Upload, run: () => openOn("potluck:import") }
    // Find info only while it's the real next step: there are domains to look up and drafting hasn't started.
    : !enriched && withDomain > 0 && ws.drafts.length === 0 ? { title: "Find info", sub: `${withDomain} with a domain. Free sources.`, cta: "Find info", icon: Radar, run: () => openOn("potluck:enrich") }
    : hot > 0 ? { title: `${hot} hot change${hot === 1 ? "" : "s"}`, sub: "A/B companies, no draft yet.", cta: "See changes", icon: Radar, run: () => go("signals") }
    : undrafted > 0 ? { title: `Draft ${Math.min(undrafted, ws.batchCap || undrafted)} emails`, sub: `${undrafted} A/B companies not drafted.`, cta: "Draft", icon: PenLine, run: () => go("drafts") }
    : ab.length === 0 && top.length > 0 ? { title: "Find new companies", sub: "Your A and B are all customers.", cta: "Find", icon: MapPin, run: () => go("find") }
    : ab.length === 0 ? { title: "No A or B yet", sub: "Tune ranking or add more companies.", cta: "Tune ranking", icon: SlidersHorizontal, run: () => go("scoring") }
    : { title: "All caught up", sub: "Every A/B has a draft.", cta: "See changes", icon: Radar, run: () => go("signals") };

  const stats: { label: string; v: number; icon: LucideIcon; tone: string; run: () => void; wide?: boolean }[] = [
    { label: "Companies", v: scored.length, icon: Building2, tone: "text-sky bg-sky/14", run: () => openAccounts("all"), wide: true },
    { label: "Group A", v: count("A"), icon: Trophy, tone: "text-rind bg-rind/14", run: () => openAccounts("A") },
    { label: "Group B", v: count("B"), icon: Medal, tone: "text-peach bg-lime/45 dark:bg-peach/14", run: () => openAccounts("B") },
    { label: "Prospects", v: prospects.length, icon: Target, tone: "text-flesh bg-flesh/12", run: () => openAccounts("all", undefined, "prospects") },
    { label: "Drafted", v: draftedIds.size, icon: PenLine, tone: "text-grape bg-grape/14", run: () => go("drafts") },
  ];

  const first = (ws.profile.senderName ?? "").trim().split(/\s+/)[0];
  const aiLabel = ws.ai.kind === "none" ? "Off" : ws.ai.kind;
  const privacy: { icon: LucideIcon; k: string; v: string }[] = [
    { icon: Lock, k: "Storage", v: "Encrypted, this device" },
    { icon: Cpu, k: "AI", v: aiLabel + (ws.piiShield && ws.ai.kind !== "none" ? ", shield on" : "") },
    { icon: Globe, k: "Sources", v: ws.sources.length ? String(ws.sources.length) : "None" },
    { icon: Timer, k: "Auto-lock", v: ws.autoLockMin > 0 ? `${ws.autoLockMin} min` : "Off" },
  ];

  return (
    <div>
      <SectionTitle title={first ? `Hey, ${first}` : "Hey"} doc="about" />

      {/* Next up: the one obvious action. */}
      <motion.section aria-label="Next" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 260, damping: 28 }}
        className="hero relative mb-6 flex flex-col gap-4 overflow-hidden rounded-3xl p-6 text-white sm:flex-row sm:items-center sm:gap-6 sm:p-7">
        <PotOfGold className="hidden h-24 w-28 shrink-0 animate-float drop-shadow-[0_12px_18px_rgb(0_0_0/.35)] sm:block" />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-lime">Next</div>
          <div className="font-display text-3xl leading-tight font-bold">{next.title}</div>
          <div className="mt-1 text-sm text-white/85">{next.sub}</div>
        </div>
        <ShimmerButton variant="clear" size="lg" onClick={next.run} className="w-full sm:w-auto"><next.icon size={18} /> {next.cta}</ShimmerButton>
      </motion.section>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {stats.map((s, i) => (
          <motion.button key={s.label} onClick={s.run} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} whileHover={{ y: -4 }} whileTap={{ scale: 0.97 }}
            transition={{ type: "spring", stiffness: 340, damping: 26, delay: i * 0.04 }}
            className={cn("glass rounded-2xl p-4 text-left", s.wide && "col-span-2 sm:col-span-1")}>
            <span className="flex items-center justify-between gap-2">
              <span className="truncate text-sm font-medium text-mute">{s.label}</span>
              <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-xl", s.tone)} aria-hidden><s.icon size={16} /></span>
            </span>
            <CountUp value={s.v} className="mt-1 block font-display text-4xl font-bold tabular-nums" />
          </motion.button>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <H2 to={() => openAccounts("all", undefined, list)}>{topIsProspects ? "Top prospects" : "Top companies"}</H2>
          {top.length === 0 ? (
            <div className="flex flex-col items-center gap-4 py-12 text-center">
              <PotOfGold className="h-20 w-24" />
              <p className="text-sm text-mute">{ws.accounts.length ? "No A or B yet." : "None yet."}</p>
              {!ws.accounts.length && <ShimmerButton onClick={() => go("find")}><MapPin size={16} /> Find companies</ShimmerButton>}
            </div>
          ) : (
            <ul className="-mx-2">
              {top.map((s, i) => (
                <motion.li key={s.account.id} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.08 + i * 0.04, type: "spring", stiffness: 300, damping: 28 }}>
                  <button onClick={() => openAccounts("all", s.account.id, list)} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-rind/6 focus-visible:ring-2 focus-visible:ring-rind/40 focus-visible:outline-none">
                    <CompanyIcon name={s.account.name} domain={s.account.domain} on={CAN_APOLLO && !!ws.icons} className="h-10 w-10" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex min-w-0 items-center gap-2"><span className="truncate font-semibold">{s.account.name}</span><TierBadge tier={groupOf(s)} />{s.grade && <TierBadge tier={s.tier} />}</span>
                        <span className="shrink-0 font-mono text-sm tabular-nums text-zinc-300">{s.fit}</span>
                      </div>
                      <ScoreBar score={s.fit} groups />
                      {s.why.length > 0 && <div className="mt-1 truncate text-xs text-mute">{s.why.slice(0, 3).join(", ")}</div>}
                    </div>
                  </button>
                </motion.li>
              ))}
            </ul>
          )}
        </Card>

        <div className="space-y-6">
          {done < steps.length && (
            <Card>
              <H2>Setup <span className="ml-1 text-xs font-normal text-mute tabular-nums">{done}/{steps.length}</span></H2>
              <div className="mb-3 h-2 overflow-hidden rounded-full bg-ink-3">
                <div className="h-full rounded-full bg-gradient-to-r from-rind to-rind-2 transition-[width] duration-700" style={{ width: `${(done / steps.length) * 100}%` }} />
              </div>
              <ul className="-mx-2">
                {steps.map((s) => (
                  <li key={s.label}>
                    <button onClick={s.run} className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-ink-3 focus-visible:ring-2 focus-visible:ring-rind/40 focus-visible:outline-none">
                      <span className={cn("grid h-5 w-5 shrink-0 place-items-center rounded-full border", s.done ? "border-rind bg-rind text-white" : "border-line")}>{s.done && <Check size={12} strokeWidth={3} />}</span>
                      <span className={cn(s.done && "text-mute line-through")}>{s.label}</span>
                      <span className="sr-only">{s.done ? "(done)" : "(to do)"}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <Card>
            <H2>Groups</H2>
            {tiers.length === 0 ? <p className="text-sm text-mute">Nothing ranked yet.</p> : (
              <Breakdown unit="companies" onPick={(t) => openAccounts(t === "A" || t === "B" || t === "C" ? t : "other")}
                parts={tiers.map(({ t, n }) => ({ id: t, label: TIER_NAMES[t] ?? t, value: n, color: TIER_COLORS[t] ?? "#9fb2a5" }))} />
            )}
          </Card>
        </div>
      </div>

      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <Card>
          <H2 to={ws.events.length ? () => go("signals") : undefined}>Latest changes</H2>
          {ws.events.length === 0 ? <p className="text-sm text-mute">None yet.</p> : (
            <ul className="space-y-2 text-sm">
              {ws.events.slice(0, 6).map((e, i) => (
                <li key={`${e.accountId}-${i}`} className="flex min-w-0 gap-2">
                  <Radar size={15} className="mt-0.5 shrink-0 text-peach" aria-hidden />
                  <span className="min-w-0 truncate"><b>{e.accountName}</b> <span className="text-mute">{e.detail}</span></span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <H2 to={() => go("settings" as Route)} label="Settings">Privacy</H2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-sm">
            {privacy.map((p) => (
              <div key={p.k} className="contents">
                <dt className="flex items-center gap-2 text-mute"><p.icon size={14} className="text-rind" aria-hidden />{p.k}</dt>
                <dd className="truncate font-medium">{p.v}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>
    </div>
  );
}
