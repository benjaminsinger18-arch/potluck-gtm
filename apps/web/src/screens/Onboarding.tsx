import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Check, ChevronDown, FileText } from "lucide-react";
import { PACKS, fieldOf, getPack } from "@potluck/core";
import { PRESETS } from "@potluck/ai";
import { Logo } from "@/components/Logo";
import { useWs } from "@/lib/store";
import { go } from "@/lib/router";
import { cn, today } from "@/lib/utils";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";
import { Field, InfoLink, Input, Select, Switch, Textarea, onRadioKeys, radioTabIndex } from "@/components/ui";
import { hintsFor } from "@/lib/hints";
import { PlanBox } from "@/components/PlanBox";

const STEPS = [
  { id: "pack", label: "Field", title: "Pick your field" },
  { id: "sell", label: "Product", title: "What do you sell?" },
  { id: "buy", label: "Buyer", title: "Who buys?" },
  { id: "ai", label: "AI", title: "Pick an AI" },
  { id: "you", label: "You", title: "Last bit" },
] as const;

/** Optional fields, folded away so each step shows 2–3 inputs. */
function More({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="md:col-span-2">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="inline-flex items-center gap-1 text-sm font-medium text-mute hover:text-zinc-100">
        <ChevronDown size={15} className={cn("transition-transform", open && "rotate-180")} /> {open ? "Less" : "More"}
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="grid gap-4 pt-4 md:grid-cols-2">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** The step survives a reload mid-setup (per tab). */
const STEP_KEY = "potluck-setup-step";
function savedStep() {
  try { const n = Number(sessionStorage.getItem(STEP_KEY)); return Number.isInteger(n) && n > 0 && n < STEPS.length ? n : 0; } catch { return 0; }
}

/** A pack's own data sources ("website" is per-company, never a default). */
const packSources = (id: string) => getPack(id).sources.filter((s) => s !== "website");
const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

function Pick({ on, onClick, children, className, tabIndex }: { on: boolean; onClick: () => void; children: ReactNode; className?: string; tabIndex?: number }) {
  return (
    <button type="button" role="radio" aria-checked={on} onClick={onClick} tabIndex={tabIndex}
      className={cn("relative flex items-center gap-3 rounded-xl border bg-ink-2 px-4 py-3 text-left transition-colors",
        on ? "border-rind ring-1 ring-rind" : "border-line hover:border-zinc-600", className)}>
      {children}
      <span className={cn("ml-auto grid h-5 w-5 shrink-0 place-items-center rounded-full border transition-colors", on ? "border-rind bg-rind text-white" : "border-line")}>
        {on && <Check size={12} strokeWidth={3} />}
      </span>
    </button>
  );
}

export function Onboarding() {
  const { ws, update } = useWs();
  const reduce = useReducedMotion();
  const [step, setStep] = useState(savedStep);
  const [dir, setDir] = useState(1);
  const [planning, setPlanning] = useState(false);
  /** Set once the person picks a field, so a playbook never overrides it. */
  const chose = useRef(false);
  const planTop = useRef<HTMLDivElement>(null);
  useEffect(() => { if (planning) planTop.current?.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" }); }, [planning, reduce]);
  const top = useRef<HTMLDivElement>(null);
  const last = step === STEPS.length - 1;
  const jump = (to: number) => { const n = Math.max(0, Math.min(STEPS.length - 1, to)); setDir(n >= step ? 1 : -1); setStep(n); };
  const setIcp = (k: string, v: string) => update((w) => ({ ...w, icp: { ...w.icp, [k]: v } }));
  const setProfile = (k: keyof typeof ws.profile, v: string | boolean) => update((w) => ({ ...w, profile: { ...w.profile, [k]: v } }));

  useEffect(() => { try { sessionStorage.setItem(STEP_KEY, String(step)); } catch { /* storage off */ } }, [step]);
  useEffect(() => { top.current?.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" }); }, [step, reduce]);

  const pickPack = (id: string) => {
    if (id === ws.packId) return; // re-picking the same pack shouldn't wipe tuned ranking and templates
    const p = getPack(id);
    update((w) => ({ ...w, packId: id, config: structuredClone(p.scoring), templates: structuredClone(p.templates), sequence: structuredClone(p.sequence), lookalike: { ...w.lookalike, defs: structuredClone(p.lookalike) },
      // Follow the pack, unless the user changed the old pack's sources by hand.
      sources: !w.sources.length || sameSet(w.sources, packSources(w.packId)) ? packSources(id) : w.sources }));
  };

  // A playbook answers the questions, so the rest of the setup is skipped.
  const planned = () => {
    try { sessionStorage.removeItem(STEP_KEY); } catch { /* storage off */ }
    update((w) => ({ ...w, sources: w.sources.length ? w.sources : packSources(w.packId) }));
    go("dashboard");
  };

  const finish = () => {
    try { sessionStorage.removeItem(STEP_KEY); } catch { /* storage off */ }
    update((w) => ({
      ...w, onboarded: true,
      // First run on the pre-picked pack: pickPack never ran, so turn on that pack's sources here.
      sources: !w.onboarded && !w.sources.length ? packSources(w.packId) : w.sources,
      log: [...w.log, { at: today(), kind: "decision", text: `Workspace set up with the "${getPack(w.packId).name}" pack` }],
    }));
    go("dashboard");
  };

  const h = hintsFor(ws.packId);
  const body: Record<(typeof STEPS)[number]["id"], ReactNode> = {
    pack: (
      <div className="space-y-6">
        <p>Sets your ranking and examples.</p>
        {([["you", "What you are"], ["sell", "Or who you sell to"]] as const).map(([g, title]) => {
          const packs = PACKS.filter((p) => (p.group ?? "you") === g);
          if (!packs.length) return null;
          return (
            <section key={g}>
              <h2 className="mb-2 text-sm font-medium text-mute">{title}</h2>
              <div role="radiogroup" aria-label={title} onKeyDown={onRadioKeys} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {packs.map((p, i) => (
                  <Pick key={p.id} on={ws.packId === p.id} onClick={() => { chose.current = true; pickPack(p.id); }} tabIndex={radioTabIndex(ws.packId === p.id, i, packs.some((x) => x.id === ws.packId))}>
                    <span className="font-display font-bold">{p.name}</span>
                  </Pick>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    ),
    sell: (
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Company">{(id) => <Input id={id} value={ws.profile.company} onChange={(e) => setProfile("company", e.target.value)} placeholder={h.company} autoComplete="organization" />}</Field>
        <Field label="Product">{(id) => <Input id={id} value={ws.profile.product} onChange={(e) => setProfile("product", e.target.value)} placeholder={h.product} />}</Field>
        <Field label="What it does" className="md:col-span-2">{(id) => <Input id={id} value={ws.profile.valueProp} onChange={(e) => setProfile("valueProp", e.target.value)} placeholder={h.valueProp} />}</Field>
        <More>
          <Field label="Problem it solves" className="md:col-span-2">{(id) => <Textarea id={id} value={ws.icp.pain ?? ""} onChange={(e) => setIcp("pain", e.target.value)} placeholder={h.pain} />}</Field>
        </More>
      </div>
    ),
    buy: (
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Buyer">{(id) => <Input id={id} value={ws.icp.buyer ?? ""} onChange={(e) => setIcp("buyer", e.target.value)} placeholder={h.buyer} />}</Field>
        <Field label="Company size">{(id) => <Input id={id} value={ws.icp.size ?? ""} onChange={(e) => setIcp("size", e.target.value)} placeholder={h.size} />}</Field>
        <Field label="Buys now when" className="md:col-span-2">{(id) => <Input id={id} value={ws.icp.triggers ?? ""} onChange={(e) => setIcp("triggers", e.target.value)} placeholder={h.triggers} />}</Field>
        <More>
          <Field label="Daily user">{(id) => <Input id={id} value={ws.icp.user ?? ""} onChange={(e) => setIcp("user", e.target.value)} placeholder={h.user} />}</Field>
          <Field label="Regions">{(id) => <Input id={id} value={ws.icp.regions ?? ""} onChange={(e) => setIcp("regions", e.target.value)} placeholder={h.regions} />}</Field>
          <Field label="Bad fit" className="md:col-span-2">{(id) => <Input id={id} value={ws.icp.disqualifiers ?? ""} onChange={(e) => setIcp("disqualifiers", e.target.value)} placeholder={h.disqualifiers} />}</Field>
        </More>
      </div>
    ),
    ai: (
      <div role="radiogroup" aria-label="AI" onKeyDown={onRadioKeys} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {PRESETS.map((p, i) => (
          <Pick key={p.kind} on={ws.ai.kind === p.kind} tabIndex={radioTabIndex(ws.ai.kind === p.kind, i, PRESETS.some((x) => x.kind === ws.ai.kind))} onClick={() => update((w) => ({ ...w, ai: { kind: p.kind, model: p.defaultModel } }))}>
            <Logo id={p.kind} size={22} />
            <span className="min-w-0 flex-1">
              <span className="block font-display font-bold">{p.label}</span>
              <span className={cn("text-xs", p.local || p.free ? "text-rind" : "text-mute")}>{p.local ? "Private" : p.free ? "Free key" : "Your key"}</span>
            </span>
          </Pick>
        ))}
      </div>
    ),
    you: (
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Your name">{(id) => <Input id={id} value={ws.profile.senderName} onChange={(e) => setProfile("senderName", e.target.value)} placeholder="Sam Rivera" autoComplete="name" />}</Field>
        <Field label="Postal address" hint="US law wants one in every sales email.">{(id) => <Input id={id} value={ws.profile.postalAddress} onChange={(e) => setProfile("postalAddress", e.target.value)} placeholder="1 Main St, Springfield, IL 62701" autoComplete="street-address" />}</Field>
        <More>
          <Field label="Opt-out line" className="md:col-span-2">{(id) => <Input id={id} value={ws.profile.optOutLine} onChange={(e) => setProfile("optOutLine", e.target.value)} placeholder="Not relevant? Reply 'no' and I won't follow up." />}</Field>
          <label className="flex items-center justify-between gap-4 rounded-xl bg-ink-3/60 px-4 py-3 md:col-span-2">
            <span className="text-sm font-medium">I email the EU or UK</span>
            <Switch on={ws.profile.euWarning} onChange={(v) => setProfile("euWarning", v)} label="I email the EU or UK" />
          </label>
        </More>
      </div>
    ),
  };

  const s = STEPS[step]!;

  return (
    <div ref={top} className="mx-auto max-w-3xl scroll-mt-20">
      <div className="band bleed -mt-5 mb-7 pt-6 pb-7 md:-mt-7 md:pt-8">
      <ol className="mb-8 flex gap-1.5" aria-label="Setup steps">
        {STEPS.map((x, i) => (
          <li key={x.id} className="flex-1">
            <button type="button" onClick={() => jump(i)} aria-current={i === step ? "step" : undefined} className="tap group w-full text-left">
              <span className="block h-1 overflow-hidden rounded-full bg-ink-3">
                <motion.span className="block h-full bg-rind" initial={false} animate={{ width: i <= step ? "100%" : "0%" }} transition={{ type: "spring", stiffness: 220, damping: 30 }} />
              </span>
              <span className={cn("sr-only text-xs sm:not-sr-only sm:mt-1.5 sm:block", i === step ? "font-semibold text-zinc-100" : "text-zinc-500 group-hover:text-zinc-100")}>{x.label}</span>
            </button>
          </li>
        ))}
      </ol>

      <h1 className="flex items-center gap-1.5 font-display text-4xl font-extrabold tracking-tight md:text-5xl">{s.title}<InfoLink doc="setup" label="Setup" className="mt-1" /></h1>
      {step === 0 && <button type="button" onClick={() => setPlanning(!planning)} aria-expanded={planning} className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-rind hover:underline"><FileText size={15} /> {planning ? "Answer questions instead" : "Have a playbook? Skip the questions"}</button>}
      </div>

      <div className="min-h-[260px]">
        <AnimatePresence mode="wait" custom={dir} initial={false}>
          <motion.div key={s.id} initial={{ opacity: 0, x: dir * 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: dir * -24 }} transition={{ type: "spring", stiffness: 300, damping: 30 }}>
            {step === 0 && planning ? (
              <div ref={planTop} className="scroll-mt-20">
                <Field label="You sell to" className="mb-5 max-w-sm">{(id) => (
                  <Select id={id} value={ws.packId} onChange={(e) => { chose.current = true; pickPack(e.target.value); }}>
                    {([["sell", "Industries"], ["you", "You are"]] as const).map(([g, title]) => <optgroup key={g} label={title}>{PACKS.filter((p) => (p.group ?? "you") === g).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>)}
                  </Select>
                )}</Field>
                <PlanBox start="have" onUsed={planned} onRead={(p) => { const id = fieldOf(p); if (id && !chose.current && ws.packId === PACKS[0]!.id) pickPack(id); }} />
              </div>
            ) : body[s.id]}
          </motion.div>
        </AnimatePresence>
      </div>

      <div className={cn("sticky bottom-0 z-20 -mx-4 mt-8 flex items-center justify-between gap-3 border-t border-line bg-ink px-4 py-3 md:mx-0 md:px-0", step === 0 && planning && "hidden")}>
        {step > 0
          ? <button type="button" onClick={() => jump(step - 1)} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-2 text-sm font-medium text-mute hover:text-zinc-100"><ArrowLeft size={16} /> Back</button>
          : <span />}
        {last
          ? <ShimmerButton size="lg" onClick={finish}>Start <ArrowRight size={18} /></ShimmerButton>
          : <span className="flex items-center gap-2">
              <button type="button" onClick={finish} title="You can fill this in later, in Settings" className="tap rounded-lg px-3 py-2 text-sm font-medium text-mute hover:text-zinc-100">Skip setup</button>
              <ShimmerButton size="lg" onClick={() => jump(step + 1)}>Next <ArrowRight size={18} /></ShimmerButton>
            </span>}
      </div>
    </div>
  );
}
