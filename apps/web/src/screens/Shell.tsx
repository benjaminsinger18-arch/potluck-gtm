import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  LayoutDashboard, Building2, Target, SlidersHorizontal, Sparkles, Radar, PenLine, BookOpen, Settings, Lock, Search,
  ShieldCheck, Wand2, Download, Menu, X, Compass, FileText, PieChart, MapPin,
} from "lucide-react";
import { FaGithub as Github } from "react-icons/fa";
import { useWs } from "@/lib/store";
import { useRoute, go, type Route } from "@/lib/router";
import { onEgress, type EgressEvent } from "@/lib/egress";
import { openOnCompanies } from "@/lib/openOn";
import { REPO_URL, VERSION, GUIDE_URL } from "@/lib/meta";
import { Tour, startTour } from "@/components/Tour";
import { cn } from "@/lib/utils";
import { GlassLens } from "@/components/liquid-glass/glass-lens";
import { CommandPalette, type CommandItem } from "@/components/watermelon/command-search";
import { IconButton, Kbd, modKey, useFocusTrap } from "@/components/ui";
import { PotOfGold } from "./PotOfGold";
import { Dashboard } from "./Dashboard";
import { Market } from "./Market";
import { Find } from "./Find";
import { Accounts } from "./Accounts";
import { Scoring } from "./Scoring";
import { Lookalike } from "./Lookalike";
import { Signals } from "./Signals";
import { Drafts } from "./Drafts";
import { Playbook } from "./Playbook";
import { SettingsScreen } from "./Settings";
import { Onboarding } from "./Onboarding";

type NavItem = { id: Route; label: string; icon: typeof LayoutDashboard };
const GROUPS: { label: string; items: NavItem[] }[] = [
  { label: "Work", items: [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "market", label: "Market", icon: PieChart },
    { id: "find", label: "Find", icon: MapPin },
    { id: "prospects", label: "Prospects", icon: Target },
    { id: "accounts", label: "Companies", icon: Building2 },
    { id: "drafts", label: "Drafts", icon: PenLine },
  ] },
  { label: "Tune", items: [
    { id: "scoring", label: "Ranking", icon: SlidersHorizontal },
    { id: "lookalike", label: "Similar", icon: Sparkles },
    { id: "signals", label: "Changes", icon: Radar },
  ] },
  { label: "Setup", items: [
    { id: "playbook", label: "Playbook", icon: BookOpen },
    { id: "settings", label: "Settings", icon: Settings },
  ] },
];
const NAV: NavItem[] = GROUPS.flatMap((g) => g.items);

const SCREENS: Record<Route, () => ReactNode> = {
  dashboard: () => <Dashboard />, market: () => <Market />, find: () => <Find />, prospects: () => <Accounts key="prospects" prospects />, accounts: () => <Accounts key="accounts" />, scoring: () => <Scoring />, lookalike: () => <Lookalike />,
  signals: () => <Signals />, drafts: () => <Drafts />, playbook: () => <Playbook />, settings: () => <SettingsScreen />, onboarding: () => <Onboarding />,
};

/** Live dot for outbound requests. Re-renders every second while something is recent, so the pulse stops on time. */
function EgressPulse() {
  const [ev, setEv] = useState<EgressEvent[]>([]);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => onEgress((e) => { setEv(e); setNow(Date.now()); }), []);
  const recent = ev.some((e) => now - e.at < 4000);
  useEffect(() => {
    if (!recent) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [recent]);
  const blocked = ev.filter((e) => e.status === "blocked").length;
  return (
    <button type="button" onClick={() => go("settings")} title="Activity log"
      className="inline-flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-mute transition-colors hover:bg-ink-3 hover:text-zinc-100">
      <span className="relative flex h-2 w-2">
        {recent && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-peach opacity-75" />}
        <span className={cn("relative inline-flex h-2 w-2 rounded-full", recent ? "bg-peach" : "bg-rind")} />
      </span>
      <span>{ev.length} sent</span>
      {blocked > 0 && <span className="text-flesh">{blocked} blocked</span>}
    </button>
  );
}

function Brand({ small }: { small?: boolean }) {
  return (
    <button type="button" onClick={() => go("dashboard")} className="flex items-center gap-2 rounded-lg" aria-label="Potluck home">
      <PotOfGold className={small ? "h-7 w-8" : "h-8 w-9"} />
      <span className={cn("font-display font-bold tracking-tight", small ? "text-xl" : "text-[22px]")}>potluck<span className="text-peach">.</span></span>
    </button>
  );
}

function Nav({ active, onPick }: { active: Route; onPick?: () => void }) {
  return (
    <nav aria-label="Main" data-glass-host="" className="relative isolate flex flex-col gap-5">
      <GlassLens value={active} orientation="vertical" />
      {GROUPS.map((g) => (
        <div key={g.label}>
          <div className="mb-1 px-3 text-xs font-medium text-zinc-500">{g.label}</div>
          <ul className="flex flex-col gap-0.5">
            {g.items.map((n) => {
              const on = active === n.id;
              return (
                <li key={n.id}>
                  <button type="button" data-nav={n.id} data-glass-option="" aria-current={on ? "page" : undefined} onClick={() => { go(n.id); onPick?.(); }}
                    className={cn("relative flex w-full items-center gap-3 rounded-full px-3 py-2 text-sm font-medium transition-colors",
                      on ? "text-seed" : "text-zinc-400 hover:bg-ink-3 hover:text-zinc-100")}>
                    {on && <span aria-hidden data-glass-highlight="" className="absolute inset-0 rounded-full bg-lime shadow-sm shadow-peach/20 [[data-glass-moving]_&]:opacity-0" />}
                    <n.icon size={17} strokeWidth={on ? 2.25 : 1.9} className="relative z-20 shrink-0" />
                    <span className="relative z-20">{n.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function Side({ active, onPick, onLock, saving }: { active: Route; onPick?: () => void; onLock: () => void; saving: boolean }) {
  return (
    <div className="flex h-full flex-col gap-5 overflow-y-auto px-3 py-4">
      <div className="px-2"><Brand /></div>
      <button type="button" onClick={() => { onPick?.(); window.dispatchEvent(new Event("potluck:palette")); }}
        className="flex items-center gap-2 rounded-full bg-seed/6 px-3 py-2 text-sm text-mute transition-colors hover:text-zinc-100 dark:bg-white/8">
        <Search size={15} /> <span className="flex-1 text-left">Search</span> <Kbd>{modKey}K</Kbd>
      </button>
      <Nav active={active} onPick={onPick} />
      <div className="mt-auto flex flex-col gap-1 border-t border-line pt-3">
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => { onPick?.(); startTour(); }} className="inline-flex flex-1 items-center gap-2 rounded-lg px-3 py-1.5 text-sm text-zinc-400 transition-colors hover:bg-ink-3 hover:text-zinc-100"><Compass size={15} /> Tour</button>
          <a href={GUIDE_URL} target="_blank" rel="noreferrer noopener" className="inline-flex flex-1 items-center gap-2 rounded-lg px-3 py-1.5 text-sm text-zinc-400 transition-colors hover:bg-ink-3 hover:text-zinc-100"><FileText size={15} /> Guide</a>
        </div>
        <div className="flex items-center justify-between gap-1 pl-1">
          <EgressPulse />
          <IconButton label="Lock" onClick={onLock}><Lock size={15} /></IconButton>
        </div>
        <div className="flex items-center justify-between px-3 pt-1 text-[11px] text-zinc-500">
          <span className="inline-flex items-center gap-1.5"><ShieldCheck size={12} className="text-rind" /> {saving ? "Saving…" : "Private"}</span>
          <a href={REPO_URL} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 hover:text-zinc-100"><Github size={12} /> v{VERSION}</a>
        </div>
      </div>
    </div>
  );
}

function MobileMenu({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useFocusTrap(open, box, onClose);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-40 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-seed/35 backdrop-blur-[2px]" onClick={onClose} />
          <motion.aside ref={box} id="mobile-menu" role="dialog" aria-modal="true" aria-label="Menu" tabIndex={-1}
            initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }} transition={{ type: "spring", stiffness: 340, damping: 34 }}
            className="glass-pop absolute inset-y-0 left-0 w-[min(17rem,85vw)] rounded-r-3xl outline-none">
            <IconButton label="Close menu" onClick={onClose} className="absolute top-4 right-3 z-10"><X size={18} /></IconButton>
            {children}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Shell() {
  const { ws, lockNow, saving } = useWs();
  const [route] = useRoute();
  const [mobile, setMobile] = useState(false);
  const main = useRef<HTMLElement>(null);
  const firstRun = !ws.onboarded && route !== "settings";
  const r: Route = firstRun ? "onboarding" : route;

  // New screen starts at the top, and the mobile menu never outlives a navigation.
  useEffect(() => { main.current?.scrollTo({ top: 0 }); setMobile(false); }, [r]);

  const commands: CommandItem[] = useMemo(() => [
    ...NAV.map((n) => ({ id: n.id, title: n.label, section: "Go to", icon: <n.icon size={16} />, action: () => go(n.id) })),
    { id: "import", title: "Add companies", section: "Do", icon: <Download size={16} />, action: () => openOnCompanies("potluck:import") },
    { id: "enrich", title: "Find info", section: "Do", icon: <Radar size={16} />, action: () => openOnCompanies("potluck:enrich") },
    { id: "batch", title: "Write drafts", section: "Do", icon: <PenLine size={16} />, action: () => go("drafts") },
    { id: "tour", title: "Tour", section: "Help", icon: <Compass size={16} />, action: () => startTour() },
    { id: "wizard", title: "Redo setup", section: "Help", icon: <Wand2 size={16} />, action: () => go("onboarding") },
    { id: "lock", title: "Lock", section: "Help", icon: <Lock size={16} />, action: () => lockNow() },
  ], [lockNow]);

  const label = r === "onboarding" ? "Setup" : NAV.find((n) => n.id === r)?.label;

  return (
    <div className="flex h-full">
      <Tour ready={ws.onboarded && r !== "onboarding"} />
      {!firstRun && (
        <aside className="hidden w-63 shrink-0 p-3 pr-0 lg:block">
          <div className="glass h-full overflow-hidden rounded-3xl">
          <Side active={r} onLock={lockNow} saving={saving} />
          </div>
        </aside>
      )}
      {!firstRun && (
        <MobileMenu open={mobile} onClose={() => setMobile(false)}>
          <Side active={r} onPick={() => setMobile(false)} onLock={lockNow} saving={saving} />
        </MobileMenu>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className={cn("sticky top-0 z-30 flex items-center gap-2 border-b border-line bg-ink/70 px-3 py-2.5 backdrop-blur-lg md:px-6", !firstRun && "lg:hidden")}>
          {!firstRun && (
            <IconButton label="Menu" aria-expanded={mobile} aria-controls="mobile-menu" onClick={() => setMobile(true)}><Menu size={20} /></IconButton>
          )}
          <Brand small />
          <span className="truncate text-sm text-mute">{label}</span>
          <div className="ml-auto flex items-center gap-1">
            <IconButton label="Search" onClick={() => window.dispatchEvent(new Event("potluck:palette"))} className={cn(firstRun && "hidden")}><Search size={17} /></IconButton>
            <IconButton label="Lock" onClick={() => lockNow()}><Lock size={16} /></IconButton>
          </div>
        </header>
        <main ref={main} className="min-w-0 flex-1 overflow-y-auto px-4 pt-6 pb-16 md:px-8 md:pt-10">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={r} data-screen={r} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }} className="mx-auto max-w-6xl">
              {SCREENS[r]()}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
      <CommandPalette items={commands} />
    </div>
  );
}
