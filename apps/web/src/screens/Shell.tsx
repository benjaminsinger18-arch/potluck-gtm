import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  LayoutDashboard, Building2, SlidersHorizontal, Sparkles, Radar, PenLine, BookOpen, Settings, Lock, Search,
  ShieldCheck, Wand2, Download, Menu, X, Compass, FileText,
} from "lucide-react";
import { FaGithub as Github } from "react-icons/fa";
import { useWs } from "@/lib/store";
import { useRoute, go, type Route } from "@/lib/router";
import { onEgress, type EgressEvent } from "@/lib/egress";
import { REPO_URL, VERSION, GUIDE_URL } from "@/lib/meta";
import { Tour, startTour } from "@/components/Tour";
import { cn } from "@/lib/utils";
import { CommandPalette, type CommandItem } from "@/components/watermelon/command-search";
import { Kbd } from "@/components/ui";
import { PotOfGold } from "./PotOfGold";
import { Dashboard } from "./Dashboard";
import { Accounts } from "./Accounts";
import { Scoring } from "./Scoring";
import { Lookalike } from "./Lookalike";
import { Signals } from "./Signals";
import { Drafts } from "./Drafts";
import { Playbook } from "./Playbook";
import { SettingsScreen } from "./Settings";
import { Onboarding } from "./Onboarding";

const NAV: { id: Route; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "accounts", label: "Companies", icon: Building2 },
  { id: "scoring", label: "Ranking", icon: SlidersHorizontal },
  { id: "lookalike", label: "Similar", icon: Sparkles },
  { id: "signals", label: "Changes", icon: Radar },
  { id: "drafts", label: "Drafts", icon: PenLine },
  { id: "playbook", label: "Playbook", icon: BookOpen },
  { id: "settings", label: "Settings", icon: Settings },
];

const SCREENS: Record<Route, () => ReactNode> = {
  dashboard: () => <Dashboard />, accounts: () => <Accounts />, scoring: () => <Scoring />, lookalike: () => <Lookalike />,
  signals: () => <Signals />, drafts: () => <Drafts />, playbook: () => <Playbook />, settings: () => <SettingsScreen />, onboarding: () => <Onboarding />,
};

function EgressPulse() {
  const [ev, setEv] = useState<EgressEvent[]>([]);
  useEffect(() => onEgress(setEv), []);
  const recent = ev.filter((e) => Date.now() - e.at < 4000);
  const blocked = ev.filter((e) => e.status === "blocked").length;
  return (
    <button onClick={() => go("settings")} title="Activity log"
      className="flex items-center gap-2 rounded-full border border-line bg-ink-2 px-3 py-1.5 text-xs text-mute hover:text-zinc-100">
      <span className="relative flex h-2 w-2">
        {recent.length > 0 && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-peach opacity-75" />}
        <span className={cn("relative inline-flex h-2 w-2 rounded-full", recent.length ? "bg-peach" : "bg-rind")} />
      </span>
      <span className="hidden sm:inline">{ev.length} sent</span>
      {blocked > 0 && <span className="text-flesh">· {blocked} blocked</span>}
    </button>
  );
}

export function Shell() {
  const { ws, lockNow, saving } = useWs();
  const [route] = useRoute();
  const [mobile, setMobile] = useState(false);
  const r: Route = !ws.onboarded && route !== "settings" ? "onboarding" : route;

  const commands: CommandItem[] = useMemo(() => [
    ...NAV.map((n) => ({ id: n.id, title: `Go to ${n.label}`, section: "Navigate", icon: <n.icon size={16} />, action: () => go(n.id) })),
    { id: "import", title: "Add companies", section: "Actions", icon: <Download size={16} />, action: () => { go("accounts"); setTimeout(() => window.dispatchEvent(new Event("potluck:import")), 50); } },
    { id: "enrich", title: "Find info", section: "Actions", icon: <Radar size={16} />, action: () => { go("accounts"); setTimeout(() => window.dispatchEvent(new Event("potluck:enrich")), 50); } },
    { id: "batch", title: "Draft batch", section: "Actions", icon: <PenLine size={16} />, action: () => go("drafts") },
    { id: "tour", title: "Tour", section: "Actions", icon: <Compass size={16} />, action: () => startTour() },
    { id: "wizard", title: "Re-run setup", section: "Actions", icon: <Wand2 size={16} />, action: () => go("onboarding") },
    { id: "lock", title: "Lock now", section: "Privacy", icon: <Lock size={16} />, action: () => lockNow() },
  ], [lockNow]);

  const Nav = ({ onPick }: { onPick?: () => void }) => (
    <nav className="flex flex-col gap-1">
      {NAV.map((n) => {
        const on = r === n.id;
        return (
          <button key={n.id} onClick={() => { go(n.id); onPick?.(); }}
            className={cn("group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors", on ? "text-seed" : "text-mute hover:bg-ink-3 hover:text-zinc-100")}>
            {on && <motion.div layoutId="nav-active" transition={{ type: "spring", stiffness: 400, damping: 32 }}
              className="absolute inset-0 rounded-xl bg-lime" />}
            <n.icon size={18} className={cn("relative transition-transform group-hover:scale-110")} />
            <span className="relative">{n.label}</span>
          </button>
        );
      })}
    </nav>
  );

  const Side = ({ onPick }: { onPick?: () => void }) => (
    <div className="flex h-full flex-col gap-6 p-4">
      <button onClick={() => go("dashboard")} className="flex items-center gap-2.5 px-2">
        <PotOfGold className="h-9 w-10" />
        <span className="font-display text-2xl font-bold tracking-tight">potluck<span className="text-peach">.</span></span>
      </button>
      <button onClick={() => window.dispatchEvent(new Event("potluck:palette"))} className="flex items-center gap-2 rounded-xl border border-line bg-ink-2 px-3 py-2 text-sm text-mute hover:text-zinc-100">
        <Search size={15} /> <span className="flex-1 text-left">Search</span> <Kbd>⌘K</Kbd>
      </button>
      <Nav onPick={onPick} />
      <div className="mt-auto space-y-2">
        <div className="flex gap-2 px-1">
          <button onClick={() => { startTour(); onPick?.(); }} className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-line px-3 py-2 text-sm font-medium text-zinc-300 hover:border-rind hover:text-rind"><Compass size={15} /> Tour</button>
          <a href={GUIDE_URL} target="_blank" rel="noreferrer noopener" className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-line px-3 py-2 text-sm font-medium text-zinc-300 hover:border-rind hover:text-rind"><FileText size={15} /> Guide</a>
        </div>
        <div className="flex items-center justify-between rounded-xl px-3 py-2 text-[11px] text-mute">
          <span className="inline-flex items-center gap-1.5"><ShieldCheck size={13} className="text-rind" /> {saving ? "Saving…" : "Private"}</span>
          <a href={REPO_URL} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 hover:text-zinc-100"><Github size={13} /> v{VERSION}</a>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex h-full">
      <Tour ready={ws.onboarded && r !== "onboarding"} />
      <aside className="hidden w-64 shrink-0 border-r border-line bg-ink-2 lg:block"><Side /></aside>
      <AnimatePresence>
        {mobile && (
          <motion.div className="fixed inset-0 z-40 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-seed/30" onClick={() => setMobile(false)} />
            <motion.aside initial={{ x: -280 }} animate={{ x: 0 }} exit={{ x: -280 }} transition={{ type: "spring", stiffness: 300, damping: 30 }} className="absolute inset-y-0 left-0 w-64 border-r border-line bg-ink">
              <Side onPick={() => setMobile(false)} />
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-line/60 bg-ink/90 px-4 py-3 md:px-8">
          <button className="rounded-lg p-1.5 text-mute hover:text-zinc-100 lg:hidden" onClick={() => setMobile(true)} aria-label="Menu">{mobile ? <X size={20} /> : <Menu size={20} />}</button>
          <div className="text-sm text-mute"><span className="hidden sm:inline">{ws.profile.company || "Your workspace"} · </span><span className="text-zinc-300">{NAV.find((n) => n.id === r)?.label ?? "Setup"}</span></div>
          <div className="ml-auto flex items-center gap-2">
            <EgressPulse />
            <button onClick={() => lockNow()} className="flex items-center gap-1.5 rounded-full border border-line bg-ink-2 px-3 py-1.5 text-xs text-mute hover:border-flesh/40 hover:text-zinc-100" aria-label="Lock">
              <Lock size={13} /> <span className="hidden sm:inline">Lock</span>
            </button>
          </div>
        </header>
        <main className="min-w-0 flex-1 overflow-y-auto px-4 py-8 md:px-8">
          <AnimatePresence mode="wait">
            <motion.div key={r} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22 }} className="mx-auto max-w-6xl">
              {SCREENS[r]()}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
      <CommandPalette items={commands} />
    </div>
  );
}
