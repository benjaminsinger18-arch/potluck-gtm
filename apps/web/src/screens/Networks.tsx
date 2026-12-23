import { AnimatePresence, motion } from "motion/react";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, Globe, MapPin, Plus, RefreshCw, Search, Sparkles, X } from "lucide-react";
import { STATES, applyLookalike, computeLift, dedupe, getPack, scoreAll, type Account, type FeatureDef, type ScoredAccount } from "@potluck/core";
import { NETWORK_HOSTS, NETWORK_TYPES, TooSoon, fillFrom, loadNetworks, matchOwn } from "@potluck/sources";
import { useWs } from "@/lib/store";
import { sourceCache } from "@/lib/vault";
import { BlockedError, withFeature } from "@/lib/egress";
import { session, type NetworkSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { Card, Chip, Empty, IconButton, Input, ScoreBar, SectionTitle, Segmented, Select, TierBadge } from "@/components/ui";
import { TurnOn } from "@/components/TurnOn";
import { CompanyPanel, H3 } from "@/components/CompanyPanel";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";
import { toast } from "@/components/watermelon/toast";

const PACK = getPack("infra-network");
const SIGNALS: { id: string; label: string; test: (a: Account) => boolean }[] = [
  { id: "new", label: "New ports", test: (a) => Number(a.fields.new_ports) > 0 },
  { id: "100", label: "100G", test: (a) => Number(a.fields.max_port_g) >= 100 },
  { id: "400", label: "400G", test: (a) => Number(a.fields.max_port_g) >= 400 },
];
const TRAITS: FeatureDef[] = [{ field: "net_type" }, { field: "footprint", buckets: [1, 3, 10, 30] }, { field: "max_port_g", buckets: [10, 100, 400] }, { field: "state" }];
/** Fewer matches than this say nothing about what your companies have in common. */
const ENOUGH = 5;
const EMPTY: Omit<NetworkSession, "list"> = { q: "", type: "", state: "", signal: "", tier: "", sort: "like" };
const TYPE = new Map(NETWORK_TYPES.map((t) => [t.id, t.label.replace(/ies$/, "y").replace(/s$/, "")]));

function Pill({ on, onClick, children, count }: { on: boolean; onClick: () => void; children: string; count?: number }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick}
      className={cn("inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors", on ? "border-rind bg-rind/10 text-rind" : "border-line bg-ink-2 text-mute hover:text-fg")}>
      {on && <Check size={12} aria-hidden />}{children}{count !== undefined && <span className="font-mono tabular-nums opacity-80">{count.toLocaleString()}</span>}
    </button>
  );
}

const facts = (a: Account) => {
  const f = a.fields, n = (v: unknown, one: string, many = `${one}s`) => (Number(v) > 0 ? `${v} ${Number(v) === 1 ? one : many}` : "");
  return [TYPE.get(String(f.net_type)) ?? f.net_type, [f.city, f.state].filter(Boolean).join(", "), n(f.footprint, "site"), Number(f.max_port_g) > 0 ? `${f.max_port_g}G` : ""].filter(Boolean).join(" · ");
};

const details = (a: Account): [string, string][] => {
  const f = a.fields, g = (v: unknown) => (Number(v) > 0 ? `${Number(v).toLocaleString()}G` : "");
  return ([
    ["Type", TYPE.get(String(f.net_type)) ?? String(f.net_type ?? "")], ["Place", [f.city, f.state].filter(Boolean).join(", ")],
    ["Exchanges", String(f.ix_count || "")], ["Data centers", String(f.fac_count || f.data_centers || "")],
    ["Fastest port", g(f.max_port_g)], ["All fast ports", g(f.total_port_g)], ["New ports, 6 months", String(f.new_ports || "")], ["Traffic", String(f.traffic ?? "")],
  ] as [string, string][]).filter(([, v]) => v);
};

export function Networks({ onLocal }: { onLocal: () => void }) {
  const { ws, update, note } = useWs();
  const [list, setList] = useState<Account[] | null>(session.networks?.list ?? null);
  const [f, setF] = useState<Omit<NetworkSession, "list">>(() => (session.networks ? { ...session.networks } : EMPTY));
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ask, setAsk] = useState(false);
  const [limit, setLimit] = useState(100);
  const [seen, setSeen] = useState<string | null>(null);
  const run = useRef<AbortController | null>(null);
  const on = ws.finders.includes("networks");
  const set = (p: Partial<typeof f>) => { setF((x) => ({ ...x, ...p })); setLimit(100); };

  useEffect(() => () => run.current?.abort(), []);
  useEffect(() => { if (list) session.networks = { ...f, list }; }, [f, list]);

  const load = useCallback(async () => {
    run.current?.abort();
    const ctl = new AbortController();
    run.current = ctl;
    setBusy(true); setError("");
    try {
      const l = await withFeature("find", () => loadNetworks({ fetch: window.fetch.bind(window), cache: sourceCache, signal: ctl.signal }));
      if (ctl.signal.aborted) return;
      setList(l);
    } catch (e) {
      if (!ctl.signal.aborted) setError(e instanceof BlockedError ? "Source is off" : e instanceof TooSoon ? `PeeringDB's hourly limit. ${e.message}` : "No answer");
    } finally { void sourceCache.flush().catch(() => undefined); if (run.current === ctl) { run.current = null; setBusy(false); } }
  }, []);
  // Once the source is on, the list is just there. The delay lets a new permission take effect first.
  useEffect(() => {
    if (!on || list) return;
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [on, list, load]);

  const own = useMemo(() => matchOwn(list ?? [], ws.accounts), [list, ws.accounts]);
  // "Like yours" compares with your companies, not with prospects you saved.
  const yours = useMemo(() => { const p = new Set(ws.accounts.filter((a) => a.prospect).map((a) => a.id)); return new Set([...own].filter(([, id]) => !p.has(id)).map(([n]) => n)); }, [own, ws.accounts]);
  const like = yours.size >= ENOUGH;
  /** Every network, scored. `fit` is without the lookalike part. */
  const [scored, fit] = useMemo((): [ScoredAccount[], Map<string, number>] => {
    if (!list) return [[], new Map()];
    const s = scoreAll(list, ws.packId === PACK.id ? ws.config : PACK.scoring, { customers: ws.customers, excludes: ws.excludes }).filter((x) => x.tier !== "EXCLUDED");
    const plain = new Map(s.map((x) => [x.account.id, x.fit]));
    if (!like) return [s, plain];
    return [applyLookalike(s, computeLift(list.filter((a) => yours.has(a.id)), list.filter((a) => !yours.has(a.id)), TRAITS), TRAITS), plain];
  }, [list, ws.customers, ws.excludes, ws.packId, ws.config, yours, like]);
  const sort = f.sort === "like" && !like ? "fit" : f.sort;
  const value = (s: ScoredAccount) => (sort === "like" ? s.fit : fit.get(s.account.id) ?? s.fit);

  // Counts on the buttons follow the search box and state, not each other.
  const base = useMemo(() => {
    const words = f.q.toLowerCase().trim().replace(/^as(?=\d+$)/, "").split(/\s+/).filter(Boolean);
    return scored.filter(({ account: a, tier }) => {
      // Never offer a company you already have, or one on your customer list.
      if (own.has(a.id) || tier === "CUSTOMER" || (f.state && a.fields.state !== f.state)) return false;
      if (!words.length) return true;
      const hay = `${a.name} ${a.domain ?? ""} ${a.fields.city ?? ""} ${a.fields.asn ?? ""}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    });
  }, [scored, f.q, f.state, own]);
  const signal = SIGNALS.find((s) => s.id === f.signal);
  const typed = useMemo(() => base.filter(({ account: a }) => (!f.type || a.fields.net_type === f.type) && (!signal || signal.test(a))), [base, f.type, signal]);
  const rows = useMemo(() => typed.filter((s) => !f.tier || s.tier === f.tier)
    .sort((a, b) => (sort === "name" ? 0 : Number(a.tier === "ENTERPRISE") - Number(b.tier === "ENTERPRISE") || value(b) - value(a) || b.score - a.score) || a.account.name.localeCompare(b.account.name)), [typed, f.tier, sort, fit]);
  const shown = rows.slice(0, limit);
  const chosen = shown.filter((s) => picked.has(s.account.id));
  const all = shown.length > 0 && chosen.length === shown.length;
  const clear = () => { set({ ...EMPTY, sort: f.sort }); };
  const look = seen ? rows.find((s) => s.account.id === seen) : undefined;
  const filtered = !!(f.q || f.type || f.state || f.signal || f.tier);

  const save = (l: Account[]) => {
    update((w) => ({ ...w, accounts: dedupe(w.accounts, l.map((a) => ({ ...a, prospect: true }))) }));
    note(`Added ${l.length} networks from Find`);
    toast(`${l.length} added`);
    setPicked(new Set());
  };
  const add = () => save(chosen.map((s) => s.account));
  // Your companies that PeeringDB knows more about than you do.
  const thin = useMemo(() => {
    const mine = new Map(ws.accounts.map((a) => [a.id, a]));
    return (list ?? []).flatMap((n) => { const m = mine.get(own.get(n.id) ?? ""); return m && m.id !== n.id && (m.fields.net_type === undefined || (!m.domain && n.domain)) ? [{ id: m.id, n }] : []; });
  }, [list, own, ws.accounts]);
  const fill = () => {
    const by = new Map(thin.map((t) => [t.id, t.n]));
    update((w) => ({ ...w, accounts: w.accounts.map((a) => (by.has(a.id) ? fillFrom(a, by.get(a.id)!) : a)) }));
    note(`Filled in ${by.size} companies from PeeringDB`);
    toast(`${by.size} filled in`);
  };
  const ranked = ws.config.rules.some((r) => r.field === "net_type");
  const rank = () => {
    update((w) => ({ ...w, packId: PACK.id, config: structuredClone(PACK.scoring), lookalike: { ...w.lookalike, defs: structuredClone(PACK.lookalike), lifts: [] } }));
    note("Companies ranked by network traits", "decision");
    toast("Ranking changed");
  };

  return (
    <div className={cn(chosen.length > 0 && "pb-20")}>
      <SectionTitle title="Find" doc="find" right={<ShimmerButton size="sm" variant="ghost" onClick={onLocal}><MapPin size={14} /> Local businesses</ShimmerButton>} />
      <TurnOn open={ask} onClose={() => setAsk(false)} hosts={NETWORK_HOSTS}
        onOk={() => { update((w) => ({ ...w, finders: [...new Set([...w.finders, "networks"])] })); note("PeeringDB networks turned on", "decision"); setAsk(false); }} />

      {!list ? (
        error ? <Empty icon="📡" title={error} action={<ShimmerButton onClick={() => void load()}><RefreshCw size={15} /> Retry</ShimmerButton>} />
          : on || busy ? <Empty icon={<RefreshCw size={22} className="animate-spin" />} title="Loading networks" />
          : <Empty icon={<Search size={22} />} title="Every US network and data center" action={<ShimmerButton onClick={() => setAsk(true)}>Show them</ShimmerButton>} />
      ) : (
        <>
          <Card className="mb-5">
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem]">
              <div className="relative">
                <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-mute" aria-hidden />
                <Input aria-label="Search networks" className="pl-9" autoComplete="off" placeholder="Name, city or ASN" value={f.q} onChange={(e) => set({ q: e.target.value })} />
              </div>
              <Select aria-label="State" value={f.state} onChange={(e) => set({ state: e.target.value })}>
                <option value="">All US</option>{STATES.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
              </Select>
            </div>
            <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label="Type">
              {NETWORK_TYPES.map((t) => <Pill key={t.id} on={f.type === t.id} count={base.filter((s) => s.account.fields.net_type === t.id).length} onClick={() => set({ type: f.type === t.id ? "" : t.id })}>{t.label}</Pill>)}
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Signals">
              {SIGNALS.map((s) => <Pill key={s.id} on={f.signal === s.id} count={base.filter((x) => s.test(x.account)).length} onClick={() => set({ signal: f.signal === s.id ? "" : s.id })}>{s.label}</Pill>)}
            </div>
          </Card>

          {(thin.length > 0 || (!ranked && ws.accounts.length > 0)) && (
            <div className="mb-4 flex flex-wrap gap-2">
              {thin.length > 0 && <ShimmerButton size="sm" variant="ghost" onClick={fill}><Sparkles size={14} /> Fill in {thin.length} of yours</ShimmerButton>}
              {!ranked && ws.accounts.length > 0 && <ShimmerButton size="sm" variant="ghost" onClick={rank}>Rank Companies this way</ShimmerButton>}
            </div>
          )}

          <section aria-label="Results">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <h2 className="font-display text-lg font-bold" aria-live="polite">{rows.length.toLocaleString()} {rows.length === 1 ? "company" : "companies"}</h2>
              <div className="flex flex-wrap items-center gap-2">
                <Segmented size="sm" label="Group" value={f.tier} onChange={(v) => set({ tier: v })} options={[{ id: "", label: "All" }, ...["A", "B", "C"].map((t) => ({ id: t, label: `${t} ${typed.filter((s) => s.tier === t).length}` })), { id: "ENTERPRISE", label: `Huge ${typed.filter((s) => s.tier === "ENTERPRISE").length}` }]} />
                <Select aria-label="Sort" className="w-auto py-1.5 text-xs" value={sort} onChange={(e) => set({ sort: e.target.value as typeof f.sort })}>
                  {like && <option value="like">Most like yours</option>}<option value="fit">Best fit</option><option value="name">Name</option>
                </Select>
              </div>
            </div>
            {!rows.length ? <Empty icon="🔍" title="No matches" action={filtered && <ShimmerButton variant="ghost" onClick={clear}>Clear filters</ShimmerButton>} /> : (
              <div className="glass overflow-hidden rounded-2xl">
                <label className="flex cursor-pointer items-center gap-3 border-b border-line px-4 py-2.5 text-xs font-semibold text-mute">
                  <input type="checkbox" className="h-4 w-4 accent-rind" checked={all} onChange={() => setPicked(all ? new Set() : new Set(shown.map((s) => s.account.id)))} /> Top {shown.length}
                </label>
                <ul className="divide-y divide-line">
                  {shown.map((s) => {
                    const a = s.account, fresh = Number(a.fields.new_ports);
                    return (
                      <li key={a.id} className="flex cursor-pointer items-center gap-3 px-4 py-3 transition-colors hover:bg-rind/6" onClick={(e) => { if (!(e.target as Element).closest("input, a")) setSeen(a.id); }}>
                        <input type="checkbox" aria-label={a.name} className="h-4 w-4 shrink-0 accent-rind" checked={picked.has(a.id)} onChange={() => setPicked((p) => { const n = new Set(p); if (!n.delete(a.id)) n.add(a.id); return n; })} />
                        <span className="hidden w-10 shrink-0 sm:block"><TierBadge static tier={s.tier === "ENTERPRISE" ? "Huge" : s.tier} /></span>
                        <button type="button" aria-label={`Open ${a.name}`} className="min-w-0 flex-1 rounded-md text-left">
                          <div className="flex items-center gap-2"><span className="truncate font-semibold">{a.name}</span>{fresh > 0 && <Chip className="shrink-0 bg-lime text-seed">+{fresh} {fresh === 1 ? "port" : "ports"}</Chip>}</div>
                          <div className="truncate text-xs text-mute">{facts(a)}</div>
                        </button>
                        {a.domain ? <a href={`https://${a.domain}`} target="_blank" rel="noreferrer noopener" title={a.domain} aria-label={`${a.name} website`} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-mute hover:bg-ink-3 hover:text-rind"><Globe size={16} /></a> : <span className="w-8 shrink-0" />}
                        <div className="w-14 shrink-0 text-right" title={s.why.join(", ")}><span className="font-mono text-sm font-bold tabular-nums">{value(s)}</span><ScoreBar score={value(s)} groups /></div>
                      </li>
                    );
                  })}
                </ul>
                {rows.length > limit && <div className="border-t border-line p-2 text-center"><ShimmerButton size="sm" variant="ghost" onClick={() => setLimit((n) => n + 100)}>Show more</ShimmerButton></div>}
              </div>
            )}
            <p className="mt-3 text-xs text-mute">From <a className="underline hover:text-rind" href="https://www.peeringdb.com" target="_blank" rel="noreferrer noopener">PeeringDB</a></p>
          </section>
        </>
      )}

      {chosen.length > 0 && (
        <motion.div initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="glass-pop fixed inset-x-3 bottom-3 z-20 mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl p-3 shadow-2xl lg:left-60">
          <span className="pl-2 text-sm font-semibold tabular-nums">{chosen.length} picked</span>
          <div className="flex gap-2">
            <IconButton label="Clear" onClick={() => setPicked(new Set())}><X size={16} /></IconButton>
            <ShimmerButton onClick={add}><Plus size={16} /> Add to Prospects</ShimmerButton>
          </div>
        </motion.div>
      )}
      <AnimatePresence>{look && (
        <CompanyPanel key={look.account.id} s={look} score={value(look)} onClose={() => setSeen(null)}>
          <H3>Network</H3>
          <dl className="mb-5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
            {details(look.account).map(([k, v]) => <Fragment key={k}><dt className="text-mute">{k}</dt><dd className="min-w-0 truncate" title={v}>{v}</dd></Fragment>)}
          </dl>
          <div className="mt-6 flex flex-wrap gap-2 border-t border-line pt-4">
            <ShimmerButton size="sm" onClick={() => { save([look.account]); setSeen(null); }}><Plus size={14} /> Add to Prospects</ShimmerButton>
            {look.account.fields.asn && <a className="inline-flex items-center px-2 text-sm text-mute hover:text-rind hover:underline" href={`https://bgp.he.net/AS${look.account.fields.asn}`} target="_blank" rel="noreferrer noopener">AS{String(look.account.fields.asn)}</a>}
          </div>
        </CompanyPanel>
      )}</AnimatePresence>
    </div>
  );
}
