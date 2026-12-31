import { demo as demoState } from "@/lib/vault";
import { toast } from "@/components/watermelon/toast";
import { applyBrand } from "@/lib/brand";
import { ContactRunner } from "@/components/ContactRunner";
import { PhotoAsk } from "@/components/PhotoAsk";
import { SentAsk } from "@/components/SentAsk";
import { WebRunner } from "@/components/WebRunner";
import { WhoAsk } from "@/components/WhoAsk";
import { ReachHost } from "@/components/ReachDialog";
import { SETTINGS_SECTION } from "@/lib/openOn";
import { AnimatePresence, motion } from "motion/react";
import { Suspense, lazy, useEffect, useMemo, useRef, useState, type ReactNode, useId } from "react";
import {
  LayoutDashboard, UserRoundCheck, Building2, Target, SlidersHorizontal, Sparkles, Radar, PenLine, BookOpen, Settings, Lock, Search,
  ShieldCheck, Wand2, Download, Menu, X, Compass, FileText, PieChart, MapPin,
} from "lucide-react";
import { FaGithub as Github } from "react-icons/fa";
import { useWs } from "@/lib/store";
import { HUBS, hubOf, useRoute, go, type Route } from "@/lib/router";
import { onEgress, type EgressEvent } from "@/lib/egress";
import { openOnCompanies } from "@/lib/openOn";
import { REPO_URL, VERSION } from "@/lib/meta";
import { Tour, startTour } from "@/components/Tour";
import { Broken } from "@/components/Broken";
import { cn } from "@/lib/utils";
import { CommandPalette, type CommandItem } from "@/components/watermelon/command-search";
import { IconButton, Kbd, modKey, useFocusTrap } from "@/components/ui";
import { PotMark } from "./PotOfGold";
import { Dashboard } from "./Dashboard";
import { Onboarding } from "./Onboarding";

// Each screen loads by itself, so the first page is quick. The rest follow while you read it.
const parts = {
  market: () => import("./Market"), find: () => import("./Find"), accounts: () => import("./Accounts"), scoring: () => import("./Scoring"), lookalike: () => import("./Lookalike"),
  signals: () => import("./Signals"), drafts: () => import("./Drafts"), playbook: () => import("./Playbook"), makers: () => import("./Makers"), settings: () => import("./Settings"), guide: () => import("./Guide"),
};
const Market = lazy(() => parts.market().then((m) => ({ default: m.Market }))), Find = lazy(() => parts.find().then((m) => ({ default: m.Find })));
const Accounts = lazy(() => parts.accounts().then((m) => ({ default: m.Accounts }))), Scoring = lazy(() => parts.scoring().then((m) => ({ default: m.Scoring })));
const Lookalike = lazy(() => parts.lookalike().then((m) => ({ default: m.Lookalike }))), Signals = lazy(() => parts.signals().then((m) => ({ default: m.Signals })));
const Drafts = lazy(() => parts.drafts().then((m) => ({ default: m.Drafts }))), Playbook = lazy(() => parts.playbook().then((m) => ({ default: m.Playbook })));
const Guide = lazy(() => parts.guide().then((m) => ({ default: m.Guide })));
const Makers = lazy(() => parts.makers().then((m) => ({ default: m.Makers })));
const SettingsScreen = lazy(() => parts.settings().then((m) => ({ default: m.SettingsScreen })));

type Icon = typeof LayoutDashboard;
const ICONS: Record<Route, Icon> = { dashboard: LayoutDashboard, find: MapPin, market: PieChart, lookalike: Sparkles, prospects: Target, accounts: Building2, signals: Radar, makers: UserRoundCheck, drafts: PenLine, settings: Settings, playbook: BookOpen, scoring: SlidersHorizontal, guide: FileText, onboarding: Wand2 };
const PAGES = HUBS.flatMap((h) => h.pages);

const SCREENS: Record<Route, () => ReactNode> = {
  dashboard: () => <Dashboard />, market: () => <Market />, find: () => <Find />, prospects: () => <Accounts key="prospects" prospects />, accounts: () => <Accounts key="accounts" />, scoring: () => <Scoring />, lookalike: () => <Lookalike />,
  signals: () => <Signals />, makers: () => <Makers />, drafts: () => <Drafts />, playbook: () => <Playbook />, settings: () => <SettingsScreen />, guide: () => <Guide />, onboarding: () => <Onboarding />,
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
      <span>{ev.length}{ev.length >= 500 && "+"} {ev.length === 1 ? "lookup" : "lookups"}</span>
      {blocked > 0 && <span className="text-flesh">{blocked} blocked</span>}
    </button>
  );
}

function Brand({ small }: { small?: boolean }) {
  return (
    <button type="button" onClick={() => go("dashboard")} className="flex items-center gap-2 rounded-lg" aria-label="Potluck home">
      <PotMark className={small ? "h-7 w-8" : "h-8 w-9"} />
      <span className={cn("font-brand font-bold tracking-tight", small ? "text-xl" : "text-[22px]")}>potluck<span className="text-peach">.</span></span>
    </button>
  );
}

/** Opens a menu item. Prospects opens on Companies while that is where your companies are. */
function useOpenHub() {
  const { ws } = useWs();
  return (id: (typeof HUBS)[number]["id"]) => go(id === "prospects" && ws.accounts.length && !ws.accounts.some((a) => a.prospect) ? "accounts" : id);
}

function Nav({ active, onPick }: { active: Route; onPick?: () => void }) {
  const id = useId(), hub = hubOf(active), open = useOpenHub();
  return (
    <nav aria-label="Main">
      <ul className="flex flex-col gap-1.5">
        {HUBS.map((h) => {
          const on = hub === h, Icon = ICONS[h.id];
          return (
            <li key={h.id}>
              <button type="button" data-nav={h.id} aria-current={on ? (active === h.id ? "page" : "true") : undefined} onClick={() => { open(h.id); onPick?.(); }}
                className={cn("relative isolate flex w-full items-center gap-3 rounded-lg px-3 py-2 text-[15px] font-medium transition-colors",
                  on ? "text-zinc-100" : "text-zinc-400 hover:bg-ink-3 hover:text-zinc-100")}>
                {on && <motion.span layoutId={id} className="absolute inset-0 -z-10 rounded-lg bg-ink-3 shadow-[inset_3px_0_0_var(--rind)]" transition={{ type: "spring", stiffness: 480, damping: 38 }} aria-hidden />}
                <Icon size={18} className={cn("shrink-0", on && "text-rind")} />
                <span className="min-w-0 text-left leading-tight">{h.label}{h.pages.length > 1 && <span className="mt-0.5 block text-xs font-normal text-mute" aria-hidden>{h.pages.slice(1).map((p, i) => <span key={p.id}>{i > 0 && ", "}<span className={cn(active === p.id && "font-semibold text-rind")}>{p.label}</span></span>)}</span>}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** The other pages of the menu item you are in, as tabs above the page title. */
function PageTabs({ active }: { active: Route }) {
  const id = useId(), hub = hubOf(active);
  const row = useRef<HTMLUListElement>(null);
  // On a phone the tabs run off the side: bring the open one into view.
  useEffect(() => { const ul = row.current, on = ul?.querySelector<HTMLElement>("[aria-current]"); if (ul && on) ul.scrollLeft = on.offsetLeft - (ul.clientWidth - on.offsetWidth) / 2; }, [active]);
  if (!hub || hub.pages.length < 2) return null;
  return (
    <nav aria-label={`${hub.label} pages`} className="page-tabs bleed plain -mt-5 border-b border-line pt-3 pb-3 md:-mt-7">
      <ul ref={row} className="relative flex gap-1 max-sm:gap-0 overflow-x-auto [scrollbar-width:none]">
        {hub.pages.map((p) => {
          const on = active === p.id, Icon = ICONS[p.id];
          return (
            <li key={p.id}>
              <button type="button" data-nav={p.id} aria-current={on ? "page" : undefined} onClick={() => go(p.id)}
                className={cn("relative isolate inline-flex items-center gap-2 rounded-lg px-3.5 whitespace-nowrap max-sm:px-3 max-sm:gap-1.5 py-1.5 text-sm font-medium -outline-offset-2 transition-colors", on ? "text-zinc-100" : "text-mute hover:text-zinc-100")}>
                {on && <motion.span layoutId={id} className="absolute inset-0 -z-10 rounded-lg bg-ink-3" transition={{ type: "spring", stiffness: 480, damping: 38 }} aria-hidden />}
                <Icon size={15} aria-hidden /> {p.label}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** The same five, under your thumb on a phone. */
function BottomBar({ active }: { active: Route }) {
  const hub = hubOf(active), open = useOpenHub();
  return (
    <nav aria-label="Main, bottom" className="band edge-top relative z-30 shrink-0 pb-[env(safe-area-inset-bottom)] lg:hidden">
      <ul className="grid grid-cols-5">
        {HUBS.map((h) => {
          const on = hub === h, Icon = ICONS[h.id];
          return (
            <li key={h.id}>
              <button type="button" aria-current={on ? "page" : undefined} onClick={() => open(h.id)} className={cn("flex w-full flex-col items-center gap-1 pt-2.5 pb-2 text-[11px] font-medium -outline-offset-2", on ? "text-rind" : "text-mute")}>
                <Icon size={20} aria-hidden /> {h.label}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

const openStyle = () => { try { sessionStorage.setItem(SETTINGS_SECTION, "style"); } catch { /* storage off */ } go("settings"); };

function Side({ active, onPick, onLock, saving }: { active: Route; onPick?: () => void; onLock: () => void; saving: boolean }) {
  const { ws, demo } = useWs();
  return (
    <div className="relative isolate h-full overflow-hidden rounded-[inherit]">
    <div className="flex h-full flex-col gap-6 overflow-y-auto px-4 py-6">
      <div className="px-2"><Brand />
        {(ws.brand.logo || (ws.brand.color && ws.profile.company)) && <button type="button" onClick={() => { openStyle(); onPick?.(); }} title="Your style" className="mt-3 flex w-full items-center gap-2.5 rounded-lg bg-ink-2 px-2.5 py-2 text-left text-sm font-semibold hover:bg-ink-3">
          {ws.brand.logo && <img src={ws.brand.logo} alt="" className="size-7 shrink-0 rounded-md bg-white object-contain p-0.5" />}<span className="truncate">{ws.profile.company || "Your company"}</span></button>}</div>
      <button type="button" onClick={() => { onPick?.(); window.dispatchEvent(new Event("potluck:palette")); }}
        className="flex items-center gap-2 rounded-lg border border-line px-3 py-1.5 text-sm text-mute transition-colors hover:text-zinc-100">
        <Search size={15} /> <span className="flex-1 text-left">Search</span> <Kbd>{modKey}K</Kbd>
      </button>
      <Nav active={active} onPick={onPick} />
      <div className="mt-auto flex flex-col gap-1 border-t border-line pt-3">
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => { onPick?.(); startTour(); }} className="inline-flex flex-1 items-center gap-2 rounded-lg px-3 py-1.5 text-sm text-zinc-400 transition-colors hover:bg-ink-3 hover:text-zinc-100"><Compass size={15} /> Tour</button>
          <button type="button" aria-current={active === "guide" ? "page" : undefined} onClick={() => { onPick?.(); go("guide"); }} className="inline-flex flex-1 items-center gap-2 rounded-lg px-3 py-1.5 text-sm text-zinc-400 transition-colors hover:bg-ink-3 hover:text-zinc-100"><FileText size={15} /> Guide</button>
        </div>
        <div className="flex items-center justify-between gap-1 pl-1">
          <EgressPulse />
          <IconButton label="Lock" onClick={onLock}><Lock size={15} /></IconButton>
        </div>
        <div className="flex items-center justify-between px-3 pt-1 text-[11px] text-zinc-500">
          <span className="inline-flex items-center gap-1.5"><ShieldCheck size={12} className="text-rind" /> {demo ? "Sample" : saving ? "Saving…" : "Private"}</span>
          <a href={REPO_URL} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 hover:text-zinc-100"><Github size={12} /> v{VERSION}</a>
        </div>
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
          <div className="absolute inset-0 bg-seed/35" onClick={onClose} />
          <motion.aside ref={box} id="mobile-menu" role="dialog" aria-modal="true" aria-label="Menu" tabIndex={-1}
            initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }} transition={{ type: "spring", stiffness: 340, damping: 34 }}
            className="band absolute inset-y-0 left-0 w-[min(17rem,85vw)] rounded-r-3xl outline-none">
            <IconButton label="Close menu" onClick={onClose} className="absolute top-4 right-3 z-10"><X size={18} /></IconButton>
            {children}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Shell() {
  const { ws, lockNow, saving, demo } = useWs();
  const [route] = useRoute();
  const [mobile, setMobile] = useState(false);
  const main = useRef<HTMLElement>(null);
  const firstRun = !ws.onboarded && route !== "settings";
  const r: Route = firstRun ? "onboarding" : route;

  // New screen starts at the top, and the mobile menu never outlives a navigation.
  // Fetched early, so a screen still opens after an update or without a connection.
  // One at a time and after a moment, so the screen you are looking at comes first.
  useEffect(() => {
    let gone = false;
    const t = setTimeout(async () => { for (const load of Object.values(parts)) { if (gone) return; await load().catch(() => {}); } }, 1200);
    return () => { gone = true; clearTimeout(t); };
  }, []);
  useEffect(() => { main.current?.scrollTo({ top: 0 }); setMobile(false); }, [r]);
  // Ask the browser not to clear this data when the disk runs low. Firefox would show a question, so it is left out there.
  const some = ws.accounts.length > 0;
  useEffect(() => { if (some && !/firefox/i.test(navigator.userAgent)) void navigator.storage?.persist?.().catch(() => false); }, [some]);
  // When what you pressed is gone (a search result, a link on the old page), the keyboard carries on from the new page.
  const was = useRef(r);
  useEffect(() => {
    if (was.current === r) return;
    was.current = r;
    const t = setTimeout(() => { if (!document.activeElement || document.activeElement === document.body) main.current?.focus({ preventScroll: true }); }, 350);
    return () => clearTimeout(t);
  }, [r]);
  useEffect(() => { applyBrand(ws.brand.paint ? ws.brand.color : ""); return () => applyBrand(""); }, [ws.brand.color, ws.brand.paint]);

  const commands: CommandItem[] = useMemo(() => [
    ...PAGES.map((p) => { const Icon = ICONS[p.id]; return { id: p.id, title: p.label, section: "Go to", icon: <Icon size={16} />, action: () => go(p.id) }; }),
    { id: "import", title: "Add companies", section: "Do", icon: <Download size={16} />, action: () => openOnCompanies("potluck:import") },
    { id: "enrich", title: "Find info", section: "Do", icon: <Radar size={16} />, action: () => openOnCompanies("potluck:enrich") },
    { id: "batch", title: "Write drafts", section: "Do", icon: <PenLine size={16} />, action: () => go("drafts") },
    { id: "tour", title: "Tour", section: "Help", icon: <Compass size={16} />, action: () => startTour() },
    { id: "guide", title: "Guide", section: "Help", icon: <FileText size={16} />, action: () => go("guide") },
    { id: "wizard", title: "Redo setup", section: "Help", icon: <Wand2 size={16} />, action: () => go("onboarding") },
    { id: "lock", title: "Lock", section: "Help", icon: <Lock size={16} />, action: () => lockNow() },
  ], [lockNow]);

  const label = r === "onboarding" ? "Setup" : r === "guide" ? "Guide" : PAGES.find((p) => p.id === r)?.label;

  return (
    <div className="flex h-full">
      {demo && <SampleLinks />}
      <ReachHost />
      <div className="fixed right-4 bottom-20 z-40 grid w-[min(22rem,calc(100vw-2rem))] gap-2 empty:hidden lg:bottom-4"><SentAsk /><WhoAsk /><PhotoAsk /></div>
      {!firstRun && <><ContactRunner /><WebRunner /></>}
      <Tour ready={ws.onboarded && r !== "onboarding"} quiet={demo} />
      {!firstRun && (
        <aside className="band hidden w-60 shrink-0 lg:block">
          <Side active={r} onLock={lockNow} saving={saving} />
        </aside>
      )}
      {!firstRun && (
        <MobileMenu open={mobile} onClose={() => setMobile(false)}>
          <Side active={r} onPick={() => setMobile(false)} onLock={lockNow} saving={saving} />
        </MobileMenu>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className={cn("band sticky top-0 z-30 flex items-center gap-2 border-b border-line px-3 py-2 md:px-6", !firstRun && "lg:hidden")}>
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
        {demo && (
          <div role="note" className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b border-line bg-ink-3 sm:gap-x-4 px-4 py-1.5 text-sm text-zinc-300">
            <span className="sm:hidden">Made-up sample, nothing saved.</span><span className="hidden sm:inline">All made up. Nothing is saved.</span>
            <button type="button" onClick={() => lockNow()} className="tap font-semibold text-rind hover:underline">{demoState.saved ? "Back to yours" : "Start your own"}</button>
          </div>
        )}
        <main ref={main} tabIndex={-1} className="relative isolate min-w-0 flex-1 !rounded-none !outline-none overflow-x-hidden overflow-y-auto">
          <div className="overflow-x-clip px-4 pt-5 pb-20 md:px-10 md:pt-7">
            {r !== "onboarding" && <div className="tabs-wrap mx-auto max-w-7xl 3xl:max-w-[100rem]"><PageTabs active={r} /></div>}
            <Broken key={r}><Suspense fallback={null}><div data-screen={r} className="mx-auto max-w-7xl 3xl:max-w-[100rem]">{SCREENS[r]()}</div></Suspense></Broken>
          </div>
        </main>
        {!firstRun && <BottomBar active={r} />}
      </div>
      <CommandPalette items={commands} />
    </div>
  );
}

/** Made-up people have no phone or profile. Say so instead of opening a page that finds nothing. */
function SampleLinks() {
  useEffect(() => {
    const f = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || !(a.hasAttribute("data-reach") || a.hostname.endsWith(".bank"))) return;
      e.preventDefault(); e.stopPropagation();
      toast("This one is made up.", "info");
    };
    for (const t of ["click", "auxclick"] as const) document.addEventListener(t, f, true);
    return () => { for (const t of ["click", "auxclick"] as const) document.removeEventListener(t, f, true); };
  }, []);
  return null;
}
