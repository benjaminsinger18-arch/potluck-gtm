import { AnimatePresence } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Plus, RefreshCw, Search } from "lucide-react";
import { STATES, dedupe, scoreAll, type Account, type ScoredAccount } from "@potluck/core";
import { SELLER_HOSTS, SELLER_PRODUCTS, loadSellers, matchOwn } from "@potluck/sources";
import { withFeature } from "@/lib/egress";
import { useWs } from "@/lib/store";
import { sourceCache } from "@/lib/vault";
import { cn } from "@/lib/utils";
import { Empty, Input, Select } from "@/components/ui";
import { CompanyPanel, H3 } from "@/components/CompanyPanel";
import { CompanyTable } from "@/components/CompanyTable";
import { FieldList } from "@/components/Fields";
import { TurnOn } from "@/components/TurnOn";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";
import { toast } from "@/components/watermelon/toast";
import { PickBar } from "./Hunt";

/** Everyone who sells a product to US schools, from public purchase records. */
export function Resellers() {
  const { ws, update, note } = useWs();
  const [product, setProduct] = useState("Transceiver");
  const [list, setList] = useState<Account[] | null>(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [state, setState] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [seen, setSeen] = useState<string | null>(null);
  const [limit, setLimit] = useState(100);
  const [ask, setAsk] = useState(false);
  const run = useRef<AbortController | null>(null);
  const on = ws.finders.includes("sellers");

  const load = useCallback(async () => {
    run.current?.abort();
    const ctl = new AbortController();
    run.current = ctl;
    setList(null); setError("");
    try {
      const l = await withFeature("find", () => loadSellers({ fetch: window.fetch.bind(window), cache: sourceCache, signal: ctl.signal }, product));
      if (!ctl.signal.aborted) setList(l);
    } catch { if (!ctl.signal.aborted) setError("No answer"); }
    finally { void sourceCache.flush().catch(() => undefined); }
  }, [product]);
  useEffect(() => {
    if (!on) return;
    const t = setTimeout(() => void load(), 0);
    return () => { clearTimeout(t); run.current?.abort(); };
  }, [on, load]);

  const rows = useMemo(() => {
    const own = matchOwn(list ?? [], ws.accounts), words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return scoreAll((list ?? []).filter((a) => !own.has(a.id) && (!state || a.fields.state === state) && words.every((w) => `${a.name} ${a.domain ?? ""} ${a.fields.city ?? ""}`.toLowerCase().includes(w))), ws.config, { customers: ws.customers, excludes: ws.excludes })
      .filter((s) => s.tier !== "CUSTOMER" && s.tier !== "EXCLUDED").sort((a, b) => b.fit - a.fit || b.score - a.score || (Number(b.account.fields.school_buyers) || 0) - (Number(a.account.fields.school_buyers) || 0));
  }, [list, q, state, ws.accounts, ws.config, ws.customers, ws.excludes]);
  const shown = rows.slice(0, limit), chosen = shown.filter((s) => picked.has(s.account.id)), look = seen ? rows.find((s) => s.account.id === seen) : undefined;
  const keep = (l: ScoredAccount[]) => {
    update((w) => ({ ...w, accounts: dedupe(w.accounts, l.map((s) => ({ ...s.account, prospect: true }))) }));
    note(`Added ${l.length} resellers from Find`); toast(`${l.length} added`); setPicked(new Set());
  };

  return (
    <div className={cn(chosen.length > 0 && "pb-20")}>
      <TurnOn open={ask} onClose={() => setAsk(false)} hosts={SELLER_HOSTS} onOk={() => { update((w) => ({ ...w, finders: [...new Set([...w.finders, "sellers"])] })); note("School purchases turned on", "decision"); setAsk(false); }} />
      {!on ? <Empty icon={<Search size={20} />} title="Who sells IT gear to US schools" action={<ShimmerButton onClick={() => setAsk(true)}>Show them</ShimmerButton>} /> : (
        <>
          <div className="mb-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_11rem_11rem]">
            <Input type="search" aria-label="Search resellers" placeholder="Name or city" value={q} onChange={(e) => { setQ(e.target.value); setLimit(100); }} />
            <Select aria-label="Product" value={product} onChange={(e) => { setProduct(e.target.value); setPicked(new Set()); }}>{SELLER_PRODUCTS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</Select>
            <Select aria-label="State" value={state} onChange={(e) => { setState(e.target.value); setLimit(100); }}><option value="">All US</option>{STATES.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}</Select>
          </div>
          {error ? <Empty icon={<RefreshCw size={20} />} title={error} action={<ShimmerButton onClick={() => void load()}>Retry</ShimmerButton>} />
            : !list ? <div role="status" aria-label="Loading" className="panel h-48 animate-pulse rounded-2xl" /> : (
              <section aria-label="Results">
                <h2 className="mb-3 text-base font-semibold" aria-live="polite">{rows.length.toLocaleString()} {rows.length === 1 ? "company" : "companies"}</h2>
                {!rows.length ? <Empty icon={<Search size={20} />} title="No matches" /> : (
                  <div className="panel overflow-hidden rounded-2xl">
                    <CompanyTable rows={shown} icons={!!ws.icons} open={seen} onOpen={setSeen} picked={picked} onPick={(id) => setPicked((p) => { const n = new Set(p); if (!n.delete(id)) n.add(id); return n; })}
                      onAll={() => setPicked(chosen.length === shown.length ? new Set() : new Set(shown.map((s) => s.account.id)))} />
                    {rows.length > limit && <div className="border-t border-line p-2 text-center"><ShimmerButton size="sm" variant="ghost" onClick={() => setLimit((n) => n + 100)}>Show more</ShimmerButton></div>}
                  </div>
                )}
                <p className="mt-3 text-xs text-mute">From <a className="underline hover:text-rind" href="https://opendata.usac.org" target="_blank" rel="noreferrer noopener">USAC open data</a></p>
              </section>
            )}
        </>
      )}
      <PickBar n={chosen.length} onClear={() => setPicked(new Set())} onAdd={() => keep(chosen)} />
      <AnimatePresence>{look && (
        <CompanyPanel key={look.account.id} s={look} icons={!!ws.icons} onClose={() => setSeen(null)}>
          <H3>Fields</H3>
          <FieldList a={look.account} />
          <div className="mt-6 border-t border-line pt-4"><ShimmerButton size="sm" onClick={() => { keep([look]); setSeen(null); }}><Plus size={14} /> Add to Prospects</ShimmerButton></div>
        </CompanyPanel>
      )}</AnimatePresence>
    </div>
  );
}
