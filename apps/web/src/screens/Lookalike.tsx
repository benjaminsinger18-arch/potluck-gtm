import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { Plus, Sparkles, Check } from "lucide-react";
import { accountsFromCsv, accountsFromDomains, computeLift, dedupe, type FeatureDef } from "@potluck/core";
import { useWs } from "@/lib/store";
import { go } from "@/lib/router";
import { cn } from "@/lib/utils";
import { Card, Chip, Empty, SectionTitle, Textarea, TierBadge } from "@/components/ui";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";
import { toast } from "@/components/watermelon/toast";

/** "employees=50-199" → "employees 50-199". */
const nice = (f: string) => f.replace("=", " ");
const times = (lift: number) => { const x = Math.exp(lift); return x >= 10 ? `${Math.round(x)}×` : `${x.toFixed(1)}×`; };

/** CSV only when the first line has a header-like cell (no dot). "a.com, b.io" stays a domain list. */
function parseCustomers(text: string) {
  const first = text.split("\n")[0] ?? "";
  const isCsv = first.includes(",") && first.split(",").some((c) => c.trim() && !c.includes("."));
  return isCsv ? accountsFromCsv(text).accounts : accountsFromDomains(text);
}

export function Lookalike() {
  const { ws, scored, update, note } = useWs();
  const [text, setText] = useState("");
  const custIds = new Set(scored.filter((s) => s.tier === "CUSTOMER").map((s) => s.account.id));
  const customers = ws.accounts.filter((a) => custIds.has(a.id));
  const others = ws.accounts.filter((a) => !custIds.has(a.id));

  const candidates = useMemo(() => {
    const out: FeatureDef[] = [];
    const keys = new Set(ws.accounts.flatMap((a) => Object.keys(a.fields)).filter((k) => !k.startsWith("_src_") && !["place_id", "phone", "address"].includes(k)));
    for (const k of [...keys].sort()) {
      const vals = ws.accounts.map((a) => a.fields[k]).filter((v) => v !== "" && v != null);
      if (!vals.length) continue;
      // Mostly numbers: group into ranges, ignoring the odd text cell.
      const nums = vals.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
      const numeric = nums.length >= 2 && nums.length >= vals.length * 0.8;
      const distinct = new Set(vals.map(String)).size;
      if (numeric) {
        const sorted = nums.sort((a, b) => a - b);
        const q = (p: number) => sorted[Math.floor(p * (sorted.length - 1))]!;
        out.push({ field: k, buckets: [...new Set([q(0.25), q(0.5), q(0.75)].map((x) => Math.max(1, Math.round(x))))] });
      } else if (distinct <= 40) out.push({ field: k });
    }
    for (const l of new Set(ws.accounts.flatMap((a) => Object.keys(a.lists ?? {})))) if (l !== "notes" && l !== "jobs") out.push({ field: l, list: true });
    return out;
  }, [ws.accounts]);

  const toggle = (d: FeatureDef) => update((w) => {
    const has = w.lookalike.defs.some((x) => x.field === d.field);
    return { ...w, lookalike: { ...w.lookalike, defs: has ? w.lookalike.defs.filter((x) => x.field !== d.field) : [...w.lookalike.defs, d] } };
  });
  const on = (f: string) => ws.lookalike.defs.some((d) => d.field === f);

  const addCustomers = () => {
    let list;
    try { list = parseCustomers(text); }
    catch (e) { toast((e as Error).message, "err"); return; }
    if (!list.length) { toast("No domains found", "err"); return; }
    update((w) => {
      const seen = new Set(w.customers.map((c) => (c.domain || c.name).toLowerCase()));
      const fresh = list.filter((a) => !seen.has((a.domain || a.name).toLowerCase()));
      return { ...w, accounts: dedupe(w.accounts, list), customers: [...w.customers, ...fresh.map((a) => ({ name: a.name, domain: a.domain }))] };
    });
    note(`Added ${list.length} won customers for lookalike scoring`);
    toast(`${list.length} added`);
    setText("");
  };

  const run = () => {
    const lifts = computeLift(customers, others, ws.lookalike.defs);
    update((w) => ({ ...w, lookalike: { ...w.lookalike, lifts } }));
    note(`Lookalike rebuilt from ${customers.length} customers: top feature ${lifts[0]?.feature ?? "none"}`);
    toast(`${lifts.length} patterns`, lifts.length ? "ok" : "info");
  };

  const lifts = ws.lookalike.lifts;
  const common = lifts.filter((l) => l.lift > 0).slice(0, 6);
  const rare = lifts.filter((l) => l.lift < 0).slice(-3).reverse();
  const maxLift = common[0]?.lift || 1;
  const matches = useMemo(() => scored.filter((s) => s.lookalikePct != null && ["A", "B", "C"].includes(s.tier))
    .sort((a, b) => (b.lookalikePct ?? 0) - (a.lookalikePct ?? 0)).slice(0, 10), [scored]);
  const why = customers.length < 2 ? `Customers ${customers.length}/2` : !ws.lookalike.defs.length ? "Traits 0" : "";

  if (!ws.accounts.length) {
    return (
      <div>
        <SectionTitle title="Find similar" doc="similar" />
        <Empty icon="🍀" title="No companies yet">
          <ShimmerButton className="mt-2" onClick={() => go("accounts")}><Plus size={16} /> Add companies</ShimmerButton>
        </Empty>
      </div>
    );
  }

  return (
    <div>
      <SectionTitle title="Find similar" doc="similar" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <Card className="space-y-5 self-start">
          <div>
            <h2 className="mb-2 flex items-center justify-between font-display font-bold">Your customers <Chip>{ws.customers.length}</Chip></h2>
            <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={"customer-one.com\ncustomer-two.io"} aria-label="Customer domains" className="min-h-20" />
            <ShimmerButton size="sm" className="mt-2" variant="ghost" onClick={addCustomers} disabled={!text.trim()}><Plus size={14} /> Add</ShimmerButton>
          </div>

          <div>
            <h2 className="mb-2 font-display font-bold">Match on</h2>
            {candidates.length === 0 ? <p className="text-sm text-mute">No traits</p> : (
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Traits">
                {candidates.map((d) => {
                  const active = on(d.field);
                  return (
                    <button key={d.field} onClick={() => toggle(d)} aria-pressed={active}
                      className={cn("inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
                        active ? "border-rind bg-rind/10 text-rind" : "border-line bg-ink-2 text-mute hover:text-fg")}>
                      {active && <Check size={12} />}{d.field}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <label className="block">
            <span className="mb-1 flex items-baseline justify-between text-sm font-semibold">Weight in ranking <span className="font-mono tabular-nums">{Math.round(ws.lookalike.weight * 100)}%</span></span>
            <input type="range" min={0} max={1} step={0.05} value={ws.lookalike.weight} onChange={(e) => update((w) => ({ ...w, lookalike: { ...w.lookalike, weight: Number(e.target.value) } }))} className="w-full" aria-label="Weight in ranking" />
          </label>

          <div>
            <ShimmerButton className="w-full" onClick={run} disabled={!!why}><Sparkles size={16} /> Find similar</ShimmerButton>
            {why && <p className="mt-1.5 text-center text-xs text-mute">{why}</p>}
          </div>
        </Card>

        <div className="space-y-6">
          <Card>
            <h2 className="mb-3 font-display text-lg font-bold">Most similar</h2>
            {!lifts.length || !matches.length ? <Empty icon="🔍" title="No matches yet" /> : (
              <ol className="divide-y divide-line">
                {matches.map((s) => (
                  <li key={s.account.id} className="flex items-center gap-3 py-2">
                    <TierBadge tier={s.tier} />
                    <span className="min-w-0 flex-1 truncate font-semibold">{s.account.name}</span>
                    <div className="hidden h-1.5 w-24 overflow-hidden rounded-full bg-ink-3 sm:block">
                      <motion.div className="h-full rounded-full bg-rind" initial={{ width: 0 }} animate={{ width: `${s.lookalikePct}%` }} />
                    </div>
                    <span className="w-12 text-right font-mono text-sm font-bold tabular-nums text-rind">{s.lookalikePct}%</span>
                  </li>
                ))}
              </ol>
            )}
          </Card>

          {!!lifts.length && (
            <Card>
              <h2 className="mb-3 font-display text-lg font-bold">What customers share</h2>
              <ul className="space-y-2">
                {common.map((l) => (
                  <li key={l.feature} className="text-sm" title={`${l.customers} customers, ${l.others} others`}>
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="truncate">{nice(l.feature)}</span>
                      <span className="shrink-0 font-mono font-bold tabular-nums text-rind">{times(l.lift)}</span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ink-3">
                      <motion.div className="h-full rounded-full bg-rind" initial={{ width: 0 }} animate={{ width: `${(l.lift / maxLift) * 100}%` }} />
                    </div>
                  </li>
                ))}
                {!common.length && <li className="text-sm text-mute">None</li>}
              </ul>
              {!!rare.length && (
                <p className="mt-4 text-xs text-mute">Rare: {rare.map((l) => nice(l.feature)).join(", ")}</p>
              )}
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
