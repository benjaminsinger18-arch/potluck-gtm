import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Plus, Trash2, RotateCcw, Undo2, Download, ArrowLeftRight, ChevronDown } from "lucide-react";
import { autoCuts, getField, getPack, groupOf, round2, ruleMatches, scoreAll, validateConfig, MAX_POINTS, type Op, type Rule, type ScoringConfig } from "@potluck/core";
import { useWs } from "@/lib/store";
import { go } from "@/lib/router";
import { session } from "@/lib/session";
import { download, today, cn } from "@/lib/utils";
import { nameOf, sayRule } from "@/components/Fields";
import { Card, Chip, Empty, Input, Modal, SectionTitle, Select, Switch, Textarea, TierBadge } from "@/components/ui";
import { LookUp } from "@/components/LookUp";
import { AiRules } from "@/components/AiRules";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";
import { toast } from "@/components/watermelon/toast";

const OPS: { op: Op; label: string; needs: "none" | "one" | "list" | "range" }[] = [
  { op: "eq", label: "is", needs: "one" }, { op: "neq", label: "is not", needs: "one" }, { op: "in", label: "is one of", needs: "list" },
  { op: "gte", label: "at least", needs: "one" }, { op: "lte", label: "at most", needs: "one" }, { op: "between", label: "between", needs: "range" },
  { op: "contains", label: "contains", needs: "one" }, { op: "exists", label: "is present", needs: "none" }, { op: "missing", label: "is missing", needs: "none" },
  { op: "truthy", label: "is yes", needs: "none" }, { op: "listHas", label: "list includes", needs: "list" }, { op: "listCount", label: "list has at least", needs: "one" },
];

function valueText(r: Rule) { return Array.isArray(r.value) ? r.value.join(", ") : r.value == null ? "" : String(r.value); }
function parseValue(op: Op, t: string): Rule["value"] {
  const needs = OPS.find((o) => o.op === op)?.needs;
  if (needs === "none") return undefined;
  if (needs === "range") {
    const nums = t.split(",").map((x) => x.trim()).filter(Boolean).map(Number).filter(Number.isFinite);
    return nums.length >= 2 ? [Math.min(nums[0]!, nums[1]!), Math.max(nums[0]!, nums[1]!)] : nums;
  }
  if (needs === "list") return t.split(",").map((x) => x.trim()).filter(Boolean);
  return /^-?\d+(\.\d+)?$/.test(t.trim()) ? Number(t) : t;
}

/** Value text to carry over when the test changes: a single-value test keeps only the first item. */
function carryValue(r: Rule, op: Op): string {
  const needs = OPS.find((o) => o.op === op)?.needs;
  if (needs === "one" && Array.isArray(r.value)) return r.value.length ? String(r.value[0] ?? "") : "";
  return valueText(r);
}

/** Slider step: 5 for round weights, 1 for whole numbers, any for decimals, so imported values never snap. */
const stepFor = (v: number) => (!Number.isInteger(v) ? "any" : v % 5 === 0 ? 5 : 1);

const tierColor = (t: string) => (t === "A" || t === "B" ? "text-fg" : "text-mute");

export function Scoring() {
  const { ws, setConfig } = useWs();
  const [draft, setDraft] = useState<ScoringConfig>(ws.config);
  const [ioOpen, setIoOpen] = useState(false);
  const [ioText, setIoText] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const opts = { customers: ws.customers, excludes: ws.excludes };
  const fields = useMemo(() => [...new Set(["name", "domain", ...ws.accounts.flatMap((a) => [...Object.keys(a.fields), ...Object.keys(a.lists ?? {})])].filter((k) => !k.startsWith("_src_")))].sort(), [ws.accounts]);

  const preview = useMemo(() => scoreAll(ws.accounts, draft, opts), [ws.accounts, draft, ws.customers, ws.excludes]); // eslint-disable-line react-hooks/exhaustive-deps
  const cuts = useMemo(() => autoCuts(ws.accounts, draft), [ws.accounts, draft]);
  // Baseline = how things stood when the screen opened, so every tweak shows its effect.
  const [baseline] = useState(() => scoreAll(ws.accounts, ws.config, opts));
  const tally = (list: typeof preview, t: string) => list.filter((s) => (t === "other" ? !["A", "B", "C"].includes(groupOf(s)) : groupOf(s) === t)).length;
  const committedA = useMemo(() => new Set(scoreAll(ws.accounts, ws.config, opts).filter((s) => s.tier === "A").map((s) => s.account.id)), [ws.accounts, ws.config, ws.customers, ws.excludes]); // eslint-disable-line react-hooks/exhaustive-deps
  const fieldsFound = (f: string) => f === "name" || f === "domain" || ws.accounts.some((a) => getField(a, f) !== undefined || a.lists?.[f] !== undefined);

  // New rules all at once (AI, Reset) can be undone, also after leaving the screen.
  const [before, setBefore] = useState(session.rulesBefore);
  const replace = (c: ScoringConfig, undo: ScoringConfig | null) => { session.rulesBefore = undo; setBefore(undo); setDraft(c); commit(c); setEditing(null); };

  const commit = (c: ScoringConfig = draft) => {
    const newA = scoreAll(ws.accounts, c, opts).filter((s) => s.tier === "A" && !committedA.has(s.account.id));
    setConfig(c);
    if (newA.length) {
      toast(`${newA.length} new A: ${newA.slice(0, 2).map((s) => s.account.name).join(", ")}`);
    }
  };

  // Save shortly after the last change. Covers slider drags that end off the thumb, typing and touch.
  useEffect(() => {
    if (JSON.stringify(draft) === JSON.stringify(ws.config)) return;
    const t = window.setTimeout(() => commit(draft), 250);
    return () => window.clearTimeout(t);
  }, [draft]); // eslint-disable-line react-hooks/exhaustive-deps
  // Leaving the screen before the timer fires still saves the last change.
  const latest = useRef({ draft, config: ws.config, setConfig });
  latest.current = { draft, config: ws.config, setConfig };
  useEffect(() => () => {
    const { draft: d, config, setConfig: save } = latest.current;
    if (JSON.stringify(d) !== JSON.stringify(config)) save(d);
  }, []);

  const setRule = (id: string, patch: Partial<Rule>) => setDraft((d) => ({ ...d, rules: d.rules.map((r) => (r.id === id ? { ...r, ...patch } : r)) }));
  const setCut = (t: "A" | "B", v: number) => setDraft((d) => ({ ...d, tiers: t === "A" ? { A: v, B: Math.min(d.tiers.B, v) } : { A: Math.max(d.tiers.A, v), B: v } }));
  const addRule = () => {
    const id = `r${Date.now()}`;
    setDraft((d) => ({ ...d, rules: [...d.rules, { id, label: "New rule", field: fields.find((f) => !["name", "domain"].includes(f)) ?? "domain", op: "exists" as Op, points: 10 }] }));
    setEditing(id);
  };

  // Score spread: one bar per bucket, cutoffs drawn on top.
  const scores = preview.map((s) => s.score).filter(Number.isFinite);
  const cutA = Number.isFinite(draft.tiers.A) ? draft.tiers.A : 0;
  const lo = scores.reduce((m, v) => Math.min(m, v), 0), hi = scores.reduce((m, v) => Math.max(m, v), Math.max(100, cutA + 10));
  const BINS = 24, span = (hi - lo) / BINS || 1;
  const bins = Array.from({ length: BINS }, (_, i) => ({ from: lo + i * span, n: 0 }));
  for (const s of scores) { const b = bins[Math.max(0, Math.min(BINS - 1, Math.floor((s - lo) / span)))]; if (b) b.n++; }
  const peak = bins.reduce((m, b) => Math.max(m, b.n), 1);
  const pos = (v: number) => `${((v - lo) / (hi - lo)) * 100}%`;

  if (!ws.accounts.length) {
    return (
      <div>
        <SectionTitle title="Ranking" doc="ranking" />
        <Empty title="No companies yet">
          <ShimmerButton className="mt-2" onClick={() => go("accounts")}><Plus size={16} /> Add companies</ShimmerButton>
        </Empty>
      </div>
    );
  }

  return (
    <div>
      <SectionTitle title="Ranking" doc="ranking"
        right={<div className="flex flex-wrap gap-2">
          {before && <ShimmerButton size="sm" variant="ghost" onClick={() => { replace(before, null); toast("Undone", "info"); }}><Undo2 size={14} /> Undo</ShimmerButton>}
          <ShimmerButton size="sm" variant="ghost" onClick={() => { setIoText(JSON.stringify(draft, null, 2)); setIoOpen(true); }}><ArrowLeftRight size={14} /> Import / export</ShimmerButton>
          <ShimmerButton size="sm" variant="ghost" title="Back to the usual rules for your field" onClick={() => { replace(structuredClone(getPack(ws.packId).scoring), draft); toast("Back to the usual rules for your field", "info"); }}><RotateCcw size={14} /> Reset</ShimmerButton>
        </div>} />

      {/* Live tier counts. The small number is the change since you opened this screen. */}
      <div className="top-0 z-20 -mx-2 mb-2 grid grid-cols-2 gap-2 bg-ink px-2 py-2 sm:sticky sm:grid-cols-4">
        {(["A", "B", "C", "other"] as const).map((t) => {
          const n = tally(preview, t), d = n - tally(baseline, t);
          return (
            <div key={t} className="pop flex items-center justify-between gap-2 rounded-2xl px-4 py-2.5">
              {t === "other" ? <span className="text-xs font-semibold text-mute">Other</span> : <TierBadge tier={t} />}
              <span className="flex items-baseline gap-1.5">
                <AnimatePresence>{d !== 0 && (
                  <motion.span key={d} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                    className={cn("text-xs font-bold tabular-nums", d > 0 ? "text-rind" : "text-flesh")}>{d > 0 ? "+" : ""}{d}</motion.span>
                )}</AnimatePresence>
                <span className={cn("font-display text-2xl font-bold tabular-nums sm:text-3xl", tierColor(t))}>{n.toLocaleString()}</span>
              </span>
            </div>
          );
        })}
      </div>

      <Card className="mb-6">
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <h2 className="font-display shrink-0 font-bold">How they score</h2>
          <span className="flex items-center gap-3 text-xs text-mute">All {preview.length} companies{ws.customers.length ? ", customers too" : ""}
            {cuts && <ShimmerButton size="sm" variant="ghost" aria-label="Auto cutoffs" disabled={cuts.A === draft.tiers.A && cuts.B === draft.tiers.B} onClick={() => setDraft((d) => ({ ...d, tiers: cuts }))}>Auto</ShimmerButton>}
          </span>
        </div>
        <div className="relative mt-7 h-24" aria-hidden>
          <div className="flex h-full items-end gap-[3px]">
            {bins.map((b, i) => {
              const mid = b.from + span / 2;
              return (
                <motion.div key={i} className={cn("flex-1 rounded-t-sm", mid >= draft.tiers.A ? "bg-[#f0b429]" : mid >= draft.tiers.B ? "bg-[#a9bab5]" : "bg-[#cb8250]/45")}
                  animate={{ height: b.n ? `${Math.max(6, (b.n / peak) * 100)}%` : "2px" }} transition={{ type: "spring", stiffness: 220, damping: 26 }} />
              );
            })}
          </div>
          {(["A", "B"] as const).map((t) => (
            <motion.div key={t} className="absolute top-0 bottom-0 border-l-2 border-dashed border-fg/40" animate={{ left: pos(draft.tiers[t]) }} transition={{ type: "spring", stiffness: 300, damping: 30 }}>
              <span className="absolute -top-5 left-0 -translate-x-1/2 text-xs font-bold text-fg/80">{t}</span>
            </motion.div>
          ))}
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {(["B", "A"] as const).map((t) => (
            <label key={t} className="block">
              <span className="mb-1 flex items-center justify-between text-sm">
                <span className="flex items-center gap-2"><TierBadge tier={t} /> cutoff</span>
                <span className="font-mono font-bold tabular-nums">≥ {round2(draft.tiers[t])}</span>
              </span>
              <input type="range" min={0} max={Math.max(120, Math.ceil(draft.tiers.A))} step={stepFor(draft.tiers[t])} value={draft.tiers[t]} aria-label={`Group ${t} cutoff`}
                onChange={(e) => setCut(t, Number(e.target.value))} className="w-full" />
            </label>
          ))}
        </div>
      </Card>

      <AiRules config={draft} onRules={(c) => replace(c, draft)} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-2.5">
          <h2 className="font-display font-bold">Rules</h2>
          {!draft.rules.length && <Empty title="No rules yet"><ShimmerButton className="mt-2" onClick={addRule}><Plus size={16} /> Add rule</ShimmerButton></Empty>}
          <AnimatePresence initial={false}>
            {draft.rules.map((r, ri) => {
              const needs = OPS.find((o) => o.op === r.op)?.needs;
              const hits = preview.filter((s) => ruleMatches(s.account, r)).length;
              const off = r.enabled === false;
              const open = editing === r.id;
              return (
                <motion.div key={r.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -30 }}
                  className={cn("panel rounded-2xl px-4 py-3", off && "opacity-55")}>
                  <div className="flex items-center gap-3">
                    <Switch on={!off} onChange={(v) => setRule(r.id, { enabled: v })} label={`${r.label} on`} />
                    <input value={r.label} onChange={(e) => setRule(r.id, { label: e.target.value })} onBlur={(e) => !e.target.value.trim() && setRule(r.id, { label: r.field })}
                      className="min-w-0 flex-1 truncate bg-transparent font-semibold outline-none focus:underline focus:decoration-rind focus:underline-offset-4" aria-label={`Rule name ${ri + 1}`} />
                    <motion.span key={r.points} initial={{ scale: 1.3 }} animate={{ scale: 1 }}
                      className={cn("w-12 shrink-0 text-right font-mono text-lg font-bold tabular-nums", r.points > 0 ? "text-rind" : r.points < 0 ? "text-flesh" : "text-mute")}>{r.points > 0 ? "+" : ""}{round2(r.points)}</motion.span>
                  </div>
                  <input type="range" min={Math.min(-50, Math.floor(r.points))} max={Math.max(50, Math.ceil(r.points))} step={stepFor(r.points)} value={r.points} aria-label={`${r.label} points`}
                    onChange={(e) => { const p = Number(e.target.value); if (Number.isFinite(p) && Math.abs(p) <= MAX_POINTS) setRule(r.id, { points: p }); }} className="mt-2 w-full" />
                  <div className="mt-1 flex items-center gap-2">
                    <button onClick={() => setEditing(open ? null : r.id)} aria-expanded={open}
                      className={cn("flex min-w-0 items-center gap-1 text-xs hover:text-fg", fieldsFound(r.field) ? "text-mute" : "text-peach")}>
                      <ChevronDown size={13} className={cn("shrink-0 transition-transform", open && "rotate-180")} />
                      <span className="truncate">{sayRule(r)}{fieldsFound(r.field) ? "" : " (no data)"}</span>
                    </button>
                    <Chip className="ml-auto shrink-0 tabular-nums">{hits} hit{hits === 1 ? "" : "s"}</Chip>
                    <button onClick={() => setDraft((d) => ({ ...d, rules: d.rules.filter((x) => x.id !== r.id) }))} className="shrink-0 rounded-md p-1 text-mute hover:text-flesh" aria-label={`Delete ${r.label}`}><Trash2 size={14} /></button>
                  </div>
                  <AnimatePresence initial={false}>
                    {open && (
                      <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                        <div className="grid gap-2 pt-2 sm:grid-cols-[1fr_1fr_1.4fr]">
                          <Select value={r.field} onChange={(e) => setRule(r.id, { field: e.target.value })} className="py-1.5 text-xs" aria-label={`Field ${ri + 1}`}>
                            {[...new Set([r.field, ...fields])].map((f) => <option key={f} value={f}>{nameOf(f)}{fieldsFound(f) ? "" : " (no data)"}</option>)}
                          </Select>
                          <Select value={r.op} onChange={(e) => setRule(r.id, { op: e.target.value as Op, value: parseValue(e.target.value as Op, carryValue(r, e.target.value as Op)) })} className="py-1.5 text-xs" aria-label={`Test ${ri + 1}`}>
                            {OPS.map((o) => <option key={o.op} value={o.op}>{o.label}</option>)}
                          </Select>
                          {needs !== "none" && <Input defaultValue={valueText(r)} key={r.op + r.id + valueText(r)} onBlur={(e) => setRule(r.id, { value: parseValue(r.op, e.target.value) })}
                            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                            aria-invalid={needs === "range" && Array.isArray(r.value) && r.value.length === 1} title={needs === "range" ? "Two numbers: min, max" : undefined}
                            placeholder={needs === "range" ? "min, max" : needs === "list" ? "a, b, c" : "value"} className="py-1.5 text-xs" aria-label={`Value ${ri + 1}`} />}
                          {needs === "range" && Array.isArray(r.value) && r.value.length === 1 && <p role="alert" className="text-xs text-flesh sm:col-span-full">Type two numbers, like 50, 1000</p>}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              );
            })}
          </AnimatePresence>
          {!!draft.rules.length && <ShimmerButton variant="ghost" className="w-full" onClick={addRule}><Plus size={16} /> Add rule</ShimmerButton>}
        </div>

        <div className="space-y-4">
          <Card>
            <h2 className="mb-3 font-display font-bold">Always</h2>
            <ul className="space-y-2 text-sm">
              {draft.overrides.map((o, i) => <li key={i} className="flex items-start gap-2"><TierBadge tier={o.tier} /><span className="text-zinc-300">{o.label || sayRule({ id: "", label: "", points: 0, ...o.rule })}</span></li>)}
              <li className="flex items-start gap-2"><TierBadge tier="CUSTOMER" /><span className="text-zinc-300">On customer list</span></li>
              <li className="flex items-start gap-2"><TierBadge tier="CHECK" /><span className="text-zinc-300">Maybe a customer</span></li>
              <li className="flex items-start gap-2"><TierBadge tier="EXCLUDED" /><span className="text-zinc-300">Excluded ({ws.excludes.length})</span></li>
            </ul>
          </Card>
          <Card>
            <details className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between font-display font-bold">
                History <ChevronDown size={16} className="text-mute transition-transform group-open:rotate-180" />
              </summary>
              <ul className="mt-3 max-h-56 space-y-1 overflow-y-auto text-xs text-mute">
                {ws.log.filter((l) => l.kind === "weight").slice(-12).reverse().map((l, i) => <li key={i}><span className="tabular-nums text-zinc-400">{l.at}</span> {l.text}</li>)}
                {!ws.log.some((l) => l.kind === "weight") && <li>No changes yet</li>}
              </ul>
            </details>
          </Card>
        </div>
      </div>

      <div className="mt-6"><LookUp /></div>

      <Modal open={ioOpen} onClose={() => setIoOpen(false)} title="Import / export" wide>
        <Textarea value={ioText} onChange={(e) => setIoText(e.target.value)} className="min-h-72 font-mono text-xs" aria-label="Ranking rules JSON" spellCheck={false} />
        <div className="mt-4 flex justify-end gap-2">
          <ShimmerButton variant="ghost" onClick={() => download(`potluck-scoring-${today()}.json`, ioText, "application/json")}><Download size={16} /> Download</ShimmerButton>
          <ShimmerButton onClick={() => {
            try {
              const c = validateConfig(JSON.parse(ioText));
              setDraft(c); commit(c); setIoOpen(false); toast("Loaded");
            } catch (e) { toast(e instanceof SyntaxError ? "Not valid: JSON" : `Not valid: ${(e as Error).message}`, "err"); }
          }}>Load</ShimmerButton>
        </div>
      </Modal>
    </div>
  );
}
