import { useMemo, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Check, FileText, RefreshCw, Undo2, Upload, Wand2 } from "lucide-react";
import { honest, planFromText, planParts, readPlan, shield, toPlain, unshield, voiceText, type Plan, type PlanPart } from "@potluck/core";
import { asPlainPrompt, buildPlanPrompt, planPrompt, readJson } from "@potluck/ai";
import { runPrompt } from "@/lib/ai";
import { DOC_TYPES, readDoc } from "@/lib/sheet";
import { applyPlan, fieldsFor, rulesOf } from "@/lib/plan";
import { useWs } from "@/lib/store";
import type { Workspace } from "@/lib/workspace";
import { cn } from "@/lib/utils";
import { go } from "@/lib/router";
import { Card, Chip, Field, Input, Switch, Textarea } from "@/components/ui";
import { ChatApps } from "@/components/ChatApps";
import { FluidTabs } from "@/components/watermelon/fluid-tabs";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";
import { toast } from "@/components/watermelon/toast";

const NAME: Record<PlanPart, string> = { product: "Product", buyer: "Buyer", who: "Who to find", rank: "Ranking", email: "Email", linkedin: "LinkedIn", call: "Call script", follow: "Follow-ups", avoid: "Don't contact", todo: "To do" };
const ICP: Record<string, string> = { pain: "Problem", buyer: "Buyer", user: "User", size: "Size", regions: "Where", triggers: "Ready when", disqualifiers: "Bad fit" };

const Lines = ({ rows }: { rows: [string, string][] }) => <dl className="grid grid-cols-[5.5rem_1fr] gap-x-3 gap-y-1">{rows.map(([k, v]) => <div key={k} className="contents"><dt className="text-mute">{k}</dt><dd className="min-w-0 break-words">{v}</dd></div>)}</dl>;
const Text = ({ children }: { children: string }) => <div className="line-clamp-6 whitespace-pre-wrap">{toPlain(children)}</div>;

/** Bring your own playbook, or make one. Either way you check it, then it fills in the whole app. */
export function PlanBox({ start, onRead, onUsed }: { start?: "have" | "make"; onRead?: (p: Plan) => void; onUsed?: () => void }) {
  const { ws, update } = useWs();
  const [mode, setMode] = useState<string>(start ?? "have");
  const [text, setText] = useState("");
  const [sell, setSell] = useState([ws.profile.product, ws.profile.valueProp].filter(Boolean).join(" "));
  const [buyers, setBuyers] = useState([ws.icp.buyer, ws.icp.size].filter(Boolean).join(", "));
  const [best, setBest] = useState("");
  const [answer, setAnswer] = useState("");
  const [sent, setSent] = useState<Record<string, string> | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [plan, setPlan] = useState<Plan | null>(null);
  const [off, setOff] = useState<ReadonlySet<PlanPart>>(new Set());
  const [undo, setUndo] = useState<Workspace | null>(null);
  const [shown, setOpen] = useState(!!onUsed || !Object.entries(ws.icp).some(([k, v]) => v && k !== "summary"));
  const file = useRef<HTMLInputElement>(null);
  const hasAi = ws.ai.kind !== "none" && ws.ai.kind !== "copy", have = mode === "have", ready = have ? text.trim().length > 20 : sell.trim().length > 3;

  const fields = useMemo(() => fieldsFor(ws), [ws]);
  const pack = useMemo(() => (have ? planPrompt({ text, fields }) : buildPlanPrompt({ sell, buyers, best, tone: voiceText(ws.brand), now: { company: ws.profile.company, ...Object.fromEntries(Object.entries(ws.icp).filter(([k]) => k !== "summary")) }, fields })), [have, text, sell, buyers, best, ws, fields]);
  const handoff = useMemo(() => { const p = asPlainPrompt(pack); return ws.piiShield ? shield(p, {}) : { text: p, map: {} }; }, [pack, ws.piiShield]);

  const told = [sell, buyers, best, ws.profile.company, ws.profile.product, ws.profile.valueProp, ...Object.values(ws.icp), ws.brand.say].join("\n");
  const show = (got: Plan | null, why: string) => { const p = got && !have ? honest(got, told) : got; if (!p) { setErr(why); return false; } setPlan(p); onRead?.(p); setOff(new Set()); setErr(""); setSent(null); setAnswer(""); return true; };
  const run = async () => {
    if (!hasAi) { show(planFromText(text), "Couldn't find the parts. Open a chat app below to sort it."); return; }
    setBusy(true); setErr("");
    try { show(readPlan(readJson(await runPrompt(ws, pack))) ?? (have ? planFromText(text) : null), "That answer didn't work. Try again."); }
    catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  };
  const open = async (f?: File) => { if (!f) return; setErr(""); try { setText(await readDoc(f)); } catch (e) { setErr((e as Error).message); } };

  const rules = useMemo(() => (plan ? rulesOf(ws, plan) : []), [plan, ws]);
  const parts = plan ? planParts(plan).filter((p) => p !== "rank" || rules.length) : [], on = parts.filter((p) => !off.has(p));
  const put = () => { setUndo(ws); update((w) => applyPlan(w, plan!, new Set(on))); setPlan(null); setText(""); setOpen(!!onUsed); toast("Playbook is in"); onUsed?.(); };

  const view = (p: PlanPart): ReactNode => {
    const x = plan!;
    if (p === "product") return <Lines rows={([["Company", x.profile.company], ["Product", x.profile.product], ["Does", x.profile.valueProp]] as [string, string | undefined][]).filter((r): r is [string, string] => !!r[1])} />;
    if (p === "buyer") return <Lines rows={Object.entries(x.icp).map(([k, v]) => [ICP[k] ?? k, v])} />;
    if (p === "who") return <div className="flex flex-wrap gap-1.5">{x.who.map((w) => <Chip key={w}>{w}</Chip>)}</div>;
    if (p === "rank") return <ul className="space-y-1">{rules.map((r) => <li key={r.id} className="flex justify-between gap-3"><span>{r.label}</span><span className={cn("font-semibold tabular-nums", r.points > 0 ? "text-rind" : "text-flesh")}>{r.points > 0 ? "+" : ""}{r.points}</span></li>)}</ul>;
    if (p === "email") return <><div className="mb-1 font-semibold">{toPlain(x.messages.email!.subject)}</div><Text>{x.messages.email!.body}</Text></>;
    if (p === "linkedin") return <Text>{x.messages.linkedin!.body}</Text>;
    if (p === "call") return <>{x.messages.call && <Text>{x.messages.call.body}</Text>}{!x.messages.call && <ul className="space-y-1">{x.objections.map((o) => <li key={o.they}><span className="font-semibold">{o.they}:</span> {o.you}</li>)}</ul>}</>;
    if (p === "follow") return <ol className="space-y-2">{x.followUps.map((f, i) => <li key={i} className="flex gap-2"><span className="text-mute">{i + 1}.</span><div className="line-clamp-3 whitespace-pre-wrap">{toPlain(f)}</div></li>)}</ol>;
    if (p === "avoid") return <div className="flex flex-wrap gap-1.5">{x.avoid.slice(0, 12).map((a) => <Chip key={a.name}>{a.name}</Chip>)}{x.avoid.length > 12 && <Chip>+{x.avoid.length - 12}</Chip>}</div>;
    return <ul className="space-y-1">{x.todo.map((t) => <li key={t} className="flex gap-2"><Check size={14} className="mt-0.5 shrink-0 text-peach" />{t}</li>)}</ul>;
  };

  if (plan) return (
    <Card className="mb-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-lg font-bold">Check your playbook</h2>
        <div className="flex gap-2"><ShimmerButton variant="ghost" onClick={() => setPlan(null)}>Back</ShimmerButton><ShimmerButton onClick={put} disabled={!on.length}>Use {on.length === parts.length ? "all" : on.length} <ArrowRight size={16} /></ShimmerButton></div>
      </div>
      <ul className="grid gap-3 md:grid-cols-2">
        {parts.map((p, i) => (
          <motion.li key={p} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05, type: "spring", stiffness: 320, damping: 28 }}
            className={cn("lift rounded-xl border bg-ink-2 p-4 text-sm transition-colors", off.has(p) ? "border-line opacity-55" : "border-rind/45")}>
            <div className="mb-2 flex items-center justify-between gap-2"><h3 className="font-display font-bold">{NAME[p]}</h3>
              <Switch on={!off.has(p)} label={NAME[p]} onChange={(v) => setOff((o) => { const n = new Set(o); if (v) n.delete(p); else n.add(p); return n; })} /></div>
            {view(p)}
          </motion.li>
        ))}
      </ul>
    </Card>
  );

  const after = undo && <><ShimmerButton size="sm" variant="ghost" onClick={() => { const u = undo; update(() => u); setUndo(null); toast("Undone", "info"); }}><Undo2 size={14} /> Undo</ShimmerButton><ShimmerButton size="sm" onClick={() => go(ws.accounts.length ? "prospects" : "find")}>{ws.accounts.length ? "See prospects" : "Find prospects"} <ArrowRight size={14} /></ShimmerButton></>;
  const pick = (m: string) => { setMode(m); setOpen(true); setErr(""); setSent(null); setAnswer(""); };
  if (!shown) return (
    <div className="mb-6 flex flex-wrap items-center gap-2">
      <ShimmerButton size="sm" variant="ghost" onClick={() => pick("have")}><FileText size={14} /> Add a playbook</ShimmerButton>
      <ShimmerButton size="sm" variant="ghost" onClick={() => pick("make")}><Wand2 size={14} /> Make me one</ShimmerButton>
      {undo && <span className="ml-auto flex flex-wrap gap-2">{after}</span>}
    </div>
  );

  return (
    <Card className="mb-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FluidTabs active={mode} onChange={pick} tabs={[{ id: "have", label: "I have a playbook", icon: <FileText size={16} aria-hidden /> }, { id: "make", label: "Make me one", icon: <Wand2 size={16} aria-hidden /> }]} />
        {undo && <span className="flex flex-wrap gap-2">{after}</span>}
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={mode} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }} className="space-y-3">
          {have ? (
            <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void open(e.dataTransfer.files[0]); }}>
              <Textarea value={text} onChange={(e) => setText(e.target.value)} disabled={busy} aria-label="Your playbook" placeholder="Paste it here, or drop a file. Any format works." className="min-h-44" />
              <input ref={file} type="file" accept={DOC_TYPES} hidden onChange={(e) => { void open(e.target.files?.[0]); e.target.value = ""; }} />
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="What do you sell?" className="md:col-span-2">{(id) => <Input id={id} value={sell} onChange={(e) => setSell(e.target.value)} placeholder="Software that reads loan papers for banks" />}</Field>
              <Field label="Who buys it?">{(id) => <Input id={id} value={buyers} onChange={(e) => setBuyers(e.target.value)} placeholder="Heads of lending at small banks" />}</Field>
              <Field label="Best customer so far, and why they bought">{(id) => <Input id={id} value={best} onChange={(e) => setBest(e.target.value)} placeholder="None yet is fine" />}</Field>
            </div>
          )}
        </motion.div>
      </AnimatePresence>
      <div className="flex flex-wrap gap-2">
        {(have || hasAi) && <ShimmerButton onClick={() => void run()} disabled={!ready || busy}>{busy ? <RefreshCw size={16} className="animate-spin" /> : <Wand2 size={16} />} {busy ? (have ? "Reading" : "Writing") : have ? "Read it" : "Make playbook"}</ShimmerButton>}
        {have && <ShimmerButton variant="ghost" onClick={() => file.current?.click()} disabled={busy}><Upload size={16} /> Open file</ShimmerButton>}
      </div>
      {ready && !hasAi && (
        <div className="space-y-3 border-t border-line pt-4">
          <p className="text-sm text-mute">{have ? "For a better read, use a chat app. Then paste the answer." : "Pick a chat app. Then paste the answer."}</p>
          <ChatApps prompt={handoff.text} onOpen={() => { setSent(handoff.map); setErr(""); }} />
          {sent && <Textarea value={answer} onChange={(e) => { const t = e.target.value; setAnswer(t); if (!t.trim()) { setErr(""); return; } show(readPlan(readJson(unshield(t, sent))), "That answer didn't work. Copy all of it."); }} aria-label="Paste answer" placeholder="Paste answer" className="min-h-20 font-mono text-xs" />}
        </div>
      )}
      {err && <p role="alert" className="text-sm text-flesh">{err}</p>}
    </Card>
  );
}
