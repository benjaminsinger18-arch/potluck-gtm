import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { PenLine, Download, Copy, Wand2, Trash2, Mail, AlertTriangle, ClipboardPaste, Eye, Check, Pencil } from "lucide-react";
import confetti from "canvas-confetti";
import { contextFrom, draftFor, nextBatch, sequenceFor, shield, toCsv, toEml, unshield, type Draft } from "@potluck/core";
import { asPlainPrompt, rewriteDraftPrompt } from "@potluck/ai";
import { useWs } from "@/lib/store";
import { runPrompt, previewPrompt, splitSubject } from "@/lib/ai";
import { download, today, cn } from "@/lib/utils";
import { go } from "@/lib/router";
import { Card, Chip, Empty, Label, Modal, SectionTitle, Switch, Textarea, TierBadge } from "@/components/ui";
import { TemplateBox } from "@/components/TemplateBox";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";
import { FluidTabs } from "@/components/watermelon/fluid-tabs";
import { toast } from "@/components/watermelon/toast";
import { SETTINGS_SECTION } from "./Settings";

const MARK = /\[(?:verify|hypothesis)[^\]]*\]/g;
const FLAG_TEXT: Record<string, string> = {
  "missing-postal-address": "Postal address missing",
  "eu-check-lawful-basis": "EU/UK: check lawful basis",
  "only-technical-or-role-contacts": "Only role inboxes",
  "ai-rewritten": "AI rewritten",
  "missing-subject": "No subject",
};
const LIST_MAX = 200;

const LABELS: Record<string, string> = { product: "your product", valueProp: "what it does", company: "your company", sender: "your name", first_name: "their first name" };
const label = (k: string) => LABELS[k] ?? k.replace(/_/g, " ");
const keyOf = (x: Draft) => `${x.accountId}#${x.step}`;
const countMarks = (d: Draft) => (`${d.subject}\n${d.body}`.match(MARK) ?? []).length + (d.subject.trim() ? 0 : 1);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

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

async function copyText(text: string, done = "Copied") {
  try { await navigator.clipboard.writeText(text); toast(done); }
  catch { toast("Copy blocked by the browser. Select and copy by hand.", "err"); }
}

const openProfile = () => { sessionStorage.setItem(SETTINGS_SECTION, "profile"); go("settings"); };

function DraftLetter({ d }: { d: Draft }) {
  const { ws, scored, update } = useWs();
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState<string | null>(null);
  const [copyMode, setCopyMode] = useState(false);
  const [preview, setPreview] = useState(false);
  const [pasted, setPasted] = useState("");
  const [editing, setEditing] = useState(false);
  const [armDelete, setArmDelete] = useState(false);
  useEffect(() => { if (!armDelete) return; const t = setTimeout(() => setArmDelete(false), 3000); return () => clearTimeout(t); }, [armDelete]);

  const s = scored.find((x) => x.account.id === d.accountId);
  const set = (patch: Partial<Draft>) => update((w) => ({ ...w, drafts: w.drafts.map((x) => (keyOf(x) === keyOf(d) ? { ...x, ...patch } : x)) }));
  const facts = s ? [...s.why, ...Object.entries(s.account.lists ?? {}).filter(([k]) => k !== "notes").map(([k, v]) => `${k}: ${v.slice(0, 5).join(", ")}`)] : [];
  const pack = rewriteDraftPrompt({ draft: `Subject: ${d.subject}\n\n${d.body}`, tone: "confident, warm, plain", product: `${ws.profile.product}: ${ws.profile.valueProp}`, facts });
  const ctx = { companies: [d.accountName], names: ws.profile.senderName ? [ws.profile.senderName] : [] };
  // Copy-paste mode: the prompt the user copies out, shielded when the shield is on, so the answer can be un-shielded on the way back in.
  const handoff = useMemo(() => {
    const plain = asPlainPrompt(pack);
    return ws.piiShield ? shield(plain, ctx) : { text: plain, map: {} as Record<string, string> };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [copyMode, ws.piiShield, d.subject, d.body]);

  const rewrite = async () => {
    if (ws.ai.kind === "copy") { setCopyMode(true); return; }
    if (ws.ai.kind === "none") { toast("AI is off. Turn it on in Settings.", "info"); return; }
    setBusy(true); setLive("");
    try {
      const out = splitSubject(await runPrompt(ws, pack, ctx, setLive));
      set({ subject: out.subject ?? d.subject, body: out.body, flags: [...d.flags.filter((f) => f !== "ai-rewritten"), "ai-rewritten"] });
      toast("Rewritten. Check the highlights.");
    } catch (e) { toast((e as Error).message, "err"); }
    finally { setBusy(false); setLive(null); }
  };

  const applyAnswer = () => {
    const o = splitSubject(unshield(pasted, handoff.map));
    set({ subject: o.subject ?? d.subject, body: o.body, flags: [...d.flags.filter((f) => f !== "ai-rewritten"), "ai-rewritten"] });
    setPasted(""); setCopyMode(false); toast("Draft updated");
  };

  const checks = countMarks(d);
  const flags = d.flags.filter((f) => !f.startsWith("verify:") && !(f === "missing-subject" && d.subject.trim()));
  const icon = "inline-flex h-9 w-9 items-center justify-center rounded-lg text-mute transition hover:bg-ink-3 hover:text-zinc-100 disabled:opacity-40";

  return (
    <motion.article initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ type: "spring", stiffness: 320, damping: 30 }}
      className="glass min-w-0 rounded-2xl">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-5 py-3 md:px-8">
        {s && <TierBadge tier={s.tier} />}
        <div className="min-w-0 flex-1">
          <div className="truncate font-display text-lg font-bold">{d.accountName}</div>
          <div className="text-xs text-mute">Email {d.step}</div>
        </div>
        <div className="flex items-center gap-0.5">
          <button onClick={rewrite} disabled={busy} title="Rewrite with AI" aria-label="Rewrite with AI" className={cn(icon, "text-grape hover:text-grape")}><Wand2 size={16} className={cn(busy && "animate-spin")} /></button>
          <button onClick={() => download(`${d.accountId}-step${d.step}.eml`, toEml(d), "message/rfc822")} title="Download .eml" aria-label="Download email file" className={icon}><Mail size={16} /></button>
          <button onClick={() => setPreview(true)} title="What the AI sees" aria-label="What the AI sees" className={icon}><Eye size={16} /></button>
          <button onClick={() => { if (armDelete) update((w) => ({ ...w, drafts: w.drafts.filter((x) => keyOf(x) !== keyOf(d)) })); else setArmDelete(true); }}
            title={armDelete ? "Press again to delete" : "Delete"} aria-label={armDelete ? "Confirm delete draft" : "Delete draft"}
            className={cn(icon, armDelete ? "w-auto bg-flesh/10 px-2.5 text-xs font-semibold text-flesh hover:bg-flesh/15 hover:text-flesh" : "hover:text-flesh")}>
            {armDelete ? "Delete?" : <Trash2 size={16} />}
          </button>
          <ShimmerButton size="sm" className="ml-1.5" onClick={() => copyText(`Subject: ${d.subject}\n\n${d.body}`)}><Copy size={14} /> Copy</ShimmerButton>
        </div>
      </header>

      <div className="px-5 py-6 md:px-10 md:py-8">
        <textarea rows={1} value={d.subject} onChange={(e) => set({ subject: e.target.value.replace(/\n/g, " ") })} aria-label="Subject"
          className="field-sizing-content mb-5 w-full resize-none bg-transparent font-display text-xl leading-tight font-bold tracking-tight text-zinc-100 outline-none placeholder:text-zinc-500 md:text-2xl" placeholder="Subject" />
        {live !== null ? <div aria-live="polite" className="min-h-40 max-w-[68ch] text-[15px] leading-7 whitespace-pre-wrap break-words text-zinc-200">{live}<span className="animate-pulse text-grape">▍</span></div>
          : editing ? <textarea autoFocus value={d.body} onChange={(e) => set({ body: e.target.value })} onBlur={() => setEditing(false)} onKeyDown={(e) => e.key === "Escape" && setEditing(false)} aria-label="Body"
              className="field-sizing-content -m-3 min-h-60 w-[calc(100%+1.5rem)] max-w-[calc(68ch+1.5rem)] resize-none rounded-lg bg-ink-3/60 p-3 text-[15px] leading-7 text-zinc-200 outline-none" />
          : <div role="button" tabIndex={0} aria-label="Edit body" onClick={() => setEditing(true)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setEditing(true); } }}
              className="group relative -m-3 max-w-[calc(68ch+1.5rem)] cursor-text rounded-lg p-3 text-[15px] leading-7 whitespace-pre-wrap break-words text-zinc-200 transition hover:bg-ink-3/40 focus-visible:ring-2 focus-visible:ring-rind/40 focus-visible:outline-none">
              {marked(d.body)}
              <Pencil size={13} className="absolute top-3 right-3 text-mute opacity-0 transition group-hover:opacity-100" aria-hidden />
            </div>}
      </div>

      <footer className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-line px-5 py-3 text-sm md:px-10">
        {checks > 0
          ? <span className="mark font-semibold">{checks} to check</span>
          : <span className="inline-flex items-center gap-1.5 font-semibold text-rind"><Check size={15} /> Ready to copy</span>}
        {flags.map((f) => <span key={f} className="inline-flex items-center gap-1.5 text-xs text-mute"><AlertTriangle size={13} className="shrink-0 text-peach" /> {FLAG_TEXT[f.split(":")[0]!] ?? f}</span>)}
      </footer>

      <Modal open={copyMode} onClose={() => setCopyMode(false)} title="Rewrite in any chat app" wide>
        <ol className="space-y-4 text-sm">
          <li>
            <div className="mb-1.5 flex items-center justify-between gap-2"><span className="font-semibold">1. Copy prompt</span>
              <ShimmerButton variant="ghost" size="sm" onClick={() => copyText(handoff.text, "Prompt copied")}><Copy size={14} /> Copy</ShimmerButton></div>
            <Textarea readOnly value={handoff.text} aria-label="Prompt" className="min-h-40 text-xs" />
          </li>
          <li>
            <Label>2. Paste answer</Label>
            <Textarea value={pasted} onChange={(e) => setPasted(e.target.value)} aria-label="Answer" placeholder="Subject: …" />
          </li>
        </ol>
        <div className="mt-4 flex justify-end"><ShimmerButton onClick={applyAnswer} disabled={!pasted.trim()}><ClipboardPaste size={16} /> Use answer</ShimmerButton></div>
      </Modal>
      <Modal open={preview} onClose={() => setPreview(false)} title="What the AI sees" wide>
        <p className="mb-3 text-sm text-mute">Privacy shield {ws.piiShield ? "on" : "off"}</p>
        <Textarea readOnly value={previewPrompt(ws, pack, ctx)} aria-label="AI prompt preview" className="min-h-72 text-xs" />
      </Modal>
    </motion.article>
  );
}

export function Drafts() {
  const { ws, scored, update, note } = useWs();
  const [tab, setTab] = useState("drafts");
  const [seq, setSeq] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const current = ws.drafts.find((d) => keyOf(d) === sel) ?? ws.drafts[0];
  const drafted = new Set(ws.drafts.map((d) => d.accountId));
  const batch = nextBatch(scored, drafted, ws.batchCap);
  const missing = [!ws.profile.product?.trim() && "product", !ws.profile.postalAddress?.trim() && "postal address"].filter(Boolean) as string[];
  const toCheck = ws.drafts.filter((d) => countMarks(d) > 0).length;

  const make = () => {
    const ctx = contextFrom(ws.icp);
    const out = batch.flatMap((s) => (seq ? sequenceFor(s, ws.sequence, ws.profile, ctx) : [draftFor(s, ws.templates, ws.profile, 1, ctx)]));
    if (!out.length) return;
    update((w) => ({ ...w, drafts: [...out, ...w.drafts] }));
    setSel(keyOf(out[0]!)); setTab("drafts");
    note(`Drafted ${plural(batch.length, "account")}${seq ? " (5-step sequences)" : ""}`);
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
      confetti({ particleCount: 120, spread: 80, origin: { y: 0.4 }, colors: ["#0b7d47", "#2fa86a", "#f6c443", "#c98a06", "#8fd36a"] });
    toast(`${plural(out.length, "draft")}. Nothing sent.`);
  };
  const exportCsv = () => download(`potluck-drafts-${today()}.csv`, "\uFEFF" + toCsv([["account", "step", "template", "subject", "body", "flags"], ...ws.drafts.map((d) => [d.accountName, d.step, d.templateId, d.subject, d.body, d.flags.join(" ")])]), "text/csv");

  return (
    <div>
      <SectionTitle title="Drafts" doc="drafts"
        right={<ShimmerButton variant="ghost" onClick={exportCsv} disabled={!ws.drafts.length}><Download size={16} /> Export CSV</ShimmerButton>} />

      <Card className="mb-6">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
          <div className="min-w-0 basis-full sm:basis-0 sm:flex-1">
            <div className="flex items-baseline gap-2">
              <span className="font-display text-3xl font-bold tabular-nums">{batch.length}</span>
              <span className="text-sm text-mute">{batch.length ? `next up, cap ${ws.batchCap}` : ws.drafts.length ? "left" : "to draft"}</span>
            </div>
            {batch.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">{batch.slice(0, 6).map((s) => <Chip key={s.account.id} className="max-w-48 truncate">{s.account.name}</Chip>)}{batch.length > 6 && <Chip>+{batch.length - 6}</Chip>}</div>
            )}
          </div>
          <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium max-sm:mr-auto"><Switch on={seq} onChange={setSeq} label="5-step sequence" /> 5 steps</label>
          <ShimmerButton size="lg" onClick={make} disabled={!batch.length}><PenLine size={18} /> Draft {batch.length || ""}</ShimmerButton>
        </div>
        {missing.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-peach/30 bg-peach/5 px-3 py-2 text-xs text-peach">
            <AlertTriangle size={14} className="shrink-0" /> Missing {missing.join(" and ")}
            <button className="ml-auto font-semibold underline underline-offset-2" onClick={openProfile}>Add</button>
          </div>
        )}
      </Card>

      <FluidTabs active={tab} onChange={setTab} className="mb-4"
        tabs={[{ id: "drafts", label: `Drafts ${ws.drafts.length}` }, { id: "templates", label: "Templates" }]} />

      {tab === "drafts" ? (
        ws.drafts.length === 0 ? <Empty icon="✍️" title="No drafts yet" action={!batch.length && <ShimmerButton variant="ghost" onClick={() => go("scoring")}>Tune ranking</ShimmerButton>}>{batch.length ? "Press Draft above." : "Drafts go to Group A and B."}</Empty> : (
          <div className="grid items-start gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
            <div className="glass min-w-0 rounded-2xl p-1.5">
              <div className="flex items-center justify-between px-3 pt-1.5 pb-2 text-xs text-mute">
                <span>{plural(ws.drafts.length, "draft")}</span>
                <span>{toCheck ? <span className="mark">{toCheck} to check</span> : "All ready"}</span>
              </div>
              <ul className="max-h-[40vh] overflow-y-auto lg:max-h-[68vh]" aria-label="Drafts">
                {ws.drafts.slice(0, LIST_MAX).map((d) => {
                  const k = keyOf(d);
                  const on = current ? k === keyOf(current) : false;
                  const n = countMarks(d);
                  return (
                    <li key={k}>
                      <button onClick={() => setSel(k)} aria-current={on ? "true" : undefined} className={cn("relative w-full rounded-xl px-3 py-2.5 text-left", on ? "text-seed" : "hover:bg-ink-3")}>
                        {on && <motion.span layoutId="draft-sel" className="absolute inset-0 rounded-xl bg-lime" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                        <span className="relative flex items-center justify-between gap-2">
                          <span className="truncate font-semibold">{d.accountName}</span>
                          {n ? <span className={cn("shrink-0 rounded-full px-1.5 text-[11px] font-semibold tabular-nums", on ? "bg-seed/10" : "bg-peach/15 text-peach")}>{n}</span>
                            : <Check size={14} className={cn("shrink-0", on ? "" : "text-rind")} aria-label="Ready" />}
                        </span>
                        <span className={cn("relative block truncate text-sm", on ? "opacity-80" : "text-mute")}>{d.step > 1 ? `${d.step}. ` : ""}{d.subject}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {ws.drafts.length > LIST_MAX && <p className="px-3 py-2 text-xs text-mute">+{ws.drafts.length - LIST_MAX} more in the CSV</p>}
            </div>
            <AnimatePresence mode="wait">{current && <DraftLetter key={keyOf(current)} d={current} />}</AnimatePresence>
          </div>
        )
      ) : (
        <div className="space-y-8">
          {(["templates", "sequence"] as const).map((group) => (
            <section key={group}>
              <h3 className="mb-3 font-display text-lg font-bold">{group === "templates" ? "Single email" : "5-step sequence"}</h3>
              <div className="grid gap-3 lg:grid-cols-2">
                {ws[group].map((t, idx) => (
                  <Card key={t.id}>
                    <div className="mb-2 flex flex-wrap items-center gap-2"><span className="font-semibold">{group === "sequence" ? `${idx + 1}. ${t.label.replace(/^\d+\s*[·.]\s*/, "")}` : t.label}</span>{t.when && <Chip>if {t.when.list ? `${t.when.list} found` : t.when.field}</Chip>}</div>
                    <div className="mb-2"><TemplateBox line value={t.subject} onChange={(v) => update((w) => ({ ...w, [group]: w[group].map((x, j) => (j === idx ? { ...x, subject: v } : x)) }))} label={`${t.label} subject`} /></div>
                    <TemplateBox value={t.body} onChange={(v) => update((w) => ({ ...w, [group]: w[group].map((x, j) => (j === idx ? { ...x, body: v } : x)) }))} label={`${t.label} body`} />
                  </Card>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
