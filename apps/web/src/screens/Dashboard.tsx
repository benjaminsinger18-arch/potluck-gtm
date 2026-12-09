import { motion } from "motion/react";
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowRight, Check, Flame, Radar, PenLine, Building2, Sparkles, ShieldCheck } from "lucide-react";
import { getPack } from "@potluck/core";
import { useWs } from "@/lib/store";
import { go, type Route } from "@/lib/router";
import { cn } from "@/lib/utils";
import { Card, CountUp, ScoreBar, SectionTitle, TierBadge } from "@/components/ui";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";

const TIER_COLORS: Record<string, string> = { A: "#12a866", B: "#e8264b", C: "#a6a2b4", CUSTOMER: "#2b8fd0", CHECK: "#e08a12", ENTERPRISE: "#7c4ddf", OFFSHORE: "#71717a", EXCLUDED: "#3f3f46" };

export function Dashboard() {
  const { ws, scored } = useWs();
  const count = (t: string) => scored.filter((s) => s.tier === t).length;
  const tiers = ["A", "B", "C", "ENTERPRISE", "CHECK", "CUSTOMER", "OFFSHORE", "EXCLUDED"].map((t) => ({ t, n: count(t) })).filter((x) => x.n > 0);
  const top = scored.filter((s) => s.tier === "A" || s.tier === "B").slice(0, 6);
  const enriched = ws.accounts.filter((a) => a.updatedAt).length;
  const drafted = new Set(ws.drafts.map((d) => d.accountId)).size;

  const steps: { done: boolean; label: string; to: Route }[] = [
    { done: ws.accounts.length > 0, label: "Import accounts", to: "accounts" },
    { done: ws.sources.length > 0 && enriched > 0, label: "Enrich with free signals", to: "accounts" },
    { done: ws.log.some((l) => l.kind === "weight"), label: "Tune your scoring", to: "scoring" },
    { done: ws.customers.length > 0, label: "Add won customers (lookalike)", to: "lookalike" },
    { done: ws.drafts.length > 0, label: "Draft your first batch", to: "drafts" },
  ];
  const done = steps.filter((s) => s.done).length;

  const stats = [
    { label: "Accounts", v: ws.accounts.length, icon: Building2, c: "text-zinc-200", to: "accounts" as Route },
    { label: "Tier A", v: count("A"), icon: Flame, c: "text-rind", to: "accounts" as Route },
    { label: "Tier B", v: count("B"), icon: Sparkles, c: "text-flesh", to: "accounts" as Route },
    { label: "Signals", v: ws.events.length, icon: Radar, c: "text-peach", to: "signals" as Route },
    { label: "Drafted", v: drafted, icon: PenLine, c: "text-grape", to: "drafts" as Route },
  ];

  return (
    <div>
      <SectionTitle
        title={<>Hey{ws.profile.senderName ? `, ${ws.profile.senderName.split(" ")[0]}` : ""} <motion.span className="inline-block" animate={{ rotate: [0, 14, -8, 14, 0] }} transition={{ duration: 1.4, delay: 0.4 }}>👋</motion.span></>}
        sub={<>Playbook: <span className="text-zinc-200">{getPack(ws.packId).emoji} {getPack(ws.packId).name}</span>.</>}
        right={<ShimmerButton onClick={() => go("drafts")}><PenLine size={16} /> Draft next batch</ShimmerButton>}
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {stats.map((s, i) => (
          <motion.button key={s.label} onClick={() => go(s.to)} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} whileHover={{ y: -3 }}
            className="glass group rounded-2xl p-4 text-left">
            <div className="flex items-center justify-between text-xs text-mute">{s.label}<s.icon size={16} className={cn(s.c, "transition-transform group-hover:scale-125")} /></div>
            <CountUp value={s.v} className={cn("mt-1 block font-display text-4xl font-bold", s.c)} />
          </motion.button>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">Hottest accounts</h2>
            <button onClick={() => go("accounts")} className="flex items-center gap-1 text-xs text-mute hover:text-zinc-100">All <ArrowRight size={13} /></button>
          </div>
          {top.length === 0 ? <p className="py-8 text-center text-sm text-mute">No tier A or B accounts yet. Import accounts or loosen scoring.</p> : (
            <div className="space-y-3">
              {top.map((s, i) => (
                <motion.div key={s.account.id} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 + i * 0.05 }} className="flex items-center gap-3">
                  <TierBadge tier={s.tier} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate font-semibold">{s.account.name}</span>
                      <span className="font-mono text-sm text-zinc-300">{s.blend ?? s.score}</span>
                    </div>
                    <ScoreBar score={s.blend ?? s.score} />
                    <div className="mt-1 truncate text-[11px] text-mute">{s.why.slice(0, 3).join(" · ")}</div>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </Card>

        <div className="space-y-6">
          <Card>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">Get cooking</h2>
              <span className="text-xs text-mute">{done}/{steps.length}</span>
            </div>
            <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-ink-3">
              <motion.div initial={{ width: 0 }} animate={{ width: `${(done / steps.length) * 100}%` }} className="h-full bg-gradient-to-r from-rind to-rind-2" />
            </div>
            <ul className="space-y-1">
              {steps.map((s) => (
                <li key={s.label}>
                  <button onClick={() => go(s.to)} className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-ink-3">
                    <span className={cn("grid h-5 w-5 place-items-center rounded-full border", s.done ? "border-rind bg-rind text-white" : "border-line")}>{s.done && <Check size={12} strokeWidth={3} />}</span>
                    <span className={cn(s.done && "text-mute line-through")}>{s.label}</span>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
          <Card>
            <h2 className="mb-2 font-display text-lg font-bold">Tier mix</h2>
            {tiers.length === 0 ? <p className="text-sm text-mute">Nothing scored yet.</p> : (
              <div className="h-40">
                <ResponsiveContainer>
                  <BarChart data={tiers} margin={{ left: -24, right: 4, top: 4, bottom: 0 }}>
                    <XAxis dataKey="t" stroke="#8a849c" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke="#8a849c" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                    <Tooltip cursor={{ fill: "rgba(127,127,127,0.08)" }} contentStyle={{ background: "var(--ink-2)", border: "1px solid var(--line)", color: "var(--fg)", borderRadius: 12, fontSize: 12 }} />
                    <Bar dataKey="n" name="Accounts" radius={[6, 6, 0, 0]} animationDuration={900}>
                      {tiers.map((x) => <Cell key={x.t} fill={TIER_COLORS[x.t]} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>
        </div>
      </div>

      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <Card>
          <h2 className="mb-3 font-display text-lg font-bold">Latest signals</h2>
          {ws.events.length === 0 ? <p className="text-sm text-mute">Take a snapshot in Signals, then again after the next enrich. Changes show up here.</p> : (
            <ul className="space-y-2 text-sm">{ws.events.slice(0, 6).map((e, i) => <li key={i} className="flex gap-2"><Radar size={15} className="mt-0.5 shrink-0 text-peach" /><span><b>{e.accountName}</b> <span className="text-mute">{e.detail}</span></span></li>)}</ul>
          )}
        </Card>
        <Card>
          <h2 className="mb-3 flex items-center gap-2 font-display text-lg font-bold"><ShieldCheck size={18} className="text-rind" /> Privacy status</h2>
          <ul className="space-y-1.5 text-sm text-zinc-300">
            <li>🔒 Vault encrypted with AES-256-GCM</li>
            <li>🤖 AI: <b>{ws.ai.kind === "none" ? "off (rules only)" : ws.ai.kind}</b>{ws.piiShield && ws.ai.kind !== "none" ? " · PII shield on" : ""}</li>
            <li>🌐 Data sources on: <b>{ws.sources.length || "none"}</b></li>
            <li>⏱️ Auto-lock after <b>{ws.autoLockMin} min</b> idle</li>
          </ul>
        </Card>
      </div>
    </div>
  );
}
