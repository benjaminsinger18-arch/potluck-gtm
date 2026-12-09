import { AnimatePresence, motion } from "motion/react";
import { useState, type ReactNode } from "react";
import { PenLine, Download, Copy, Wand2, Trash2, Mail, ListOrdered, AlertTriangle, ClipboardPaste, Eye } from "lucide-react";
import confetti from "canvas-confetti";
import { draftFor, nextBatch, sequenceFor, toCsv, toEml, type Draft } from "@potluck/core";
import { asPlainPrompt, rewriteDraftPrompt } from "@potluck/ai";
import { useWs } from "@/lib/store";
import { runPrompt, previewPrompt, splitSubject } from "@/lib/ai";
import { download, today, cn } from "@/lib/utils";
import { go } from "@/lib/router";
import { Card, Chip, Empty, Input, Label, Modal, SectionTitle, Switch, Textarea, TierBadge } from "@/components/ui";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";
import { FluidTabs } from "@/components/watermelon/fluid-tabs";
import { toast } from "@/components/watermelon/toast";

const MARK = /\[(?:verify|hypothesis)[^\]]*\]/g;
const FLAG_TEXT: Record<string, string> = {
  "missing-postal-address": "Add your postal address in setup. US law (CAN-SPAM) requires it.",
  "eu-check-lawful-basis": "EU or UK recipient? Check you have a lawful basis first.",
  "only-technical-or-role-contacts": "Only technical or role inboxes found. Don't send marketing to them.",
  "ai-rewritten": "Rewritten by AI. Read it once more.",
};

const LABELS: Record<string, string> = { product: "your product", valueProp: "what it does, in one line", company: "your company", sender: "your name", first_name: "their first name" };
const label = (k: string) => LABELS[k] ?? k.replace(/_/g, " ");

function marked(text: string) {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(MARK)) {
    out.push(text.slice(last, m.index));
    out.push(<mark key={m.index} className="mark">{label(m[0].slice(1, -1).replace(/^(verify|hypothesis):\s*/, ""))}</mark>);
    last = m.index! + m[0].length;
  }
  out.push(text.slice(last));
  return out;
}

function DraftLetter({ d }: { d: Draft }) {
  const { ws, scored, update } = useWs();
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState<string | null>(null);
  const [copyMode, setCopyMode] = useState(false);
  const [preview, setPreview] = useState(false);
  const [pasted, setPasted] = useState("");
  const [editing, setEditing] = useState(false);
  const s = scored.find((x) => x.account.id === d.accountId);
  const key = (x: Draft) => `${x.accountId}#${x.step}`;
  const set = (patch: Partial<Draft>) => update((w) => ({ ...w, drafts: w.drafts.map((x) => (key(x) === key(d) ? { ...x, ...patch } : x)) }));
  const facts = s ? [...s.why, ...Object.entries(s.account.lists ?? {}).filter(([k]) => k !== "notes").map(([k, v]) => `${k}: ${v.slice(0, 5).join(", ")}`)] : [];
  const pack = rewriteDraftPrompt({ draft: `Subject: ${d.subject}\n\n${d.body}`, tone: "confident, warm, plain", product: `${ws.profile.product}: ${ws.profile.valueProp}`, facts });
  const ctx = { companies: [d.accountName], names: ws.profile.senderName ? [ws.profile.senderName] : [] };

  const rewrite = async () => {
    if (ws.ai.kind === "copy") { setCopyMode(true); return; }
    if (ws.ai.kind === "none") { toast("AI is off. Turn it on in Settings, or edit by hand.", "info"); return; }
    setBusy(true); setLive("");
    try {
      const out = splitSubject(await runPrompt(ws, pack, ctx, setLive));
      set({ subject: out.subject ?? d.subject, body: out.body, flags: [...d.flags.filter((f) => f !== "ai-rewritten"), "ai-rewritten"] });
      toast("Rewritten. Check every [verify] before using it.");
    } catch (e) { toast((e as Error).message, "err"); }
    finally { setBusy(false); setLive(null); }
  };

  const checks = (`${d.subject}\n${d.body}`.match(MARK) ?? []).length;
  const btn = "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-zinc-300 hover:bg-ink-3 hover:text-zinc-100";

  return (
    <motion.article key={key(d)} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ type: "spring", stiffness: 320, damping: 30 }}
      className="glass min-w-0 rounded-2xl">
      <header className="flex flex-wrap items-center gap-2 border-b border-line px-6 py-3">
        {s && <TierBadge tier={s.tier} />}
        <span className="font-display text-lg font-bold">{d.accountName}</span>
        <span className="text-sm text-mute">Email {d.step}, {d.templateId} template</span>
        <div className="ml-auto flex flex-wrap items-center gap-0.5">
          <button onClick={rewrite} disabled={busy} className={cn(btn, "text-grape hover:text-grape")}><Wand2 size={15} className={cn(busy && "animate-spin")} /> Rewrite</button>
          <button onClick={async () => { await navigator.clipboard.writeText(`Subject: ${d.subject}\n\n${d.body}`); toast("Copied"); }} className={btn}><Copy size={15} /> Copy</button>
          <button onClick={() => download(`${d.accountId}-step${d.step}.eml`, toEml(d), "message/rfc822")} className={btn}><Mail size={15} /> .eml</button>
          <button title="See what the AI receives" aria-label="See what the AI receives" onClick={() => setPreview(true)} className={btn}><Eye size={15} /></button>
          <button title="Delete" aria-label="Delete draft" onClick={() => update((w) => ({ ...w, drafts: w.drafts.filter((x) => key(x) !== key(d)) }))} className={cn(btn, "hover:text-flesh")}><Trash2 size={15} /></button>
        </div>
      </header>
      <div className="px-6 py-5 md:px-10 md:py-8">
        <textarea rows={1} value={d.subject} onChange={(e) => set({ subject: e.target.value.replace(/\n/g, " ") })} aria-label="Subject"
          className="field-sizing-content mb-5 w-full resize-none bg-transparent leading-tight font-display text-2xl font-bold tracking-tight text-zinc-100 outline-none placeholder:text-zinc-500" placeholder="Subject" />
        {live !== null ? <div className="min-h-40 max-w-[68ch] text-[15px] leading-7 whitespace-pre-wrap text-zinc-200">{live}<span className="animate-pulse text-grape">▍</span></div>
          : editing ? <textarea autoFocus value={d.body} onChange={(e) => set({ body: e.target.value })} onBlur={() => setEditing(false)} aria-label="Body"
              className="field-sizing-content min-h-60 w-full max-w-[68ch] resize-none rounded-lg bg-ink-3/60 p-3 -m-3 text-[15px] leading-7 text-zinc-200 outline-none" />
          : <div role="button" tabIndex={0} onClick={() => setEditing(true)} onKeyDown={(e) => e.key === "Enter" && setEditing(true)} title="Click to edit"
              className="max-w-[68ch] cursor-text text-[15px] leading-7 whitespace-pre-wrap text-zinc-200">{marked(d.body)}</div>}
      </div>
      {(checks > 0 || d.flags.length > 0) && (
        <footer className="space-y-1.5 border-t border-line px-6 py-3 text-sm md:px-10">
          {checks > 0 && <p className="text-zinc-300"><span className="mark font-semibold">{checks} to check</span> before you send.</p>}
          {d.flags.filter((f) => !f.startsWith("verify:")).map((f) => <p key={f} className="flex items-center gap-2 text-mute"><AlertTriangle size={14} className="shrink-0 text-peach" /> {FLAG_TEXT[f.split(":")[0]!] ?? f}</p>)}
        </footer>
      )}
      <Modal open={copyMode} onClose={() => setCopyMode(false)} title="Copy-paste AI" wide>
        <ol className="mb-3 list-decimal space-y-1 pl-5 text-sm text-zinc-300"><li>Copy this prompt into any chat app.</li><li>Paste its answer below.</li></ol>
        <Textarea readOnly value={previewPrompt(ws, pack, ctx)} className="min-h-48" />
        <ShimmerButton variant="ghost" size="sm" className="mt-2" onClick={async () => { await navigator.clipboard.writeText(ws.piiShield ? previewPrompt(ws, pack, ctx) : asPlainPrompt(pack)); toast("Prompt copied"); }}><Copy size={14} /> Copy prompt</ShimmerButton>
        <Label>Answer</Label>
        <Textarea value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder="Subject: …" />
        <div className="mt-3 flex justify-end"><ShimmerButton onClick={() => { const o = splitSubject(pasted); set({ subject: o.subject ?? d.subject, body: o.body }); setPasted(""); setCopyMode(false); toast("Draft updated"); }} disabled={!pasted.trim()}><ClipboardPaste size={16} /> Use answer</ShimmerButton></div>
      </Modal>
      <Modal open={preview} onClose={() => setPreview(false)} title="Exactly what the AI would receive" wide>
        <p className="mb-3 text-sm text-mute">{ws.piiShield ? "PII shield is on: emails, phones, the company name and your name are swapped for tokens and restored in the answer." : "PII shield is off. Turn it on in Settings → Privacy."}</p>
        <Textarea readOnly value={previewPrompt(ws, pack, ctx)} className="min-h-72" />
      </Modal>
    </motion.article>
  );
}

export function Drafts() {
  const { ws, scored, update, note } = useWs();
  const [tab, setTab] = useState("drafts");
  const [seq, setSeq] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const current = ws.drafts.find((d) => `${d.accountId}#${d.step}` === sel) ?? ws.drafts[0];
  const drafted = new Set(ws.drafts.map((d) => d.accountId));
  const batch = nextBatch(scored, drafted, ws.batchCap);
  const missingProfile = !ws.profile.product || !ws.profile.postalAddress;

  const make = () => {
    const out = batch.flatMap((s) => (seq ? sequenceFor(s, ws.sequence, ws.profile) : [draftFor(s, ws.templates, ws.profile)]));
    update((w) => ({ ...w, drafts: [...out, ...w.drafts] }));
    note(`Drafted ${batch.length} accounts${seq ? " (5-step sequences)" : ""}`);
    confetti({ particleCount: 120, spread: 80, origin: { y: 0.4 }, colors: ["#e8264b", "#e08a12", "#7c4ddf"] });
    toast(`${out.length} drafts ready. Nothing was sent.`);
  };
  const exportCsv = () => download(`potluck-drafts-${today()}.csv`, toCsv([["account", "step", "template", "subject", "body", "flags"], ...ws.drafts.map((d) => [d.accountName, d.step, d.templateId, d.subject, d.body, d.flags.join(" ")])]), "text/csv");

  return (
    <div>
      <SectionTitle title="Draft studio" sub="Potluck writes the first draft from your templates and the account's signals. You edit. You send, from your own inbox. Potluck never sends anything."
        right={<div className="flex gap-2"><ShimmerButton variant="ghost" onClick={exportCsv} disabled={!ws.drafts.length}><Download size={16} /> CSV</ShimmerButton></div>} />
      <Card className="mb-6">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex-1">
            <div className="font-display text-xl font-bold">Next batch: {batch.length} account{batch.length === 1 ? "" : "s"}</div>
            <div className="text-sm text-mute">Tier A first, then B. One per domain. Skips customers, exclusions and anything already drafted. Cap {ws.batchCap}.</div>
            <div className="mt-2 flex flex-wrap gap-1.5">{batch.slice(0, 8).map((s) => <Chip key={s.account.id}>{s.account.name}</Chip>)}{batch.length > 8 && <Chip>+{batch.length - 8}</Chip>}</div>
          </div>
          <label className="flex items-center gap-2 text-sm"><Switch on={seq} onChange={setSeq} label="5-step sequence" /> <ListOrdered size={15} /> 5-step sequence</label>
          <ShimmerButton size="lg" onClick={make} disabled={!batch.length}><PenLine size={18} /> Draft {batch.length}</ShimmerButton>
        </div>
        {missingProfile && <p className="mt-4 flex items-center gap-2 rounded-xl border border-peach/30 bg-peach/5 p-3 text-xs text-peach"><AlertTriangle size={14} /> Add your product and postal address (CAN-SPAM) in <button className="underline" onClick={() => go("onboarding")}>setup</button> for complete drafts.</p>}
      </Card>
      <FluidTabs layoutId="draft-tabs" active={tab} onChange={setTab} className="mb-4" tabs={[{ id: "drafts", label: `Drafts ${ws.drafts.length}` }, { id: "templates", label: "Templates" }]} />
      {tab === "drafts" ? (
        ws.drafts.length === 0 ? <Empty icon="✍️" title="No drafts yet">Hit “Draft” above. Each draft explains which facts need a human check.</Empty> : (
          <div className="grid items-start gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
            <ul className="glass max-h-[70vh] overflow-y-auto rounded-2xl p-1.5">
              {ws.drafts.slice(0, 200).map((d) => {
                const k = `${d.accountId}#${d.step}`;
                const on = k === (current && `${current.accountId}#${current.step}`);
                const n = (`${d.subject}\n${d.body}`.match(MARK) ?? []).length;
                return (
                  <li key={k}>
                    <button onClick={() => setSel(k)} className={cn("relative w-full rounded-xl px-3 py-2.5 text-left", on ? "text-seed" : "hover:bg-ink-3")}>
                      {on && <motion.span layoutId="draft-sel" className="absolute inset-0 rounded-xl bg-lime" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                      <span className="relative flex items-center justify-between gap-2"><span className="truncate font-semibold">{d.accountName}</span><span className={cn("shrink-0 text-xs", on ? "" : "text-mute")}>{n ? `${n} to check` : "ready"}</span></span>
                      <span className={cn("relative block truncate text-sm", on ? "opacity-80" : "text-mute")}>{d.step > 1 ? `Email ${d.step}: ` : ""}{d.subject}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <AnimatePresence mode="wait">{current && <DraftLetter key={`${current.accountId}#${current.step}`} d={current} />}</AnimatePresence>
          </div>
        )
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-mute">Merge fields: <code className="text-zinc-300">{"{{name}}"}</code>, any field like <code className="text-zinc-300">{"{{industry}}"}</code>, lists like <code className="text-zinc-300">{"{{list:jobs}}"}</code>, fallbacks <code className="text-zinc-300">{"{{first_name | there}}"}</code>, plus <code className="text-zinc-300">{"{{product}} {{valueProp}} {{why}}"}</code>. Missing facts become <code className="text-peach">[verify: …]</code>.</p>
          {(["templates", "sequence"] as const).map((group) => (
            <div key={group}>
              <h3 className="mb-2 font-display font-bold">{group === "templates" ? "Single-email templates (first match wins)" : "5-step sequence"}</h3>
              <div className="grid gap-3 lg:grid-cols-2">
                {ws[group].map((t, idx) => (
                  <Card key={t.id}>
                    <div className="mb-2 flex items-center gap-2"><span className="font-semibold">{t.label}</span>{t.when && <Chip>when {t.when.list ? `${t.when.list} found` : t.when.field}</Chip>}</div>
                    <Input value={t.subject} onChange={(e) => update((w) => ({ ...w, [group]: w[group].map((x, j) => (j === idx ? { ...x, subject: e.target.value } : x)) }))} className="mb-2" aria-label="Template subject" />
                    <Textarea value={t.body} onChange={(e) => update((w) => ({ ...w, [group]: w[group].map((x, j) => (j === idx ? { ...x, body: e.target.value } : x)) }))} className="min-h-36" aria-label="Template body" />
                  </Card>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
