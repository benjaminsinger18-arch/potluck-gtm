import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { Plus, Trash2, RotateCcw, Download, Upload } from "lucide-react";
import confetti from "canvas-confetti";
import { describeRule, getPack, scoreAll, type Op, type Rule, type ScoringConfig } from "@potluck/core";
import { useWs } from "@/lib/store";
import { download, today, cn } from "@/lib/utils";
import { Card, CountUp, Input, Label, Modal, SectionTitle, Select, Switch, Textarea, TierBadge } from "@/components/ui";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";
import { toast } from "@/components/watermelon/toast";

const OPS: { op: Op; label: string; needs: "none" | "one" | "list" | "range" }[] = [
  { op: "eq", label: "is", needs: "one" }, { op: "neq", label: "is not", needs: "one" }, { op: "in", label: "is one of", needs: "list" },
  { op: "gte", label: "≥", needs: "one" }, { op: "lte", label: "≤", needs: "one" }, { op: "between", label: "between", needs: "range" },
  { op: "contains", label: "contains", needs: "one" }, { op: "exists", label: "is present", needs: "none" }, { op: "missing", label: "is missing", needs: "none" },
  { op: "truthy", label: "is yes", needs: "none" }, { op: "listHas", label: "list includes", needs: "list" }, { op: "listCount", label: "list has at least", needs: "one" },
];

function valueText(r: Rule) { return Array.isArray(r.value) ? r.value.join(", ") : r.value == null ? "" : String(r.value); }
function parseValue(op: Op, t: string): Rule["value"] {
  const needs = OPS.find((o) => o.op === op)?.needs;
  if (needs === "none") return undefined;
  if (needs === "list" || needs === "range") return t.split(",").map((x) => x.trim()).filter(Boolean).map((x) => (needs === "range" ? Number(x) : x));
  return /^-?\d+(\.\d+)?$/.test(t.trim()) ? Number(t) : t;
}

export function Scoring() {
  const { ws, setConfig, update } = useWs();
  const [draft, setDraft] = useState<ScoringConfig>(ws.config);
  const [ioOpen, setIoOpen] = useState(false);
  const [ioText, setIoText] = useState("");
  const fields = useMemo(() => [...new Set(["name", "domain", ...ws.accounts.flatMap((a) => [...Object.keys(a.fields), ...Object.keys(a.lists ?? {})])].filter((k) => !k.startsWith("_src_")))].sort(), [ws.accounts]);

  const preview = useMemo(() => scoreAll(ws.accounts, draft, { customers: ws.customers, excludes: ws.excludes }), [ws.accounts, draft, ws.customers, ws.excludes]);
  const count = (t: string) => preview.filter((s) => s.tier === t).length;
  const committedA = useMemo(() => new Set(scoreAll(ws.accounts, ws.config, { customers: ws.customers, excludes: ws.excludes }).filter((s) => s.tier === "A").map((s) => s.account.id)), [ws.accounts, ws.config, ws.customers, ws.excludes]);
  const fieldsFound = (f: string) => ws.accounts.some((a) => a.fields[f] !== undefined || a.lists?.[f] !== undefined) || f === "name" || f === "domain";

  const commit = (c: ScoringConfig = draft) => {
    const newA = scoreAll(ws.accounts, c, { customers: ws.customers, excludes: ws.excludes }).filter((s) => s.tier === "A" && !committedA.has(s.account.id));
    setConfig(c);
    if (newA.length) {
      confetti({ particleCount: 60 + newA.length * 10, spread: 60, origin: { y: 0.2 }, colors: ["#12a866", "#8bc34a"] });
      toast(`${newA.length} new tier A account${newA.length > 1 ? "s" : ""}: ${newA.slice(0, 2).map((s) => s.account.name).join(", ")}`);
    }
  };
  const setRule = (id: string, patch: Partial<Rule>, now = false) => {
    const c = { ...draft, rules: draft.rules.map((r) => (r.id === id ? { ...r, ...patch } : r)) };
    setDraft(c);
    if (now) commit(c);
  };

  return (
    <div>
      <SectionTitle title="Scoring studio" sub="Drag a weight and watch accounts re-tier live. Each change you let go of is logged with today's date."
        right={<div className="flex flex-wrap gap-2">
          <ShimmerButton variant="ghost" onClick={() => { setIoText(JSON.stringify(draft, null, 2)); setIoOpen(true); }}><Upload size={16} /> Import / export</ShimmerButton>
          <ShimmerButton variant="ghost" onClick={() => { const c = structuredClone(getPack(ws.packId).scoring); setDraft(c); commit(c); toast("Reset to pack defaults", "info"); }}><RotateCcw size={16} /> Reset</ShimmerButton>
        </div>} />

      <div className="sticky top-16 z-20 mb-6 grid grid-cols-4 gap-3">
        {(["A", "B", "C"] as const).map((t) => (
          <div key={t} className="glass flex items-center justify-between rounded-2xl px-4 py-3">
            <TierBadge tier={t} />
            <CountUp value={count(t)} className={cn("font-display text-3xl font-bold", t === "A" ? "text-rind" : t === "B" ? "text-flesh" : "text-mute")} />
          </div>
        ))}
        <div className="glass flex items-center justify-between rounded-2xl px-4 py-3"><span className="text-xs text-mute">Other</span><CountUp value={preview.length - count("A") - count("B") - count("C")} className="font-display text-3xl font-bold text-peach" /></div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-3">
          <AnimatePresence initial={false}>
            {draft.rules.map((r) => {
              const needs = OPS.find((o) => o.op === r.op)?.needs;
              const hits = preview.filter((s) => s.why.some((w) => w.endsWith(` ${r.label}`))).length;
              return (
                <motion.div key={r.id} layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -30 }}
                  className={cn("glass rounded-2xl p-4", r.enabled === false && "opacity-50")}>
                  <div className="flex flex-wrap items-center gap-3">
                    <Switch on={r.enabled !== false} onChange={(v) => setRule(r.id, { enabled: v }, true)} label={`Enable ${r.label}`} />
                    <input value={r.label} onChange={(e) => setRule(r.id, { label: e.target.value })} onBlur={() => commit()} className="min-w-0 flex-1 bg-transparent font-semibold outline-none" aria-label="Rule label" />
                    <span className="text-xs text-mute">{hits} match</span>
                    <motion.span key={r.points} initial={{ scale: 1.4 }} animate={{ scale: 1 }} className={cn("w-14 text-right font-mono text-lg font-bold", r.points > 0 ? "text-rind" : r.points < 0 ? "text-flesh" : "text-mute")}>{r.points > 0 ? "+" : ""}{r.points}</motion.span>
                    <button onClick={() => { const c = { ...draft, rules: draft.rules.filter((x) => x.id !== r.id) }; setDraft(c); commit(c); }} className="text-mute hover:text-flesh" aria-label="Delete rule"><Trash2 size={15} /></button>
                  </div>
                  <input type="range" min={-50} max={50} step={5} value={r.points} aria-label={`${r.label} weight`}
                    onChange={(e) => setRule(r.id, { points: Number(e.target.value) })} onPointerUp={() => commit()} onKeyUp={() => commit()} className="mt-3 w-full" />
                  <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_1fr_1.4fr]">
                    <Select value={r.field} onChange={(e) => setRule(r.id, { field: e.target.value }, true)} className={cn("py-1.5 text-xs", !fieldsFound(r.field) && "border-peach/50")} aria-label="Field">
                      {[...new Set([r.field, ...fields])].map((f) => <option key={f} value={f}>{f}{fieldsFound(f) ? "" : " (no data yet)"}</option>)}
                    </Select>
                    <Select value={r.op} onChange={(e) => setRule(r.id, { op: e.target.value as Op, value: parseValue(e.target.value as Op, valueText(r)) }, true)} className="py-1.5 text-xs" aria-label="Operator">
                      {OPS.map((o) => <option key={o.op} value={o.op}>{o.label}</option>)}
                    </Select>
                    {needs !== "none" && <Input defaultValue={valueText(r)} key={r.op + r.id} onBlur={(e) => setRule(r.id, { value: parseValue(r.op, e.target.value) }, true)} placeholder={needs === "range" ? "min, max" : needs === "list" ? "a, b, c" : "value"} className="py-1.5 text-xs" aria-label="Value" />}
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
          <ShimmerButton variant="ghost" className="w-full" onClick={() => {
            const c = { ...draft, rules: [...draft.rules, { id: `r${Date.now()}`, label: "New rule", field: fields.find((f) => !["name", "domain"].includes(f)) ?? "domain", op: "exists" as Op, points: 10 }] };
            setDraft(c); commit(c);
          }}><Plus size={16} /> Add rule</ShimmerButton>
        </div>

        <div className="space-y-4">
          <Card>
            <h2 className="mb-3 font-display font-bold">Tier cutoffs</h2>
            {(["A", "B"] as const).map((t) => (
              <div key={t} className="mb-3">
                <Label hint={`≥ ${draft.tiers[t]} pts`}>Tier {t}</Label>
                <input type="range" min={0} max={120} step={5} value={draft.tiers[t]} aria-label={`Tier ${t} cutoff`}
                  onChange={(e) => setDraft({ ...draft, tiers: { ...draft.tiers, [t]: Number(e.target.value) } })} onPointerUp={() => commit()} onKeyUp={() => commit()} className="w-full" />
              </div>
            ))}
          </Card>
          <Card>
            <h2 className="mb-2 font-display font-bold">Routing overrides</h2>
            <p className="mb-3 text-xs text-mute">These pull accounts out of A/B/C into their own lane.</p>
            <ul className="space-y-2 text-sm">
              {draft.overrides.map((o, i) => <li key={i} className="flex items-start gap-2"><TierBadge tier={o.tier} /><span className="text-zinc-300">{o.label || describeRule(o.rule)}</span></li>)}
              <li className="flex items-start gap-2"><TierBadge tier="CUSTOMER" /><span className="text-zinc-300">Matches your customer list</span></li>
              <li className="flex items-start gap-2"><TierBadge tier="CHECK" /><span className="text-zinc-300">Maybe a customer: a human confirms</span></li>
              <li className="flex items-start gap-2"><TierBadge tier="EXCLUDED" /><span className="text-zinc-300">On your exclude list ({ws.excludes.length})</span></li>
            </ul>
          </Card>
          <Card>
            <h2 className="mb-2 font-display font-bold">Weight log</h2>
            <ul className="max-h-56 space-y-1 overflow-y-auto text-xs text-mute">
              {ws.log.filter((l) => l.kind === "weight").slice(-12).reverse().map((l, i) => <li key={i}><span className="text-zinc-400">{l.at}</span> {l.text}</li>)}
              {!ws.log.some((l) => l.kind === "weight") && <li>No changes yet.</li>}
            </ul>
          </Card>
        </div>
      </div>

      <Modal open={ioOpen} onClose={() => setIoOpen(false)} title="Share your scoring" wide>
        <p className="mb-3 text-sm text-mute">Copy this JSON to share your rules with a teammate (no account data inside), or paste someone else's.</p>
        <Textarea value={ioText} onChange={(e) => setIoText(e.target.value)} className="min-h-72" />
        <div className="mt-4 flex justify-end gap-2">
          <ShimmerButton variant="ghost" onClick={() => download(`potluck-scoring-${today()}.json`, ioText, "application/json")}><Download size={16} /> Download</ShimmerButton>
          <ShimmerButton onClick={() => {
            try {
              const c = JSON.parse(ioText) as ScoringConfig;
              if (!Array.isArray(c.rules) || !c.tiers) throw new Error("Missing rules or tiers");
              setDraft(c); commit(c); update((w) => w); setIoOpen(false); toast("Scoring loaded");
            } catch (e) { toast(`Not valid scoring JSON: ${(e as Error).message}`, "err"); }
          }}>Load pasted JSON</ShimmerButton>
        </div>
      </Modal>
    </div>
  );
}
