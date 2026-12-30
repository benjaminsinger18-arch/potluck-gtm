import { AnimatePresence } from "motion/react";
import { useMemo, useState, type FormEvent } from "react";
import { Check, Plus, RefreshCw, Search, Sparkles, Square, X } from "lucide-react";
import { customerTypes, dedupe, readFound, readTypes, scoreAll, typeOf, type Account, type ScoredAccount } from "@potluck/core";
import { asPlainPrompt, findPrompt, readJson, typesPrompt } from "@potluck/ai";
import { matchOwn, mergeFound, placeOf } from "@potluck/sources";
import { useWs } from "@/lib/store";
import { marketAi } from "@/lib/ai";
import { aiReady } from "@/lib/marketAi";
import { addFound, startHunt, stopHunt, toTurnOn, useHunt } from "@/lib/hunt";
import { cn } from "@/lib/utils";
import { Card, Empty, IconButton, Input, Select, Textarea } from "@/components/ui";
import { ChatApps } from "@/components/ChatApps";
import { CompanyPanel, H3 } from "@/components/CompanyPanel";
import { CompanyTable } from "@/components/CompanyTable";
import { FieldList } from "@/components/Fields";
import { TurnOn } from "@/components/TurnOn";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";
import { toast } from "@/components/watermelon/toast";

type Who = { label: string; words: string[]; on: boolean };
/** The best of each register. All of them are under Networks and Resellers. */
const TOP = 60;
const best = (l: ScoredAccount[]) => [...l].sort((a, b) => Number(a.tier === "ENTERPRISE") - Number(b.tier === "ENTERPRISE") || b.fit - a.fit || b.score - a.score || Number(b.account.fields.strength ?? 0) - Number(a.account.fields.strength ?? 0) || a.account.name.localeCompare(b.account.name));

/** The bar with what is ticked, and the button that saves it. */
export function PickBar({ n, onClear, onAdd }: { n: number; onClear: () => void; onAdd: () => void }) {
  if (!n) return null;
  return (
    <div className="pop fixed inset-x-3 bottom-3 z-20 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl p-2.5 lg:left-60">
      <span className="pl-2 text-sm font-medium tabular-nums">{n} picked</span>
      <div className="flex gap-2"><IconButton label="Clear" onClick={onClear}><X size={16} /></IconButton><ShimmerButton onClick={onAdd}><Plus size={16} /> Add to Prospects</ShimmerButton></div>
    </div>
  );
}

/** Says who to look for, runs every source, and shows one ranked list of companies that checked out. */
export function Hunt() {
  const { ws, update, note } = useWs();
  const h = useHunt();
  const [adding, setAdding] = useState("");
  const [where, setWhere] = useState("United States");
  const [ask, setAsk] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [err, setErr] = useState("");
  const [chat, setChat] = useState(false);
  const [answer, setAnswer] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [seen, setSeen] = useState<string | null>(null);
  const [type, setType] = useState("");
  const [limit, setLimit] = useState(100);

  const ready = aiReady(ws);
  const guess = useMemo(() => customerTypes(ws.accounts.filter((a) => !a.prospect), ws.config).map((label, i): Who => ({ label, words: [], on: i < 4 })), [ws.accounts, ws.config]);
  const who = ws.who.length ? ws.who : guess;
  const on = who.filter((t) => t.on);
  const save = (l: Who[]) => update((w) => ({ ...w, who: l.slice(0, 12) }));

  const add = (e?: FormEvent): Who[] => {
    e?.preventDefault();
    const label = adding.replace(/\s+/g, " ").trim().slice(0, 60);
    if (!label) return who;
    const next = who.some((t) => t.label.toLowerCase() === label.toLowerCase()) ? who.map((t) => (t.label.toLowerCase() === label.toLowerCase() ? { ...t, on: true } : t)) : [...who, { label, words: [], on: true }].slice(-12);
    save(next); setAdding("");
    return next;
  };
  const suggest = async () => {
    if (who.length >= 12) { setErr("The list is full. Remove one first."); return; }
    setThinking(true); setErr("");
    try {
      const got = readTypes(readJson((await marketAi(ws).quick(typesPrompt({ seller: { product: ws.profile.product ?? "", value: ws.profile.valueProp ?? "" }, have: who.map((t) => t.label) }))).text));
      if (!got.length) throw new Error("No answer");
      const have = new Set(who.map((t) => t.label.toLowerCase()));
      save([...who, ...got.filter((t) => !have.has(t.label.toLowerCase())).map((t) => ({ ...t, on: !who.length }))]);
    } catch (e) { setErr((e as Error).message); }
    finally { setThinking(false); }
  };
  const go = (list = who, w = ws) => {
    const l = list.filter((t) => t.on);
    if (!l.length) { setErr("Add who you're looking for"); return; }
    // Web search and News both need an AI. Without one there is nothing to turn on and nothing to wait for.
    if (!ready && w.packId !== "infra-network") { setErr("Search needs an AI. Connect a free one in Settings, or use a chat app here."); return; }
    if (toTurnOn(w).ids.length) { setAsk(true); return; }
    setErr(""); setPicked(new Set()); setType(""); setLimit(100);
    // Search words are made fresh each time, so another press finds other companies.
    void startHunt(w, l.map(({ label }) => ({ label, words: [] })), where);
  };
  const paste = async (t: string) => {
    setAnswer(t); setErr("");
    if (!t.trim()) return;
    const found = readFound(readJson(t), on.map((x) => x.label));
    if (!found.length) { setErr("No companies in that answer"); return; }
    try {
      const r = await addFound(ws, found);
      setAnswer("");
      toast(`${r.kept} of ${found.length} checked out`, r.kept ? "ok" : "info");
    } catch (e) { setErr((e as Error).message); }
  };

  /** Every company found, once, without the ones you have. */
  const rows = useMemo(() => {
    const p = placeOf(where), rate = (l: Account[]) => {
      const own = matchOwn(l, ws.accounts);
      return best(scoreAll(l.filter((a) => !own.has(a.id)), ws.config, { customers: ws.customers, excludes: ws.excludes }).filter((s) => s.tier !== "CUSTOMER" && s.tier !== "EXCLUDED"));
    };
    const here = (l: Account[]) => (p.state ? l.filter((a) => a.fields.state === p.state) : l);
    // Register facts are added to web finds first, then the best of what is left joins the list.
    const all = rate(mergeFound(h.web, h.networks, h.sellers)), web = new Set(h.web.map((a) => a.id)), nets = new Set(h.networks.map((a) => a.id));
    const rest = new Set([...here(all.filter((s) => nets.has(s.account.id)).map((s) => s.account)).slice(0, TOP), ...here(all.filter((s) => !nets.has(s.account.id) && !web.has(s.account.id)).map((s) => s.account)).slice(0, TOP)].map((a) => a.id));
    return all.filter((s) => web.has(s.account.id) || rest.has(s.account.id));
  }, [h.web, h.networks, h.sellers, ws.accounts, ws.config, ws.customers, ws.excludes, where]);
  const kinds = useMemo(() => { const m = new Map<string, number>(); for (const s of rows) { const t = typeOf(s.account); if (t) m.set(t, (m.get(t) ?? 0) + 1); } return [...m].sort((a, b) => b[1] - a[1]); }, [rows]);
  const list = type ? rows.filter((s) => typeOf(s.account) === type) : rows, shown = list.slice(0, limit);
  const chosen = shown.filter((s) => picked.has(s.account.id)), look = seen ? rows.find((s) => s.account.id === seen) : undefined;
  const keep = (l: ScoredAccount[]) => {
    update((w) => ({ ...w, accounts: dedupe(w.accounts, l.map((s) => ({ ...s.account, prospect: true }))) }));
    note(`Added ${l.length} from Find`);
    toast(`${l.length} added`);
    setPicked(new Set());
  };
  const off = toTurnOn(ws), ran = h.steps.length > 0 || h.web.length > 0;

  return (
    <div className={cn(chosen.length > 0 && "pb-20")}>
      <TurnOn open={ask} onClose={() => setAsk(false)} hosts={off.hosts} onOk={() => {
        const next = { ...ws, finders: [...new Set([...ws.finders, ...off.ids])] };
        update((w) => ({ ...w, finders: [...new Set([...w.finders, ...off.ids])] })); note("Find sources turned on", "decision"); setAsk(false);
        setTimeout(() => go(who, next), 0); // the new permission has to be in place first
      }} />
      <Card className="mb-5">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Who to find">
          {who.map((t) => (
            <span key={t.label} className={cn("inline-flex items-center rounded-md border text-sm", t.on ? "border-rind bg-rind/8 text-rind" : "border-line text-mute")}>
              <button type="button" aria-pressed={t.on} className="flex min-h-8 items-center gap-1.5 py-1 pl-2.5 font-medium" onClick={() => save(who.map((x) => (x.label === t.label ? { ...x, on: !x.on } : x)))}>{t.on && <Check size={13} aria-hidden />}{t.label}</button>
              <button type="button" aria-label={`Remove ${t.label}`} className="grid min-h-8 w-7 place-items-center opacity-60 hover:opacity-100" onClick={() => save(who.filter((x) => x.label !== t.label))}><X size={12} /></button>
            </span>
          ))}
          {ready && <ShimmerButton size="sm" variant="ghost" onClick={() => void suggest()} disabled={thinking}>{thinking ? <RefreshCw size={13} className="animate-spin" /> : <Sparkles size={13} />} Suggest</ShimmerButton>}
        </div>
        <form className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_13rem_auto]" onSubmit={(e) => { e.preventDefault(); if (!h.busy) go(add()); }}>
          <Input aria-label="Who are you looking for" placeholder="Add a kind of company, like regional hospitals" autoComplete="off" value={adding} onChange={(e) => setAdding(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && adding.trim()) add(e); }} />
          <Input aria-label="Where" value={where} onChange={(e) => setWhere(e.target.value)} />
          {h.busy ? <ShimmerButton variant="ghost" onClick={stopHunt}><Square size={13} /> Stop</ShimmerButton>
            : <ShimmerButton type="submit"><Search size={15} /> Find prospects</ShimmerButton>}
        </form>
        {(chat || !ready) ? (
          <div className="mt-4 space-y-2 border-t border-line pt-4">
            <p className="text-sm text-mute">Optional: ask your own chat app. It opens with the question filled in. Paste its answer here.</p>
            <ChatApps label="Search with" prompt={asPlainPrompt(findPrompt({ seller: { product: ws.profile.product ?? "", value: ws.profile.valueProp ?? "" }, types: on.map((t) => t.label), where: where || "the United States", each: 8 }))} onOpen={() => setErr("")} />
            <Textarea value={answer} disabled={h.busy} onChange={(e) => void paste(e.target.value)} aria-label="Paste companies" placeholder="Paste answer" className="min-h-16 font-mono text-xs" />
          </div>
        ) : <button type="button" className="tap mt-3 text-xs text-mute underline-offset-2 hover:text-rind hover:underline" onClick={() => setChat(true)}>Search with a chat app</button>}
        {(err || h.error) && <p role="alert" className="mt-3 text-sm text-flesh">{err || h.error}</p>}
      </Card>

      {ran && (
        <section aria-label="Results">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
            <h2 className="flex items-center gap-2 text-base font-semibold" aria-live="polite">{list.length.toLocaleString()} {list.length === 1 ? "company" : "companies"}{h.busy && <RefreshCw size={14} className="animate-spin text-mute" aria-label="Searching" />}</h2>
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-mute" aria-label="Sources">
              {h.steps.map((s) => <li key={s.id}>{s.label} <span className={cn("tabular-nums", s.state === "busy" ? "text-peach" : "text-zinc-200")}>{s.state === "busy" || s.state === "off" ? s.note : s.state === "wait" && !s.count ? "…" : s.count.toLocaleString()}</span></li>)}
            </ul>
            {kinds.length > 1 && <Select aria-label="Type" className="w-auto py-1.5 text-xs" value={type} onChange={(e) => { setType(e.target.value); setLimit(100); }}><option value="">All types</option>{kinds.map(([t, n]) => <option key={t} value={t}>{t} ({n})</option>)}</Select>}
          </div>
          {!list.length ? (h.busy ? <div role="status" aria-label="Searching" className="panel h-48 animate-pulse rounded-2xl" /> : <Empty icon={<Search size={20} />} title="Nothing new" />) : (
            <div className="panel overflow-hidden rounded-2xl">
              <CompanyTable rows={shown} icons={!!ws.icons} open={seen} onOpen={setSeen} picked={picked}
                onPick={(id) => setPicked((p) => { const n = new Set(p); if (!n.delete(id)) n.add(id); return n; })}
                onAll={() => setPicked(chosen.length === shown.length ? new Set() : new Set(shown.map((s) => s.account.id)))} />
              {list.length > limit && <div className="border-t border-line p-2 text-center"><ShimmerButton size="sm" variant="ghost" onClick={() => setLimit((n) => n + 100)}>Show more</ShimmerButton></div>}
            </div>
          )}
        </section>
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
