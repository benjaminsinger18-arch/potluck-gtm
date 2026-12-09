import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { ArrowLeft, ArrowRight, Check, Rocket } from "lucide-react";
import confetti from "canvas-confetti";
import { PACKS, getPack } from "@potluck/core";
import { PRESETS } from "@potluck/ai";
import { useWs } from "@/lib/store";
import { demoAccounts } from "@/lib/workspace";
import { go } from "@/lib/router";
import { cn, today } from "@/lib/utils";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";
import { Input, Label, Switch, Textarea } from "@/components/ui";

const STEPS = ["Industry", "What you sell", "Who buys", "AI", "Sender", "Go"];

export function Onboarding() {
  const { ws, update } = useWs();
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [demo, setDemo] = useState(ws.accounts.length === 0);
  const move = (d: number) => { setDir(d); setStep((s) => Math.max(0, Math.min(STEPS.length - 1, s + d))); };
  const setIcp = (k: string, v: string) => update((w) => ({ ...w, icp: { ...w.icp, [k]: v } }));
  const setProfile = (k: keyof typeof ws.profile, v: string | boolean) => update((w) => ({ ...w, profile: { ...w.profile, [k]: v } }));

  const pickPack = (id: string) => {
    const p = getPack(id);
    update((w) => ({ ...w, packId: id, config: structuredClone(p.scoring), templates: structuredClone(p.templates), sequence: structuredClone(p.sequence), lookalike: { ...w.lookalike, defs: structuredClone(p.lookalike) }, sources: w.sources.length ? w.sources : p.sources.filter((s) => s !== "website") }));
  };

  const finish = () => {
    update((w) => ({
      ...w, onboarded: true,
      accounts: demo && w.accounts.length === 0 ? demoAccounts() : w.accounts,
      log: [...w.log, { at: today(), kind: "decision", text: `Workspace set up with the "${getPack(w.packId).name}" pack` }, ...(demo ? [{ at: today(), kind: "note" as const, text: "Loaded fictional demo accounts (.example domains)" }] : [])],
    }));
    confetti({ particleCount: 160, spread: 90, origin: { y: 0.6 }, colors: ["#e8264b", "#12a866", "#e08a12", "#8bc34a", "#7c4ddf"] });
    go("dashboard");
  };

  const body = [
    <div key="0" className="space-y-8">
      {([["you", "Who are you?"], ["sell", "Or pick the industry you sell to"]] as const).map(([g, title]) => (
        <section key={g}>
          <h2 className="mb-3 font-display text-lg font-bold">{title}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {PACKS.filter((p) => (p.group ?? "you") === g).map((p) => (
              <motion.button key={p.id} whileTap={{ scale: 0.98 }} onClick={() => pickPack(p.id)}
                className={cn("glass relative rounded-2xl p-4 text-left transition", ws.packId === p.id ? "border-flesh ring-1 ring-flesh" : "hover:border-zinc-500")}>
                {ws.packId === p.id && <motion.span layoutId="pack-check" className="absolute top-3 right-3 grid h-6 w-6 place-items-center rounded-full bg-flesh text-white"><Check size={14} /></motion.span>}
                <div className="text-2xl">{p.emoji}</div>
                <div className="mt-1.5 font-display font-bold">{p.name}</div>
                <div className="text-sm text-mute">{p.blurb}</div>
              </motion.button>
            ))}
          </div>
        </section>
      ))}
    </div>,
    <div key="1" className="grid gap-4 md:grid-cols-2">
      <div><Label>Your company</Label><Input value={ws.profile.company} onChange={(e) => setProfile("company", e.target.value)} placeholder="Acme Inc." /></div>
      <div><Label>Product name</Label><Input value={ws.profile.product} onChange={(e) => setProfile("product", e.target.value)} placeholder="Acme Flow" /></div>
      <div className="md:col-span-2"><Label hint="finishes the sentence “[product] …”">Value in one line</Label><Input value={ws.profile.valueProp} onChange={(e) => setProfile("valueProp", e.target.value)} placeholder="cuts month-end close from 10 days to 3" /></div>
      <div className="md:col-span-2"><Label>What problem does it kill?</Label><Textarea value={ws.icp.pain ?? ""} onChange={(e) => setIcp("pain", e.target.value)} placeholder="Finance teams drowning in spreadsheets during close…" /></div>
    </div>,
    <div key="2" className="grid gap-4 md:grid-cols-2">
      <div><Label>Who signs the check?</Label><Input value={ws.icp.buyer ?? ""} onChange={(e) => setIcp("buyer", e.target.value)} placeholder="VP Finance, Controller" /></div>
      <div><Label>Who uses it daily?</Label><Input value={ws.icp.user ?? ""} onChange={(e) => setIcp("user", e.target.value)} placeholder="Accountants, FP&A" /></div>
      <div><Label>Company size sweet spot</Label><Input value={ws.icp.size ?? ""} onChange={(e) => setIcp("size", e.target.value)} placeholder="50–1000 employees" /></div>
      <div><Label>Regions</Label><Input value={ws.icp.regions ?? ""} onChange={(e) => setIcp("regions", e.target.value)} placeholder="US, Canada" /></div>
      <div className="md:col-span-2"><Label hint="hiring for X, just raised, new tool…">What makes someone buy now?</Label><Input value={ws.icp.triggers ?? ""} onChange={(e) => setIcp("triggers", e.target.value)} placeholder="Hiring a controller, switching ERP, new CFO" /></div>
      <div className="md:col-span-2"><Label>Who is a bad fit?</Label><Input value={ws.icp.disqualifiers ?? ""} onChange={(e) => setIcp("disqualifiers", e.target.value)} placeholder="Under 10 people, agencies, already on a competitor" /></div>
    </div>,
    <div key="3" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {PRESETS.filter((p) => ["none", "copy", "ollama", "anthropic", "openai", "gemini"].includes(p.kind)).map((p) => (
        <motion.button key={p.kind} whileHover={{ y: -3 }} onClick={() => update((w) => ({ ...w, ai: { kind: p.kind, model: p.defaultModel } }))}
          className={cn("glass relative rounded-2xl p-4 text-left transition", ws.ai.kind === p.kind ? "border-grape bg-grape/5 ring-1 ring-grape" : "hover:border-zinc-500")}>
          {ws.ai.kind === p.kind && <motion.span layoutId="ai-check" className="absolute -top-2.5 -right-2.5 grid h-6 w-6 place-items-center rounded-full bg-grape text-white"><Check size={14} /></motion.span>}
          <div className="flex items-center justify-between"><span className="font-display font-bold">{p.label}</span>{p.local ? <span className="rounded-full bg-rind/15 px-2 py-0.5 text-[10px] font-semibold text-rind">Private</span> : <span className="rounded-full bg-ink-3 px-2 py-0.5 text-[10px] font-semibold text-mute">Your key</span>}</div>
          <div className="mt-1 text-sm text-mute">{p.blurb}</div>
        </motion.button>
      ))}
      <p className="text-xs text-mute sm:col-span-2 lg:col-span-3">Keys and more providers (OpenRouter, Groq, Mistral, LM Studio, any OpenAI-compatible URL) live in Settings. You can switch any time.</p>
    </div>,
    <div key="4" className="grid gap-4 md:grid-cols-2">
      <div><Label>Your name</Label><Input value={ws.profile.senderName} onChange={(e) => setProfile("senderName", e.target.value)} placeholder="Sam Rivera" /></div>
      <div><Label hint="required by CAN-SPAM">Postal address</Label><Input value={ws.profile.postalAddress} onChange={(e) => setProfile("postalAddress", e.target.value)} placeholder="123 Main St, Austin, TX 78701" /></div>
      <div className="md:col-span-2"><Label>Opt-out line</Label><Input value={ws.profile.optOutLine} onChange={(e) => setProfile("optOutLine", e.target.value)} placeholder="Not relevant? Reply 'no' and I won't follow up." /></div>
      <div className="flex items-center justify-between gap-4 rounded-xl border border-line p-4 md:col-span-2">
        <div><div className="font-semibold">I email people in the EU or UK</div><div className="text-sm text-mute">Adds a lawful-basis check to every draft (GDPR / PECR).</div></div>
        <Switch on={ws.profile.euWarning} onChange={(v) => setProfile("euWarning", v)} label="EU recipients" />
      </div>
    </div>,
    <div key="5" className="space-y-4">
      <div className="flex items-center justify-between gap-4 rounded-xl border border-line p-4">
        <div><div className="font-semibold">Load 12 demo accounts</div><div className="text-sm text-mute">Fictional companies on .example domains, so you can play right away. Delete them any time.</div></div>
        <Switch on={demo} onChange={setDemo} label="Demo data" />
      </div>
      <ul className="space-y-2 text-sm text-zinc-300">
        {["Everything you entered is encrypted on this device.", "Nothing is sent anywhere until you turn on a data source or AI provider.", "Potluck drafts emails. It never sends them."].map((t) => (
          <li key={t} className="flex items-center gap-2"><Check size={16} className="text-rind" />{t}</li>
        ))}
      </ul>
    </div>,
  ];

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-8">
        <div className="mb-2 text-sm font-semibold text-flesh">Step {step + 1} of {STEPS.length}</div>
        <h1 className="font-display text-4xl font-bold tracking-tight">{["Pick your playbook", "What do you sell?", "Who buys it?", "Bring an AI (or don't)", "Who's sending?", "Ready"][step]}</h1>
        <div className="mt-5 flex gap-2">
          {STEPS.map((s, i) => (
            <button key={s} onClick={() => { setDir(i > step ? 1 : -1); setStep(i); }} className="group flex-1 text-left" aria-label={s}>
              <div className="h-1.5 overflow-hidden rounded-full bg-ink-3">
                <motion.div animate={{ width: i <= step ? "100%" : "0%" }} transition={{ type: "spring", stiffness: 200, damping: 30 }} className="h-full bg-gradient-to-r from-flesh to-peach" />
              </div>
              <div className={cn("mt-1.5 hidden text-xs sm:block", i === step ? "font-semibold text-zinc-100" : "text-mute group-hover:text-zinc-100")}>{s}</div>
            </button>
          ))}
        </div>
      </div>
      <div className="relative min-h-[320px]">
        <AnimatePresence mode="wait" custom={dir}>
          <motion.div key={step} custom={dir} initial={{ opacity: 0, x: dir * 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: dir * -40 }} transition={{ type: "spring", stiffness: 260, damping: 28 }}>
            {body[step]}
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="mt-8 flex items-center justify-between">
        <ShimmerButton variant="ghost" onClick={() => move(-1)} disabled={step === 0}><ArrowLeft size={16} /> Back</ShimmerButton>
        {step < STEPS.length - 1
          ? <ShimmerButton onClick={() => move(1)}>Next <ArrowRight size={16} /></ShimmerButton>
          : <ShimmerButton variant="rind" size="lg" onClick={finish}><Rocket size={18} /> Launch Potluck</ShimmerButton>}
      </div>
    </div>
  );
}
