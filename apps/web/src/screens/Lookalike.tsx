import { useMemo, useState } from "react";
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Sparkles, Upload, Info } from "lucide-react";
import { accountsFromCsv, accountsFromDomains, computeLift, dedupe, type FeatureDef } from "@potluck/core";
import { useWs } from "@/lib/store";
import { Card, Chip, Empty, Label, SectionTitle, Switch, Textarea } from "@/components/ui";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";
import { toast } from "@/components/watermelon/toast";

export function Lookalike() {
  const { ws, scored, update, note } = useWs();
  const [text, setText] = useState("");
  const custIds = new Set(scored.filter((s) => s.tier === "CUSTOMER").map((s) => s.account.id));
  const customers = ws.accounts.filter((a) => custIds.has(a.id));
  const others = ws.accounts.filter((a) => !custIds.has(a.id));

  const candidates = useMemo(() => {
    const out: FeatureDef[] = [];
    const keys = new Set(ws.accounts.flatMap((a) => Object.keys(a.fields)).filter((k) => !k.startsWith("_src_")));
    for (const k of [...keys].sort()) {
      const vals = ws.accounts.map((a) => a.fields[k]).filter((v) => v !== "" && v != null);
      if (!vals.length) continue;
      const numeric = vals.every((v) => typeof v === "number");
      const distinct = new Set(vals.map(String)).size;
      if (numeric) {
        const sorted = (vals as number[]).sort((a, b) => a - b);
        const q = (p: number) => sorted[Math.floor(p * (sorted.length - 1))]!;
        out.push({ field: k, buckets: [...new Set([q(0.25), q(0.5), q(0.75)].map((x) => Math.max(1, Math.round(x))))] });
      } else if (distinct <= 40) out.push({ field: k });
    }
    for (const l of new Set(ws.accounts.flatMap((a) => Object.keys(a.lists ?? {})))) if (l !== "notes" && l !== "jobs") out.push({ field: l, list: true });
    return out;
  }, [ws.accounts]);

  const on = (f: string) => ws.lookalike.defs.some((d) => d.field === f);
  const toggle = (d: FeatureDef) => update((w) => ({ ...w, lookalike: { ...w.lookalike, defs: on(d.field) ? w.lookalike.defs.filter((x) => x.field !== d.field) : [...w.lookalike.defs, d] } }));

  const addCustomers = () => {
    let list;
    try { list = text.includes(",") && text.split("\n")[0]!.match(/[a-z]/i) && /,/.test(text.split("\n")[0]!) ? accountsFromCsv(text).accounts : accountsFromDomains(text); }
    catch (e) { toast((e as Error).message, "err"); return; }
    if (!list.length) { toast("No customers found in that text", "err"); return; }
    update((w) => ({ ...w, accounts: dedupe([...w.accounts, ...list]), customers: [...w.customers, ...list.map((a) => ({ name: a.name, domain: a.domain }))] }));
    note(`Added ${list.length} won customers for lookalike scoring`);
    toast(`${list.length} customers added. They're excluded from outreach automatically.`);
    setText("");
  };

  const run = () => {
    const lifts = computeLift(customers, others, ws.lookalike.defs);
    update((w) => ({ ...w, lookalike: { ...w.lookalike, lifts } }));
    note(`Lookalike rebuilt from ${customers.length} customers: top feature ${lifts[0]?.feature ?? "none"}`);
    toast(lifts.length ? `Learned ${lifts.length} patterns from your customers` : "Not enough overlap yet (needs 3+ accounts per feature)", lifts.length ? "ok" : "info");
  };

  const chart = ws.lookalike.lifts.slice(0, 8).concat(ws.lookalike.lifts.length > 8 ? ws.lookalike.lifts.slice(-4) : []);

  return (
    <div>
      <SectionTitle title="Lookalike lab" sub="Show Potluck who already bought. It learns which traits over-index among your customers and blends that into every score." />
      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <div className="space-y-6">
          <Card>
            <h2 className="mb-1 font-display font-bold">1 · Your won customers <Chip className="ml-1">{ws.customers.length}</Chip></h2>
            <p className="mb-3 text-sm text-mute">Paste domains (one per line) or a CSV with company + domain columns. Customers are never drafted.</p>
            <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={"customer-one.com\ncustomer-two.io"} />
            <ShimmerButton className="mt-3" variant="ghost" onClick={addCustomers} disabled={!text.trim()}><Upload size={16} /> Add customers</ShimmerButton>
          </Card>
          <Card>
            <h2 className="mb-1 font-display font-bold">2 · Traits to compare</h2>
            <p className="mb-3 text-sm text-mute">Numbers are bucketed automatically.</p>
            <div className="space-y-2">
              {candidates.length === 0 && <p className="text-sm text-mute">Import or enrich accounts first.</p>}
              {candidates.map((d) => (
                <div key={d.field} className="flex items-center justify-between gap-3 text-sm">
                  <span>{d.field} <span className="text-xs text-mute">{d.list ? "(list)" : d.buckets ? `(buckets ${d.buckets.join(" / ")})` : ""}</span></span>
                  <Switch on={on(d.field)} onChange={() => toggle(d)} label={d.field} />
                </div>
              ))}
            </div>
          </Card>
          <Card>
            <Label hint={`${Math.round(ws.lookalike.weight * 100)}%`}>Blend weight</Label>
            <input type="range" min={0} max={1} step={0.05} value={ws.lookalike.weight} onChange={(e) => update((w) => ({ ...w, lookalike: { ...w.lookalike, weight: Number(e.target.value) } }))} className="w-full" aria-label="Blend weight" />
            <p className="mt-2 text-xs text-mute">blend = score + (lookalike percentile − 50) × weight</p>
            <ShimmerButton className="mt-4 w-full" onClick={run} disabled={customers.length < 2 || !ws.lookalike.defs.length}><Sparkles size={16} /> Learn from {customers.length} customers</ShimmerButton>
          </Card>
        </div>
        <Card>
          <h2 className="mb-3 font-display text-lg font-bold">What your buyers have in common</h2>
          {ws.lookalike.lifts.length === 0 ? <Empty icon="🔬" title="Nothing learned yet">Add at least 2 customers that are in your account list, pick traits, then hit Learn.</Empty> : (
            <>
              <div className="h-96">
                <ResponsiveContainer>
                  <BarChart data={chart} layout="vertical" margin={{ left: 20, right: 10 }}>
                    <XAxis type="number" stroke="#8a849c" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis type="category" dataKey="feature" stroke="#8a849c" fontSize={11} width={150} tickLine={false} axisLine={false} />
                    <Tooltip cursor={{ fill: "rgba(127,127,127,0.08)" }} contentStyle={{ background: "var(--ink-2)", border: "1px solid var(--line)", color: "var(--fg)", borderRadius: 12, fontSize: 12 }}
                      formatter={(v, _n, p) => [`${v} (customers ${(p.payload as { customers: number }).customers}, others ${(p.payload as { others: number }).others})`, "log-lift"]} />
                    <Bar dataKey="lift" radius={[0, 6, 6, 0]} animationDuration={900}>{chart.map((l) => <Cell key={l.feature} fill={l.lift >= 0 ? "#12a866" : "#e8264b"} />)}</Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <p className="mt-4 flex gap-2 rounded-xl border border-peach/30 bg-peach/5 p-3 text-xs text-zinc-300"><Info size={16} className="shrink-0 text-peach" /> This shows who <b>bought</b>, not who replies to cold email. Treat it as a tiebreaker, not gospel.</p>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
