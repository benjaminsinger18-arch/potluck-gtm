import { AnimatePresence } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { Plus, RefreshCw, Search, X } from "lucide-react";
import { dedupe, readFound, scoreAll, typeOf, type Account, type ScoredAccount } from "@potluck/core";
import { asPlainPrompt, findPrompt, readJson } from "@potluck/ai";
import { matchOwn, mergeFound, placeOf } from "@potluck/sources";
import { useWs } from "@/lib/store";
import { aiReady } from "@/lib/marketAi";
import { demoFinds } from "@/lib/demo";
import { addFound, sampleHunt, startHunt, toTurnOn, useHunt } from "@/lib/hunt";
import { cn } from "@/lib/utils";
import { Card, Empty, IconButton, Select, Textarea } from "@/components/ui";
import { ChatApps } from "@/components/ChatApps";
import { CompanyPanel, H3 } from "@/components/CompanyPanel";
import { CompanyTable } from "@/components/CompanyTable";
import { FieldList } from "@/components/Fields";
import { TurnOn } from "@/components/TurnOn";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";
import { toast } from "@/components/watermelon/toast";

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

/** What Find was asked for. `n` goes up with every press. */
export interface FindRequest { n: number; what: string; where: string }
/** "Dentists, law firms" is two kinds of company. */
export const kindsIn = (t: string) => [...new Map(t.split(/[,;\n]/).map((x) => x.replace(/\s+/g, " ").trim().slice(0, 60)).filter(Boolean).map((x) => [x.toLowerCase(), x])).values()].slice(0, 12);

/** Runs every source, and shows one ranked list of companies that checked out. */
export function Hunt({ req, where }: { req: FindRequest | null; where: string }) {
  const { ws, update, note, demo } = useWs();
  const h = useHunt();
  const [ask, setAsk] = useState(false);
  const [err, setErr] = useState("");
  const [answer, setAnswer] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [seen, setSeen] = useState<string | null>(null);
  const [type, setType] = useState("");
  const [limit, setLimit] = useState(100);

  const ready = aiReady(ws);
  const kinds0 = kindsIn(req?.what ?? "");
  // The sample can look for banks in Kansas, or anywhere in the US.
  const sample = demo && !ready && kinds0.some((k) => /\bbank/i.test(k)) && [undefined, "KS"].includes(placeOf(where).state) && placeOf(where).us;
  const go = (w = ws) => {
    setErr("");
    if (sample) { setPicked(new Set()); sampleHunt(kinds0.map((label) => ({ label, words: [] })), demoFinds()); return; }
    // Web search and News both need an AI. Without one there is nothing to turn on and nothing to wait for.
    if (!ready && w.packId !== "infra-network") { setErr("Connect an AI in Settings to search the web."); return; }
    if (toTurnOn(w).ids.length) { setAsk(true); return; }
    setPicked(new Set()); setType(""); setLimit(100);
    // Search words are made fresh each time, so another press finds other companies.
    void startHunt(w, kinds0.map((label) => ({ label, words: [] })), where);
  };
  useEffect(() => { if (req) go(); }, [req?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  const paste = async (t: string) => {
    setAnswer(t); setErr("");
    if (!t.trim()) return;
    const found = readFound(readJson(t), kinds0);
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
        setTimeout(() => go(next), 0); // the new permission has to be in place first
      }} />
      {(err || h.error) && <p role="alert" className="mb-4 text-sm font-medium text-flesh">{err || h.error}</p>}
      {!!req && !ready && !sample && (
        <Card className="mb-5 space-y-3">
          <p className="text-sm text-mute">Or ask a chat app, then paste its answer.</p>
          <ChatApps label="Search with" prompt={asPlainPrompt(findPrompt({ seller: { product: ws.profile.product ?? "", value: ws.profile.valueProp ?? "" }, types: kinds0, where: where || "the United States", each: 8 }))} onOpen={() => setErr("")} />
          <Textarea value={answer} disabled={h.busy} onChange={(e) => void paste(e.target.value)} aria-label="Paste companies" placeholder="Paste answer" className="min-h-16 font-mono text-xs" />
        </Card>
      )}

      {ran && (
        <section aria-label="Results">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
            <h2 className="flex items-center gap-2 text-base font-semibold" aria-live="polite">{list.length.toLocaleString()} {list.length === 1 ? "company" : "companies"}{h.busy && <RefreshCw size={14} className="animate-spin text-mute" aria-label="Searching" />}</h2>
            {kinds.length > 1 && <Select aria-label="Type" className="w-auto py-1.5 text-xs" value={type} onChange={(e) => { setType(e.target.value); setLimit(100); }}><option value="">All types</option>{kinds.map(([t, n]) => <option key={t} value={t}>{t} ({n})</option>)}</Select>}
          </div>
          {!list.length ? (h.busy ? <div role="status" className="panel grid h-48 place-items-center rounded-2xl text-sm text-mute">Searching. Takes about 30 seconds.</div>
            : <><Empty icon={<Search size={20} />} title="Nothing new" />{/* Why nothing came: which source was busy or off. */}<ul className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-mute" aria-label="Sources">
                {h.steps.map((s) => <li key={s.id}>{s.label} <span className={cn("tabular-nums", s.state === "busy" ? "text-peach" : "text-zinc-200")}>{s.state === "busy" || s.state === "off" ? s.note : s.state === "wait" && !s.count ? "…" : s.count.toLocaleString()}</span></li>)}
              </ul></>) : (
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
