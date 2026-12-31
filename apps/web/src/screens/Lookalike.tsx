import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { Plus, Sparkles, Check, X } from "lucide-react";
import { accountsFromCsv, accountsFromDomains, alike, computeLift, dedupe, features, isProspect, sayName, type FeatureDef, type ScoredAccount } from "@potluck/core";
import { useWs } from "@/lib/store";
import { go } from "@/lib/router";
import { openAccounts } from "@/lib/openOn";
import { cn } from "@/lib/utils";
import { CHARTER, nameOf, pct } from "@/components/Fields";
import { Card, Chip, Empty, SectionTitle, Textarea, TierBadge } from "@/components/ui";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";
import { toast } from "@/components/watermelon/toast";

/** Different for every company, or about the record and not the company: nothing to share. */
const NOT_TRAITS = new Set(["place_id", "phone", "address", "email", "contact", "contact_source", "contact_linkedin", "contact_checked", "ncua_charter", "phone_for", "email_for", "email_likely", "email_style", "main_phone", "contact_page", "contact_page_for", "about", "linkedin", "careers_page", "acquired", "legal_name", "bank_facts_date", "fdic_cert", "trigger", "trigger_date", "email_subject", "email_body", "app_name", "app_updated", "npm_top", "github_org"]);
/** "loan_growth_pct=8-14" → "Loan growth, 1 year: 8-14%". */
const nice = (f: string) => { const [k = "", v = ""] = f.split(/=(.*)/s); return pct(nameOf(k), CHARTER[v.toUpperCase()] && k === "charter_type" ? CHARTER[v.toUpperCase()] : (/^[a-z]{2}$/.test(v) ? v.toUpperCase() : k === "core_provider" ? v.replace(/^./, (c) => c.toUpperCase()).replace(/ ./g, (c) => c.toUpperCase()) : v).replace(/\d{5,}/g, (n) => Number(n).toLocaleString("en-US", { notation: "compact" }))).join(": "); };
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
    const keys = new Set(ws.accounts.flatMap((a) => Object.keys(a.fields)).filter((k) => !k.startsWith("_src_") && !NOT_TRAITS.has(k)));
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
  // The ones in use when the page opened go first, and stay put while you tap.
  const [first] = useState(() => new Set(ws.lookalike.defs.map((d) => d.field))), [allTraits, setAllTraits] = useState(false);
  const traits = [...candidates.filter((d) => first.has(d.field)), ...candidates.filter((d) => !first.has(d.field))];
  const hidden = first.size && !allTraits && traits.length > first.size + 6 ? traits.filter((d) => !first.has(d.field) && !on(d.field)) : [];

  const addCustomers = () => {
    let list;
    try { list = parseCustomers(text); }
    catch (e) { toast((e as Error).message, "err"); return; }
    if (!list.length) { toast("No domains found", "err"); return; }
    update((w) => {
      const seen = new Set(w.customers.map((c) => (c.domain || c.name).toLowerCase()));
      const fresh = list.filter((a) => { const k = (a.domain || a.name).toLowerCase(); return !seen.has(k) && !!seen.add(k); });
      return { ...w, accounts: dedupe(w.accounts, list), customers: [...w.customers, ...fresh.map((a) => ({ name: a.name, domain: a.domain }))] };
    });
    const had = new Set(ws.customers.map((c) => (c.domain || c.name).toLowerCase())), added = new Set(list.map((a) => (a.domain || a.name).toLowerCase()).filter((k) => !had.has(k))).size;
    if (added) note(`Added ${added} won customers for lookalike scoring`);
    toast(added ? `${added} added` : "Already customers", added ? "ok" : "info");
    setText("");
  };

  const run = (defs = ws.lookalike.defs) => {
    const lifts = computeLift(customers, others, defs), shared = lifts.filter((l) => l.lift > 0).length;
    update((w) => ({ ...w, lookalike: { ...w.lookalike, defs, lifts } }));
    note(`Lookalike rebuilt from ${customers.length} customers: top feature ${lifts[0]?.feature ?? "none"}`);
    toast(shared ? `${shared} shared trait${shared === 1 ? "" : "s"}` : "Nothing in common yet", shared ? "ok" : "info");
  };

  const [allCustomers, setAll] = useState(false);
  const lifts = ws.lookalike.lifts;
  const common = lifts.filter((l) => l.lift > 0).slice(0, 6);
  const rare = lifts.filter((l) => l.lift < 0).slice(-3).reverse();
  const maxLift = common[0]?.lift || 1;
  // How much of what customers share each one has, and which traits those are.
  const good = useMemo(() => new Map(lifts.filter((l) => l.lift > 0).map((l) => [l.feature, l.lift])), [lifts]);
  const shares = (s: ScoredAccount) => features(s.account, ws.lookalike.defs).filter((f) => good.has(f)).sort((a, b) => good.get(b)! - good.get(a)!);
  const matches = useMemo(() => scored.filter((s) => s.lookalikePct != null && ["A", "B", "C"].includes(s.tier) && (!good.size || shares(s).length > 0))
    .map((s) => ({ s, match: alike(s.account, lifts, ws.lookalike.defs) }))
    .sort((a, b) => b.match - a.match || (b.s.lookalikePct ?? 0) - (a.s.lookalikePct ?? 0)).slice(0, 10), [scored, good]);
  const why = customers.length < 2 ? `Customers ${customers.length}/2` : !ws.lookalike.defs.length ? "Traits 0" : "";

  if (!ws.accounts.length) {
    return (
      <div>
        <SectionTitle title="Similar" doc="similar" />
        <Empty title="No companies yet">
          <ShimmerButton className="mt-2" onClick={() => go("accounts")}><Plus size={16} /> Add companies</ShimmerButton>
        </Empty>
      </div>
    );
  }

  return (
    <div>
      <SectionTitle title="Similar" doc="similar" />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <Card className="space-y-5 self-start">
          <div>
            <h2 className="mb-2 flex items-center justify-between font-display font-bold">Your customers <Chip>{ws.customers.length}</Chip></h2>
            <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={"customer-one.com\ncustomer-two.io"} aria-label="Customer domains" className="min-h-20" />
            <ShimmerButton size="sm" className="mt-2" variant="ghost" onClick={addCustomers} disabled={!text.trim()}><Plus size={14} /> Add</ShimmerButton>
            {ws.customers.length > 0 && (
              <ul aria-label="Your customers" className="mt-3 flex flex-wrap gap-1.5">
                {(allCustomers ? ws.customers : ws.customers.slice(0, 12)).map((c) => {
                  const label = c.name || c.domain || "";
                  return <li key={`${c.domain ?? ""}|${c.name ?? ""}`} className="inline-flex max-w-full items-center gap-0.5 rounded-md bg-ink-3 py-0.5 pr-0.5 pl-2 text-xs font-medium"><span className="truncate" title={c.domain}>{label}</span>
                    <button type="button" aria-label={`Remove ${label}`} title="Not a customer" className="tap-icon rounded p-1 text-mute hover:text-flesh" onClick={() => { update((w) => ({ ...w, customers: w.customers.filter((x) => x !== c && !(x.name === c.name && x.domain === c.domain)) })); toast(`${label} is no longer a customer`); }}><X size={12} /></button></li>;
                })}
                {ws.customers.length > 12 && !allCustomers && <li><button type="button" className="tap px-1.5 py-0.5 text-xs font-semibold text-rind hover:underline" onClick={() => setAll(true)}>+{ws.customers.length - 12} more</button></li>}
              </ul>
            )}
          </div>

          <div>
            <h2 className="mb-2 font-display font-bold">Match on</h2>
            {candidates.length === 0 ? <p className="text-sm text-mute">No traits</p> : (
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Traits">
                {traits.filter((d) => !hidden.includes(d)).map((d) => {
                  const active = on(d.field);
                  return (
                    <button key={d.field} onClick={() => toggle(d)} aria-pressed={active}
                      className={cn("inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
                        active ? "border-rind bg-rind/10 text-rind" : "border-line bg-ink-2 text-mute hover:text-fg")}>
                      {active && <Check size={12} />}{nameOf(d.field)}
                    </button>
                  );
                })}
                {!!hidden.length && <button type="button" onClick={() => setAllTraits(true)} className="tap px-2 py-1.5 text-xs font-semibold text-rind hover:underline">+{hidden.length} more</button>}
              </div>
            )}
          </div>

          <label className="block">
            <span className="mb-1 flex items-baseline justify-between text-sm font-semibold">Weight in ranking <span className="font-mono tabular-nums">{Math.round(ws.lookalike.weight * 100)}%</span></span>
            <input type="range" min={0} max={1} step={0.05} value={ws.lookalike.weight} onChange={(e) => update((w) => ({ ...w, lookalike: { ...w.lookalike, weight: Number(e.target.value) } }))} className="w-full" aria-label="Weight in ranking" />
          </label>

          <div>
            <ShimmerButton className="w-full" onClick={() => run()} disabled={!!why}><Sparkles size={16} /> Find similar</ShimmerButton>
            {why && <p className="mt-1.5 text-center text-xs text-mute">{why}</p>}
          </div>
        </Card>

        <div className="space-y-6">
          <Card>
            <h2 className="mb-3 font-display text-lg font-bold">Most similar</h2>
            {!matches.length ? <Empty title="No matches yet" /> : !good.size ? (
              <Empty title={lifts.length ? "Nothing in common yet" : "No matches yet"}>
                {!!lifts.length && <>Your customers don't share these traits more than anyone else does.
                  {ws.lookalike.defs.length < candidates.length && <span className="mt-3 block"><ShimmerButton size="sm" onClick={() => run(candidates)}>Try every trait</ShimmerButton></span>}</>}
              </Empty>
            ) : (
              <ol className="divide-y divide-line">
                {matches.map(({ s, match }) => (
                  <li key={s.account.id} className="relative flex items-center gap-3 rounded-lg py-2 hover:bg-ink-3/60">
                    <TierBadge tier={s.tier} />
                    <div className="min-w-0 flex-1">
                      <button type="button" className="line-clamp-2 text-left font-semibold after:absolute after:inset-0 after:content-['']" title={s.account.name} onClick={() => openAccounts("all", s.account.id, isProspect(s) ? "prospects" : "accounts")}>{sayName(s.account.name)}</button>
                      <div className="truncate text-xs text-mute" title={shares(s).map(nice).join("\n")}>{shares(s).slice(0, 1).map(nice)[0] ?? "Nothing in common yet"}</div>
                    </div>
                    <div className="shrink-0 text-right" title="How much of what your customers have in common this company has too">
                      <div className="font-display text-lg leading-tight font-bold tabular-nums">{match}% <span className="text-xs font-medium text-mute">alike</span></div>
                      <span className="text-xs font-semibold text-rind tabular-nums">{shares(s).length} shared</span>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Card>

          {!!lifts.length && (
            <Card>
              <h2 className="mb-3 font-display text-lg font-bold">Shared traits</h2>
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
