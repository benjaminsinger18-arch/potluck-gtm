import { AnimatePresence, motion } from "motion/react";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Upload, Radar, Download, Search, Trash2, X, FileText, Globe, Ban } from "lucide-react";
import confetti from "canvas-confetti";
import { accountsFromCsv, accountsFromDomains, dedupe, toCsv, type Account, type ScoredAccount } from "@potluck/core";
import { enrich, SOURCES } from "@potluck/sources";
import { useWs } from "@/lib/store";
import { sourceCache } from "@/lib/vault";
import { withFeature } from "@/lib/egress";
import { bridgeAlive, bridgeFetch, bridgeToken } from "@/lib/bridge";
import { download, today, cn } from "@/lib/utils";
import { go } from "@/lib/router";
import { Card, Chip, Empty, Input, Modal, ScoreBar, SectionTitle, Textarea, TierBadge } from "@/components/ui";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";
import { FluidTabs } from "@/components/watermelon/fluid-tabs";
import { LabeledProgress } from "@/components/watermelon/progress";
import { toast } from "@/components/watermelon/toast";

function ImportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { update, note } = useWs();
  const [mode, setMode] = useState("csv");
  const [text, setText] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const preview = useMemo(() => {
    if (!text.trim()) return null;
    try { return mode === "csv" ? accountsFromCsv(text).accounts : accountsFromDomains(text); }
    catch (e) { return (e as Error).message; }
  }, [text, mode]);

  const doImport = () => {
    if (!Array.isArray(preview) || !preview.length) return;
    update((w) => ({ ...w, accounts: dedupe([...w.accounts, ...preview]) }));
    note(`Imported ${preview.length} accounts (${mode === "csv" ? "CSV" : "domain list"})`);
    toast(`${preview.length} accounts in. Scoring…`);
    setText("");
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title="Import accounts" wide>
      <FluidTabs layoutId="import-tabs" active={mode} onChange={setMode} tabs={[{ id: "csv", label: "CSV / spreadsheet", icon: <FileText size={15} /> }, { id: "domains", label: "Paste domains", icon: <Globe size={15} /> }]} />
      <div className="mt-4 space-y-3">
        {mode === "csv" && (
          <div onDragOver={(e) => e.preventDefault()} onDrop={async (e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) setText(await f.text()); }}
            className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line p-6 text-center text-sm text-mute">
            <Upload className="text-flesh" />
            <span>Drop a CSV export from any CRM or sheet, or <button className="text-flesh underline" onClick={() => fileRef.current?.click()}>browse</button>. It never leaves this device.</span>
            <input ref={fileRef} type="file" accept=".csv,.tsv,.txt" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) setText(await f.text()); }} />
          </div>
        )}
        <Textarea value={text} onChange={(e) => setText(e.target.value)} className="min-h-40" placeholder={mode === "csv" ? "company,domain,employees,industry,country\nAcme,acme.com,250,software,us" : "acme.com\nhttps://www.beta.io\ngamma.co.uk"} />
        {typeof preview === "string" && <p className="text-sm text-flesh">{preview}</p>}
        {Array.isArray(preview) && (
          <p className="text-sm text-mute">Found <b className="text-zinc-100">{preview.length}</b> accounts{preview[0] ? <>, e.g. <b className="text-zinc-200">{preview[0].name}</b>{preview[0].domain ? ` (${preview[0].domain})` : ""}</> : ""}. Every other column becomes a field you can score on.</p>
        )}
        <div className="flex justify-end gap-2">
          <ShimmerButton variant="ghost" onClick={onClose}>Cancel</ShimmerButton>
          <ShimmerButton onClick={doImport} disabled={!Array.isArray(preview) || !preview.length}>Import</ShimmerButton>
        </div>
      </div>
    </Modal>
  );
}

function EnrichModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { ws, update, note } = useWs();
  const [running, setRunning] = useState(false);
  const [prog, setProg] = useState({ done: 0, total: 0, label: "" });
  const [bridge, setBridge] = useState(false);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => { if (open) bridgeAlive(bridgeToken()).then(setBridge); }, [open]);
  const enabled = SOURCES.filter((s) => ws.sources.includes(s.id));
  const runnable = enabled.filter((s) => s.browser || bridge);

  const run = async () => {
    setRunning(true);
    abort.current = new AbortController();
    const targets = ws.accounts.filter((a) => a.domain);
    setProg({ done: 0, total: targets.length, label: "Warming up…" });
    const browserSources = runnable.filter((s) => s.browser);
    const bridgeSources = runnable.filter((s) => !s.browser);
    let accounts = targets;
    const errors: string[] = [];
    await withFeature("enrich", async () => {
      if (browserSources.length) {
        const r = await enrich(accounts, browserSources, { fetch: window.fetch.bind(window), cache: sourceCache, signal: abort.current!.signal }, (d, t, a) => setProg({ done: d, total: t, label: a.name }));
        accounts = r.accounts; errors.push(...r.errors.map((e) => `${e.source}: ${e.error}`));
      }
      if (bridgeSources.length) {
        const tok = bridgeToken()!;
        const r = await enrich(accounts, bridgeSources, { fetch: bridgeFetch(tok), cache: sourceCache, signal: abort.current!.signal }, (d, t, a) => setProg({ done: d, total: t, label: `${a.name} (via bridge)` }), 2);
        accounts = r.accounts; errors.push(...r.errors.map((e) => `${e.source}: ${e.error}`));
      }
    });
    const byId = new Map(accounts.map((a) => [a.id, a]));
    update((w) => ({ ...w, accounts: w.accounts.map((a) => byId.get(a.id) ?? a) }));
    note(`Enriched ${accounts.length} accounts with ${runnable.map((s) => s.label).join(", ")}${errors.length ? ` (${errors.length} lookups failed)` : ""}`);
    setRunning(false);
    onClose();
    confetti({ particleCount: 90, spread: 70, origin: { y: 0.3 }, colors: ["#12a866", "#8bc34a", "#e8264b"] });
    toast(errors.length ? `Done. ${errors.length} lookups had no data or failed.` : "Fresh signals in! Accounts enriched.", errors.length ? "info" : "ok");
  };

  return (
    <Modal open={open} onClose={() => { abort.current?.abort(); onClose(); }} title="Enrich with free signals">
      {running ? (
        <div className="py-6"><LabeledProgress label={prog.label} pct={prog.total ? (prog.done / prog.total) * 100 : 5} /><p className="mt-3 text-center text-xs text-mute">{prog.done} / {prog.total}</p></div>
      ) : enabled.length === 0 ? (
        <div className="space-y-4 text-sm text-zinc-300">
          <p>No data sources are on yet. Each one says exactly what it sends before you turn it on.</p>
          <ShimmerButton onClick={() => { onClose(); go("settings"); }}>Choose sources</ShimmerButton>
        </div>
      ) : (
        <div className="space-y-4">
          <ul className="space-y-2">
            {enabled.map((s) => (
              <li key={s.id} className="flex items-start gap-3 rounded-xl border border-line p-3">
                <span className="text-xl">{s.emoji}</span>
                <div className="flex-1 text-sm"><div className="font-semibold">{s.label} {!s.browser && <Chip className={bridge ? "border-rind/40 text-rind" : "border-peach/40 text-peach"}>{bridge ? "via bridge" : "needs CLI bridge"}</Chip>}</div><div className="text-mute">Sends: {s.sends}</div></div>
              </li>
            ))}
          </ul>
          <p className="text-xs text-mute">{ws.accounts.filter((a) => a.domain).length} accounts with a domain. Results are cached (encrypted) for 24h.</p>
          <div className="flex justify-end gap-2">
            <ShimmerButton variant="ghost" onClick={onClose}>Cancel</ShimmerButton>
            <ShimmerButton variant="rind" onClick={run} disabled={!runnable.length}><Radar size={16} /> Run {runnable.length} source{runnable.length === 1 ? "" : "s"}</ShimmerButton>
          </div>
        </div>
      )}
    </Modal>
  );
}

function Detail({ s, onClose }: { s: ScoredAccount; onClose: () => void }) {
  const { update, note } = useWs();
  const a = s.account;
  const fields = Object.entries(a.fields).filter(([k, v]) => !k.startsWith("_src_") && v !== "" && v != null);
  const exclude = () => {
    update((w) => ({ ...w, excludes: [...w.excludes, { name: a.name, domain: a.domain }] }));
    note(`Excluded ${a.name}`, "decision");
    toast(`${a.name} excluded`);
    onClose();
  };
  return (
    <motion.aside initial={{ x: 420, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 420, opacity: 0 }} transition={{ type: "spring", stiffness: 300, damping: 32 }}
      className="glass fixed inset-y-0 right-0 z-40 w-full max-w-md overflow-y-auto border-l p-6 shadow-2xl">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2"><TierBadge tier={s.tier} /><span className="font-mono text-sm text-mute">{s.blend ?? s.score} pts</span></div>
          <h2 className="mt-2 font-display text-2xl font-bold">{a.name}</h2>
          {a.domain && <div className="text-sm text-mute">{a.domain}</div>}
        </div>
        <button onClick={onClose} className="rounded-lg p-1.5 text-mute hover:bg-ink-3 hover:text-zinc-100" aria-label="Close"><X size={18} /></button>
      </div>
      <h3 className="mb-2 text-xs font-bold tracking-widest text-mute uppercase">Why this score</h3>
      <ul className="mb-5 space-y-1 text-sm">{s.why.length ? s.why.map((w) => <li key={w} className={cn(w.startsWith("-") ? "text-flesh-2" : w.startsWith("+") ? "text-rind" : "text-peach")}>{w}</li>) : <li className="text-mute">No rules matched.</li>}</ul>
      {s.lookalikePct !== undefined && <p className="mb-5 text-sm text-zinc-300">Lookalike: <b>{s.lookalikePct}th</b> percentile vs your customers.</p>}
      <h3 className="mb-2 text-xs font-bold tracking-widest text-mute uppercase">Fields</h3>
      <dl className="mb-5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        {fields.map(([k, v]) => <Fragment key={k}><dt className="text-mute">{k}</dt><dd className="truncate">{String(v)}{a.fields[`_src_${k}`] ? <span className="ml-1 text-[10px] text-mute">· {String(a.fields[`_src_${k}`])}</span> : null}</dd></Fragment>)}
      </dl>
      {Object.entries(a.lists ?? {}).filter(([, l]) => l.length).map(([k, l]) => (
        <div key={k} className="mb-4">
          <h3 className="mb-2 text-xs font-bold tracking-widest text-mute uppercase">{k} ({l.length})</h3>
          <div className="flex flex-wrap gap-1.5">{l.slice(0, 30).map((x) => <Chip key={x}>{x}</Chip>)}</div>
        </div>
      ))}
      <div className="mt-6 flex gap-2">
        <ShimmerButton variant="danger" size="sm" onClick={exclude}><Ban size={14} /> Exclude</ShimmerButton>
      </div>
    </motion.aside>
  );
}

export function Accounts() {
  const { ws, scored, update, note } = useWs();
  const [tab, setTab] = useState("all");
  const [q, setQ] = useState("");
  const [imp, setImp] = useState(false);
  const [enr, setEnr] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [limit, setLimit] = useState(100);

  useEffect(() => {
    const i = () => setImp(true), e = () => setEnr(true);
    window.addEventListener("potluck:import", i); window.addEventListener("potluck:enrich", e);
    return () => { window.removeEventListener("potluck:import", i); window.removeEventListener("potluck:enrich", e); };
  }, []);

  const rows = scored.filter((s) => (tab === "all" || s.tier === tab || (tab === "other" && !["A", "B", "C"].includes(s.tier))) && (s.account.name + " " + (s.account.domain ?? "")).toLowerCase().includes(q.toLowerCase()));
  const n = (t: string) => scored.filter((s) => s.tier === t).length;
  const selected = scored.find((s) => s.account.id === sel);

  const exportCsv = () => {
    const keys = [...new Set(ws.accounts.flatMap((a) => Object.keys(a.fields)).filter((k) => !k.startsWith("_src_")))].sort();
    const out = [["name", "domain", "tier", "score", "blend", "why", ...keys], ...scored.map((s) => [s.account.name, s.account.domain ?? "", s.tier, s.score, s.blend ?? "", s.why.join("; "), ...keys.map((k) => s.account.fields[k] ?? "")])];
    download(`potluck-accounts-${today()}.csv`, toCsv(out), "text/csv");
  };

  const clearAll = () => {
    if (!ws.accounts.length) return;
    const n = ws.accounts.length;
    update((w) => ({ ...w, accounts: [] as Account[], drafts: [] }));
    note(`Removed all ${n} accounts`, "decision");
    toast(`Removed ${n} accounts`);
  };

  return (
    <div>
      <SectionTitle title="Accounts" sub="Everything you import is scored instantly with your rules. Click a row to see why."
        right={<div className="flex flex-wrap gap-2">
          <ShimmerButton variant="ghost" onClick={() => setImp(true)}><Upload size={16} /> Import</ShimmerButton>
          <ShimmerButton variant="rind" onClick={() => setEnr(true)} disabled={!ws.accounts.length}><Radar size={16} /> Enrich</ShimmerButton>
          <ShimmerButton variant="ghost" onClick={exportCsv} disabled={!ws.accounts.length}><Download size={16} /> CSV</ShimmerButton>
        </div>} />
      {ws.accounts.length === 0 ? (
        <Empty icon="🍉" title="No accounts yet">Import a CSV from your CRM, paste a list of domains, or load the demo in the setup wizard.<div className="mt-4"><ShimmerButton onClick={() => setImp(true)}><Upload size={16} /> Import accounts</ShimmerButton></div></Empty>
      ) : (
        <Card className="p-0">
          <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
            <FluidTabs layoutId="acct-tabs" active={tab} onChange={setTab} tabs={[
              { id: "all", label: `All ${scored.length}` }, { id: "A", label: `A ${n("A")}` }, { id: "B", label: `B ${n("B")}` }, { id: "C", label: `C ${n("C")}` },
              { id: "other", label: `Other ${scored.length - n("A") - n("B") - n("C")}` },
            ]} />
            <div className="relative ml-auto w-full max-w-60">
              <Search size={15} className="absolute top-1/2 left-3 -translate-y-1/2 text-mute" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter…" className="py-2 pl-9" />
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-[11px] tracking-wider text-mute uppercase"><th className="px-4 py-2.5">Tier</th><th className="px-4">Account</th><th className="w-40 px-4">Score</th><th className="hidden px-4 md:table-cell">Why</th></tr></thead>
              <tbody>
                <AnimatePresence initial={false}>
                  {rows.slice(0, limit).map((s) => (
                    <motion.tr layout key={s.account.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ type: "spring", stiffness: 400, damping: 40 }}
                      onClick={() => setSel(s.account.id)} className="cursor-pointer border-t border-line/60 hover:bg-ink-3">
                      <td className="px-4 py-3"><TierBadge tier={s.tier} /></td>
                      <td className="px-4"><div className="font-semibold">{s.account.name}</div><div className="text-xs text-mute">{s.account.domain}</div></td>
                      <td className="px-4"><div className="mb-1 font-mono text-xs">{s.blend ?? s.score}</div><ScoreBar score={s.blend ?? s.score} /></td>
                      <td className="hidden max-w-md truncate px-4 text-xs text-mute md:table-cell">{s.why.slice(0, 3).join(" · ")}</td>
                    </motion.tr>
                  ))}
                </AnimatePresence>
              </tbody>
            </table>
            {rows.length > limit && <div className="p-4 text-center"><ShimmerButton variant="ghost" size="sm" onClick={() => setLimit((l) => l + 200)}>Show more ({rows.length - limit})</ShimmerButton></div>}
          </div>
          <div className="flex justify-end border-t border-line p-3">
            <button onClick={clearAll} className="flex items-center gap-1.5 text-xs text-mute hover:text-flesh"><Trash2 size={13} /> Remove all accounts</button>
          </div>
        </Card>
      )}
      <ImportModal open={imp} onClose={() => setImp(false)} />
      <EnrichModal open={enr} onClose={() => setEnr(false)} />
      <AnimatePresence>{selected && <Detail s={selected} onClose={() => setSel(null)} />}</AnimatePresence>
    </div>
  );
}
