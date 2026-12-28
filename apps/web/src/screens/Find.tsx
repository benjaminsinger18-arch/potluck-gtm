import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ArrowRight, Bookmark, Check, Globe, Phone, RefreshCw, ScanSearch, Search, SlidersHorizontal, Square, X } from "lucide-react";
import { openSources } from "@/lib/openOn";
import { CATEGORIES, dedupe, getCategory, matchCategory, type Category } from "@potluck/core";
import {
  DEFAULT_FIT, DISCOVERERS, PLACE_HOSTS, discover, findPlaces, findersFor, fitOf, getSource, independents, placeId, targetToAccount,
  type FindStatus, type FitWeights, type Place, type SourceContext, type Target,
} from "@potluck/sources";
import { useWs } from "@/lib/store";
import { sourceCache } from "@/lib/vault";
import { BlockedError, withFeature } from "@/lib/egress";
import { bridgeAlive, bridgeFetch, bridgeToken } from "@/lib/bridge";
import { aiCategories, aiReady } from "@/lib/marketAi";
import { session, type FindSession } from "@/lib/session";
import { go } from "@/lib/router";
import { cn, today } from "@/lib/utils";
import { Card, Chip, Empty, Field, HelperCommand, Input, Modal, ScoreBar, SectionTitle, Segmented, Select } from "@/components/ui";
import { Hunt, PickBar } from "@/screens/Hunt";
import { Networks } from "@/screens/Networks";
import { Resellers } from "@/screens/Resellers";
import { FluidTabs } from "@/components/watermelon/fluid-tabs";
import { TurnOn } from "@/components/TurnOn";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";
import { toast } from "@/components/watermelon/toast";

const MILES = [5, 10, 25, 50] as const;
const FIT_LABEL: Record<keyof FitWeights, string> = { phone: "Phone", website: "Website", near: "Nearby", independent: "Independent", sources: "Several sources" };
const stateOf = (s: FindStatus) => (s.state === "ok" ? String(s.count) : s.state === "wait" ? "…" : s.state === "busy" ? "busy" : "needs helper");

/** A stopped search shows its unanswered sources as busy, never as empty. */
const stopped = (r: FindSession): FindSession => ({ ...r, status: r.status.map((s) => (s.state === "wait" ? { ...s, state: "busy" } : s)) });
const answeredBy = (l: FindStatus[]) => l.filter((s) => s.state === "ok").map((s) => s.id);

/** Toggle pill with a count. */
function Pill({ on, onClick, children, count, disabled }: { on: boolean; onClick: () => void; children: string; count?: string | number; disabled?: boolean }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} disabled={disabled}
      className={cn("inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors disabled:opacity-50",
        on ? "border-rind bg-rind/10 text-rind" : "border-line bg-ink-2 text-mute hover:text-fg")}>
      {on && <Check size={12} aria-hidden />}{children}{count !== undefined && <span className="font-mono tabular-nums opacity-80">{count}</span>}
    </button>
  );
}

/** Networks and Resellers only mean something when you sell to networks. */
const tabsFor = (packId: string) => [{ id: "all", label: "Companies" }, { id: "local", label: "Local businesses" }, ...(packId === "infra-network" ? [{ id: "networks", label: "Networks" }, { id: "resellers", label: "Resellers" }] : [])];

/** One search over everything first, then each source on its own. Market opens the local one with the boxes filled in. */
export function Find() {
  const { ws } = useWs(), tabs = tabsFor(ws.packId);
  const [want, setTab] = useState(session.prefill ? "local" : session.tab), tab = tabs.some((t) => t.id === want) ? want : "all";
  useEffect(() => { session.tab = tab; }, [tab]);
  return (
    <div>
      <SectionTitle title="Find" doc="find" />
      <FluidTabs className="mb-5" tabs={tabs} active={tab} onChange={setTab} />
      {tab === "networks" ? <Networks /> : tab === "resellers" ? <Resellers /> : tab === "local" ? <LocalFind /> : <Hunt />}
    </div>
  );
}

function LocalFind() {
  const { ws, update, note } = useWs();
  const kept = session.find;
  const [what, setWhat] = useState(kept?.what ?? "");
  const [where, setWhere] = useState(kept?.where ?? "");
  const [miles, setMiles] = useState(kept?.miles ?? 25);
  const [close, setClose] = useState<Category[] | null>(null);
  const [state, setState] = useState(""); // you came from a state on Market: ask for a town in it
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [askOn, setAskOn] = useState(false);
  const [result, setResult] = useState(kept);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [only, setOnly] = useState({ phone: false, website: false, independent: false, fresh: false });
  const [source, setSource] = useState("");
  const [sort, setSort] = useState<"fit" | "miles" | "name">("fit");
  const [weights, setWeights] = useState(false);
  const [helper, setHelper] = useState(false);
  const [scan, setScan] = useState<{ done: number; total: number } | null>(null);
  const run = useRef<AbortController | null>(null);

  useEffect(() => { let live = true; void bridgeAlive(bridgeToken()).then((b) => { if (live) setHelper(b); }); return () => { live = false; }; }, []);
  // Leaving the screen stops the search, so an old answer can't land later.
  useEffect(() => () => { run.current?.abort(); if (session.find) session.find = stopped(session.find); }, []);
  useEffect(() => { session.find = result; }, [result]);
  useEffect(() => {
    const p = session.prefill;
    if (!p) return;
    session.prefill = null;
    setWhat(p.what); setWhere(p.where); setState(p.state ?? ""); setResult(null); setClose(null);
    setTimeout(() => document.getElementById(p.where ? "find-go" : "find-where")?.focus(), 50);
  }, []);

  const search = useCallback(async (o: { what: string; where: string; miles: number; category?: Category; place?: Place; places?: Place[]; saved?: string }) => {
    setError(""); setClose(null);
    if (!o.what.trim()) { setError("Add a business type"); return; }
    if (!o.place && !o.where.trim()) { setError("Add a town or ZIP"); return; }
    if (!ws.finders.some((id) => DISCOVERERS.some((d) => d.id === id))) { setAskOn(true); return; }
    run.current?.abort();
    const ctl = new AbortController();
    run.current = ctl; setScan(null);
    const current = () => run.current === ctl && !ctl.signal.aborted;
    setBusy(true); setPicked(new Set()); setSource(""); setOnly({ phone: false, website: false, independent: false, fresh: false });
    try {
      await withFeature("find", async () => {
        let cat = o.category;
        if (!cat) {
          const m = matchCategory(o.what);
          cat = m.hit;
          if (!cat) {
            const near = m.close.length || !aiReady(ws) ? m.close : await aiCategories(ws, o.what).catch(() => []);
            if (!current()) return;
            setClose(near); setResult(null);
            return;
          }
        }
        const ctx: SourceContext = { fetch: window.fetch.bind(window), cache: sourceCache, signal: ctl.signal };
        const places = o.places ?? (o.place ? [o.place] : await findPlaces(o.where, ctx));
        if (!current()) return;
        const place = o.place ?? places[0];
        if (!place) { setError("Place not found"); setResult(null); return; }
        if (place.big) { setError("Add a town or ZIP"); setResult(null); return; }
        const token = bridgeToken();
        const alive = await bridgeAlive(token);
        if (!current()) return;
        setHelper(alive);
        const list = findersFor(cat).filter((d) => ws.finders.includes(d.id));
        const old = o.saved ? ws.searches.find((s) => s.id === o.saved) : undefined;
        const before = new Set(old?.seen);
        // New means: a source that answered before didn't have it then.
        const isNew = (t: Target) => !!old && !before.has(placeId(t)) && t.sources.some((s) => old.from.includes(s));
        const show = (targets: Target[], status: FindStatus[]) => {
          if (!current()) return;
          setResult({ what: o.what, where: o.where || place.label, miles: o.miles, places, place, categoryId: cat.id, targets, status, fresh: targets.filter(isNew).map(placeId) });
        };
        show([], list.map((d) => ({ id: d.id, label: d.label, state: "wait", count: 0 })));
        const r = await discover({ category: cat, place, miles: o.miles }, list, (d) => (d.browser ? ctx : alive && token ? { ...ctx, fetch: bridgeFetch(token) } : null), show);
        show(r.targets, r.status);
        if (!current()) return;
        void sourceCache.flush().catch(() => undefined);
        if (o.saved) update((w) => ({ ...w, searches: w.searches.map((s) => (s.id === o.saved ? { ...s, at: today(), seen: [...new Set([...s.seen, ...r.targets.map(placeId)])], from: [...new Set([...s.from, ...answeredBy(r.status)])] } : s)) }));
      });
    } catch (e) {
      if (!current()) return;
      setResult(null);
      setError(e instanceof BlockedError ? "Source is off" : "No answer. Try again");
    } finally {
      if (run.current === ctl) { setBusy(false); run.current = null; }
    }
  }, [ws, update]);

  const submit = (e: FormEvent) => { e.preventDefault(); void search({ what, where, miles }); };
  const stop = () => {
    run.current?.abort(); run.current = null; setBusy(false);
    setResult((r) => r && stopped(r));
  };
  const turnOn = () => {
    update((w) => ({ ...w, finders: [...new Set([...w.finders, ...DISCOVERERS.map((d) => d.id)])] }));
    note("Find sources turned on", "decision");
    setAskOn(false); setGoing(true);
  };
  // The new hosts are allowed once the workspace has updated, so search on the next tick.
  const [going, setGoing] = useState(false);
  useEffect(() => {
    if (!going || !ws.finders.length) return;
    const t = setTimeout(() => { setGoing(false); void search({ what, where, miles }); }, 0);
    return () => clearTimeout(t);
  }, [going, ws.finders, search, what, where, miles]);

  const cat = result ? getCategory(result.categoryId) : undefined;
  const indep = useMemo(() => independents(result?.targets ?? []), [result]);
  const known = useMemo(() => new Set(ws.accounts.map((a) => String(a.fields.place_id ?? "") || a.domain || "")), [ws.accounts]);
  const added = (t: Target) => known.has(placeId(t)) || (!!t.website && known.has(t.website));
  // Companies you already have are never offered again.
  const found = useMemo(() => (result?.targets ?? []).filter((t) => !added(t)), [result, known]); // eslint-disable-line react-hooks/exhaustive-deps
  const rows = useMemo(() => {
    const fresh = new Set(result?.fresh);
    return found
      .map((t) => ({ t, fit: fitOf(t, ws.fit, result!.miles, indep.has(t.id)), fresh: fresh.has(placeId(t)) }))
      .filter(({ t, fresh: f }) => (!only.phone || t.phone) && (!only.website || t.website) && (!only.independent || indep.has(t.id)) && (!only.fresh || f) && (!source || t.sources.includes(source)))
      .sort((a, b) => (sort === "fit" ? b.fit.score - a.fit.score : sort === "miles" ? (a.t.miles ?? 999) - (b.t.miles ?? 999) : 0) || a.t.name.localeCompare(b.t.name));
  }, [result, found, ws.fit, indep, only, source, sort]);
  const shown = rows.slice(0, 500);
  const chosen = shown.filter(({ t }) => picked.has(t.id)).map(({ t }) => t);
  const all = shown.length > 0 && chosen.length === shown.length;
  const total = found.length;
  const count = (f: (t: Target) => unknown) => found.filter(f).length;

  const add = () => {
    if (!cat || !chosen.length) return;
    const list = chosen.map((t) => targetToAccount(t, cat.label));
    update((w) => ({ ...w, accounts: dedupe(w.accounts, list.map((a) => ({ ...a, prospect: true }))) }));
    note(`Added ${list.length} ${cat.label.toLowerCase()} near ${result!.place.label} from Find`);
    toast(`${list.length} added`);
    setPicked(new Set());
  };

  const save = () => {
    if (!result) return;
    const id = `${result.categoryId}|${result.place.label}|${result.miles}`;
    update((w) => ({ ...w, searches: [{ id, what: result.what, place: result.place, miles: result.miles, at: today(), seen: result.targets.map(placeId), from: answeredBy(result.status) }, ...w.searches.filter((s) => s.id !== id)].slice(0, 20) }));
    toast("Saved");
  };
  const isSaved = !!result && ws.searches.some((s) => s.id === `${result.categoryId}|${result.place.label}|${result.miles}`);

  const scannable = rows.filter(({ t }) => t.website && !t.extra).map(({ t }) => t).slice(0, 40);
  const scanSites = async () => {
    const token = bridgeToken(), site = getSource("website");
    if (!token || !site || !scannable.length) return;
    const ctl = new AbortController();
    run.current?.abort(); run.current = ctl;
    setScan({ done: 0, total: scannable.length });
    const ctx: SourceContext = { fetch: bridgeFetch(token), signal: ctl.signal };
    let next = 0, done = 0, phones = 0;
    const worker = async () => {
      while (next < scannable.length && !ctl.signal.aborted) {
        const t = scannable[next++]!;
        const r = await site.run(targetToAccount(t, ""), ctx).catch(() => null);
        if (ctl.signal.aborted) return;
        const { phone, ...fields } = r?.fields ?? {};
        if (phone && !t.phone) phones++;
        const extra = { fields, lists: { role_emails: r?.lists?.role_emails ?? [] } };
        setResult((x) => x && { ...x, targets: x.targets.map((y) => (y.id === t.id ? { ...y, ...(phone && !y.phone ? { phone: String(phone) } : {}), extra } : y)) });
        setScan({ done: ++done, total: scannable.length });
      }
    };
    try { await withFeature("find", () => Promise.all(Array.from({ length: 4 }, worker))); }
    finally { if (!run.current || run.current === ctl) { run.current = null; setScan(null); } }
    if (!ctl.signal.aborted) toast(`${phones} phones found`, phones ? "ok" : "info");
  };

  const answered = result?.status.some((s) => s.state === "ok");
  const allDown = !!result && !busy && !answered;

  return (
    <div className={cn(chosen.length > 0 && "pb-20")}>
      <Card className="mb-5">
        <form onSubmit={submit} className="grid items-end gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto]">
          <Field label="Business">{(id) => <><Input id={id} list="find-types" autoComplete="off" placeholder="dentists" value={what} onChange={(e) => setWhat(e.target.value)} />
            <datalist id="find-types">{CATEGORIES.map((c) => <option key={c.id} value={c.label} />)}</datalist></>}</Field>
          <div className="min-w-0">
            <label htmlFor="find-where" className="mb-1.5 block text-sm font-semibold text-zinc-200">Near</label>
            <Input id="find-where" autoComplete="off" placeholder={state ? `Town in ${state}` : "Town or ZIP"} value={where} onChange={(e) => setWhere(e.target.value)} />
          </div>
          <div className="min-w-0">
            <span className="mb-1.5 block text-sm font-semibold text-zinc-200">Miles</span>
            <div className="flex min-h-[42px] items-center"><Segmented label="Miles" value={String(miles)} onChange={(v) => setMiles(Number(v))} options={MILES.map((m) => ({ id: String(m), label: m }))} /></div>
          </div>
          {busy ? <ShimmerButton variant="ghost" onClick={stop}><Square size={14} /> Stop</ShimmerButton>
            : <ShimmerButton id="find-go" type="submit"><Search size={16} /> Find</ShimmerButton>}
        </form>
        {error && <p role="alert" className="mt-3 text-sm font-medium text-flesh">{error}{error === "Source is off" && <> <button type="button" onClick={openSources} className="tap underline underline-offset-2">Open data sources</button></>}</p>}
        {close && (close.length ? (
          <div className="mt-3 flex flex-wrap items-center gap-1.5"><span className="text-sm text-mute">Did you mean</span>
            {close.map((c) => <Pill key={c.id} on={false} onClick={() => { setWhat(c.label); void search({ what: c.label, where, miles, category: c }); }}>{c.label}</Pill>)}
          </div>
        ) : <p role="alert" className="mt-3 text-sm font-medium text-flesh">Unknown type. Pick one from the list</p>)}
        {!!ws.searches.length && (
          <ul className="mt-4 flex flex-wrap gap-1.5 border-t border-line pt-4" aria-label="Saved searches">
            {ws.searches.map((s) => (
              <li key={s.id} className="inline-flex items-center rounded-full bg-ink-3 text-xs font-semibold text-zinc-300">
                <button type="button" className="rounded-l-full py-1 pr-1 pl-3 hover:text-rind" onClick={() => { setWhat(s.what); setWhere(s.place.label); setMiles(s.miles); void search({ what: s.what, where: s.place.label, miles: s.miles, place: s.place, saved: s.id }); }}>
                  {s.what} · {s.place.label} · {s.miles} mi
                </button>
                <button type="button" aria-label={`Delete ${s.what}, ${s.place.label}`} className="rounded-r-full py-1.5 pr-2.5 pl-1 text-mute hover:text-flesh" onClick={() => update((w) => ({ ...w, searches: w.searches.filter((x) => x.id !== s.id) }))}><X size={12} /></button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <TurnOn open={askOn} onClose={() => setAskOn(false)} onOk={turnOn} hosts={[...new Set([...PLACE_HOSTS, ...DISCOVERERS.flatMap((d) => d.hosts)])]} />

      {!result && !close && <Empty icon={<Search size={22} />} title="Who do you want to reach?" action={
        <div className="flex flex-wrap justify-center gap-1.5">{["Hair salons", "Dentists", "Cafes", "Auto repair"].map((x) => <Pill key={x} on={what === x} onClick={() => { setWhat(x); document.getElementById("find-where")?.focus(); }}>{x}</Pill>)}</div>} />}

      {result && (
        <section aria-label="Results">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <h2 className="flex flex-wrap items-center gap-2 font-display text-lg font-bold" aria-live="polite">
              {total} {total === 1 ? "match" : cat?.label.toLowerCase()}
              {result.places.length > 1 ? (
                <Select aria-label="Place" className="w-auto py-1.5 font-sans text-sm font-medium" value={result.place.label} disabled={busy}
                  onChange={(e) => { const p = result.places.find((x) => x.label === e.target.value)!; setWhere(p.label); void search({ what: result.what, where: p.label, miles: result.miles, category: cat, place: p, places: result.places }); }}>
                  {result.places.map((p) => <option key={p.label}>{p.label}</option>)}
                </Select>
              ) : <span className="font-sans text-sm font-medium text-mute">{result.place.label}</span>}
              {busy && <RefreshCw size={15} className="animate-spin text-rind" aria-label="Searching" />}
            </h2>
            <div className="flex items-center gap-2">
              <ShimmerButton size="sm" variant="ghost" onClick={() => setWeights(true)}><SlidersHorizontal size={14} /> What counts</ShimmerButton>
              <ShimmerButton size="sm" variant="ghost" onClick={save} disabled={busy || !total || isSaved}><Bookmark size={14} /> {isSaved ? "Saved" : "Save"}</ShimmerButton>
              {helper && (scan ? <ShimmerButton size="sm" variant="ghost" onClick={() => { run.current?.abort(); setScan(null); }}><Square size={12} /> {scan.done}/{scan.total}</ShimmerButton>
                : <ShimmerButton size="sm" variant="ghost" onClick={() => void scanSites()} disabled={busy || !scannable.length}><ScanSearch size={14} /> Scan websites</ShimmerButton>)}
            </div>
          </div>

          <div className="mb-2 flex flex-wrap gap-1.5" role="group" aria-label="Sources">
            {result.status.map((s) => (
              <Pill key={s.id} on={source === s.id} count={stateOf(s)} disabled={s.state !== "ok" || !s.count} onClick={() => setSource((x) => (x === s.id ? "" : s.id))}>{s.label}</Pill>
            ))}
          </div>
          {result.status.some((s) => s.state === "helper") && <div className="mb-2"><HelperCommand /></div>}

          {total > 0 && (
            <div className="mb-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="Filters">
              <Pill on={only.phone} count={count((t) => t.phone)} onClick={() => setOnly((o) => ({ ...o, phone: !o.phone }))}>Phone</Pill>
              <Pill on={only.website} count={count((t) => t.website)} onClick={() => setOnly((o) => ({ ...o, website: !o.website }))}>Website</Pill>
              <Pill on={only.independent} count={count((t) => indep.has(t.id))} onClick={() => setOnly((o) => ({ ...o, independent: !o.independent }))}>Independent</Pill>
              {count((t) => result.fresh.includes(placeId(t))) > 0 && <Pill on={only.fresh} count={count((t) => result.fresh.includes(placeId(t)))} onClick={() => setOnly((o) => ({ ...o, fresh: !o.fresh }))}>New</Pill>}
              <Select aria-label="Sort" className="ml-auto w-auto py-1.5 text-xs" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
                <option value="fit">Best fit</option><option value="miles">Nearest</option><option value="name">Name</option>
              </Select>
            </div>
          )}

          {allDown ? <Empty title="No answer" action={<ShimmerButton onClick={() => void search({ what: result.what, where: result.where, miles: result.miles, category: cat, place: result.place, places: result.places })}><RefreshCw size={15} /> Retry</ShimmerButton>} />
            : !busy && total === 0 ? <Empty title={result.targets.length ? "Nothing new" : "None found"} action={result.miles < 50 ? <ShimmerButton onClick={() => { setMiles(50); void search({ what: result.what, where: result.where, miles: 50, category: cat, place: result.place, places: result.places }); }}>Try 50 miles</ShimmerButton> : undefined} />
            : total > 0 && rows.length === 0 ? <Empty title="No matches" action={<ShimmerButton variant="ghost" onClick={() => { setOnly({ phone: false, website: false, independent: false, fresh: false }); setSource(""); }}>Clear filters</ShimmerButton>} />
            : rows.length > 0 && (
              <div className="panel overflow-hidden rounded-2xl">
                <label className="flex cursor-pointer items-center gap-3 border-b border-line px-4 py-2.5 text-xs font-semibold text-mute">
                  <input type="checkbox" className="h-4 w-4 accent-rind" checked={all} onChange={() => setPicked(all ? new Set() : new Set(shown.map(({ t }) => t.id)))} /> All {shown.length}
                </label>
                <ul className="divide-y divide-line">
                  {shown.map(({ t, fit, fresh }) => {
                    const sub = [t.address, t.city, t.miles !== undefined ? `${t.miles} mi` : ""].filter(Boolean).join(" · ");
                    return (
                      <li key={t.id} className="flex items-center gap-3 px-4 py-3">
                        <input type="checkbox" aria-label={t.name} className="h-4 w-4 shrink-0 accent-rind" checked={picked.has(t.id)} onChange={() => setPicked((p) => { const n = new Set(p); if (!n.delete(t.id)) n.add(t.id); return n; })} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2"><span className="truncate font-semibold">{t.name}</span>{fresh && <Chip className="shrink-0 bg-lime text-seed">New</Chip>}{t.brand && <Chip className="shrink-0">Chain</Chip>}</div>
                          {sub && <div className="truncate text-xs text-mute">{sub}</div>}
                          {t.phone && <a href={`tel:${t.phone.replace(/[^\d+]/g, "")}`} className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-rind hover:underline sm:hidden"><Phone size={11} /> {t.phone}</a>}
                        </div>
                        {t.phone ? <a href={`tel:${t.phone.replace(/[^\d+]/g, "")}`} className="hidden w-32 shrink-0 text-sm tabular-nums text-zinc-300 hover:text-rind sm:block">{t.phone}</a> : <span className="hidden w-32 shrink-0 sm:block" />}
                        {t.website ? <a href={`https://${t.website}`} target="_blank" rel="noreferrer noopener" title={t.website} aria-label={`${t.name} website`} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-mute hover:bg-ink-3 hover:text-rind"><Globe size={16} /></a> : <span className="w-8 shrink-0" />}
                        <div className="w-14 shrink-0 text-right" title={fit.why.join(", ")}><span className="font-mono text-sm font-bold tabular-nums">{fit.score}</span><ScoreBar score={fit.score} /></div>
                      </li>
                    );
                  })}
                </ul>
                {rows.length > 500 && <p className="border-t border-line py-2 text-center text-xs text-mute">Showing 500 of {rows.length}</p>}
              </div>
            )}
          {result.status.some((s) => ["osm", "overpass"].includes(s.id)) && <p className="mt-3 text-xs text-mute">© <a className="underline hover:text-rind" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer noopener">OpenStreetMap contributors</a></p>}
        </section>
      )}

      <PickBar n={chosen.length} onClear={() => setPicked(new Set())} onAdd={add} />
      {!chosen.length && result && result.targets.some(added) && <div className="mt-4"><ShimmerButton variant="ghost" onClick={() => go("prospects")}>Prospects <ArrowRight size={15} /></ShimmerButton></div>}

      <Modal open={weights} onClose={() => setWeights(false)} title="What counts">
        <div className="space-y-4">
          {(Object.keys(DEFAULT_FIT) as (keyof FitWeights)[]).map((k) => (
            <label key={k} className="block"><span className="mb-1 flex justify-between text-sm font-semibold">{FIT_LABEL[k]} <span className="font-mono tabular-nums">{ws.fit[k]}</span></span>
              <input type="range" min={0} max={50} step={5} value={ws.fit[k]} onChange={(e) => update((w) => ({ ...w, fit: { ...w.fit, [k]: Number(e.target.value) } }))} className="w-full" /></label>
          ))}
          <ShimmerButton variant="ghost" size="sm" onClick={() => update((w) => ({ ...w, fit: { ...DEFAULT_FIT } }))}>Reset</ShimmerButton>
        </div>
      </Modal>
    </div>
  );
}
