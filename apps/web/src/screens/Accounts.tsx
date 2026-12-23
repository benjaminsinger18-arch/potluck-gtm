import { AnimatePresence, motion } from "motion/react";
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Image as ImageIcon, Upload, Radar, Download, Search, Trash2, X, FileText, Globe, Ban, Undo2, Pencil, ArrowUp, ArrowDown } from "lucide-react";
import { CAN_APOLLO } from "@/lib/meta";
import confetti from "canvas-confetti";
import { COMPUTED_PREFIX, accountsFromCsv, accountsFromDomains, buildMatcher, coerce, dedupe, groupOf, guessColumns, parseCsv, sortByGroup, toCsv, validDomain, type Account, type ScoredAccount } from "@potluck/core";
import { enrich, SOURCES } from "@potluck/sources";
import { useWs } from "@/lib/store";
import { sourceCache } from "@/lib/vault";
import { withFeature } from "@/lib/egress";
import { bridgeAlive, bridgeFetch, bridgeToken } from "@/lib/bridge";
import { download, today, cn } from "@/lib/utils";
import { SHEET_TYPES, readSheet } from "@/lib/sheet";
import { go } from "@/lib/router";
import { Card, Chip, CompanyIcon, Empty, Field, Input, Modal, ScoreBar, SectionTitle, Select, Textarea, TierBadge, HelperCommand } from "@/components/ui";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";
import { FluidTabs } from "@/components/watermelon/fluid-tabs";
import { LabeledProgress } from "@/components/watermelon/progress";
import { toast } from "@/components/watermelon/toast";

const OPEN_KEY = "potluck:acct-open";
const PAGE = 100;

/** Jump to Companies on a group tab, optionally with one company open. */
export function openAccounts(tab: "all" | "A" | "B" | "C" | "other" = "all", id?: string) {
  try { sessionStorage.setItem(OPEN_KEY, JSON.stringify({ tab, id })); } catch { /* storage off */ }
  go("accounts");
}
function readOpen(): { tab?: string; id?: string } {
  try { const v = sessionStorage.getItem(OPEN_KEY); return v ? JSON.parse(v) : {}; } catch { return {}; }
}

const H3 = ({ children }: { children: ReactNode }) => <h3 className="mb-2 text-xs font-semibold text-mute">{children}</h3>;

function ImportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { ws, update, note } = useWs();
  const [mode, setMode] = useState("csv");
  const [text, setText] = useState("");
  const [file, setFile] = useState("");
  const [bad, setBad] = useState("");
  const [busy, setBusy] = useState(false);
  const reading = useRef(0);
  const [col, setCol] = useState(-1); // -1: the column Potluck found
  const fileRef = useRef<HTMLInputElement>(null);

  const load = async (f: File | undefined) => {
    if (!f) return;
    const n = ++reading.current; // a second file picked meanwhile wins
    setFile(f.name); setCol(-1); setText(""); setBad(""); setBusy(true);
    try { const t = await readSheet(f); if (n === reading.current) setText(t); }
    catch (e) { if (n === reading.current) setBad(/^(?:Save it|Can't read|Empty|No text|This PDF)/.test((e as Error).message) ? (e as Error).message : "Can't read this file"); }
    finally { if (n === reading.current) setBusy(false); }
  };

  const preview = useMemo(() => {
    if (!text.trim()) return null;
    try { return mode === "csv" ? accountsFromCsv(text, col >= 0 ? { name: col } : undefined).accounts : accountsFromDomains(text); }
    catch (e) { const m = (e as Error).message; return /company name or domain/i.test(m) ? "Need a company or domain column." : m; }
  }, [text, mode, col]);
  const header = useMemo(() => (mode === "csv" ? (parseCsv(text.slice(0, 20_000))[0] ?? []).map((h) => h.trim()) : []), [text, mode]);
  const nameCol = col >= 0 ? col : guessColumns(header).name;
  // An order export lists one customer many times.
  const same = useMemo(() => Array.isArray(preview) && preview.length > 1 && dedupe([], preview).length === 1, [preview]);
  // How many are actually new after merging duplicates with what's already here.
  const fresh = Array.isArray(preview) ? Math.max(0, dedupe(ws.accounts, preview).length - ws.accounts.length) : 0;

  const close = () => { reading.current++; setBusy(false); setBad(""); setText(""); setFile(""); setCol(-1); if (fileRef.current) fileRef.current.value = ""; onClose(); };

  const doImport = () => {
    if (!Array.isArray(preview) || !preview.length) return;
    update((w) => ({ ...w, accounts: dedupe(w.accounts, preview) }));
    note(`Imported ${preview.length} rows, ${fresh} new (${mode === "csv" ? "CSV" : "domain list"})`);
    toast(fresh ? `${fresh} added${preview.length > fresh ? `, ${preview.length - fresh} merged` : ""}` : `${preview.length} merged, none new`);
    close();
  };

  return (
    <Modal open={open} onClose={close} title="Add companies" wide>
      <FluidTabs active={mode} onChange={setMode} tabs={[{ id: "csv", label: "Spreadsheet", icon: <FileText size={15} /> }, { id: "domains", label: "Domains", icon: <Globe size={15} /> }]} />
      <div className="mt-4 space-y-3">
        {mode === "csv" && (
          <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void load(e.dataTransfer.files[0]); }}
            className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line p-6 text-center text-sm text-mute">
            <Upload className="text-rind" aria-hidden />
            <span>{file ? <b className="text-zinc-200">{file}</b> : "Drop a CSV, Excel or PDF"} or <button type="button" className="text-rind underline" onClick={() => fileRef.current?.click()}>{file ? "pick another" : "browse"}</button></span>
            <input ref={fileRef} type="file" accept={SHEET_TYPES} hidden onChange={(e) => void load(e.target.files?.[0])} />
          </div>
        )}
        <Textarea aria-label={mode === "csv" ? "CSV text" : "Domains"} value={text} onChange={(e) => { reading.current++; setBusy(false); setBad(""); setText(e.target.value); setFile(""); setCol(-1); }} className="min-h-40 font-mono text-xs"
          placeholder={mode === "csv" ? "company,domain,employees,industry,country\nAcme,acme.com,250,software,us" : "acme.com\nhttps://www.beta.io\ngamma.co.uk"} />
        {header.length > 1 && (
          <Field label="Company column">{(id) => (
            <Select id={id} value={nameCol} onChange={(e) => setCol(Number(e.target.value))}>
              {nameCol < 0 && <option value={-1}>Pick one</option>}
              {header.map((h, i) => h && <option key={i} value={i}>{h}</option>)}
            </Select>
          )}</Field>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="min-w-0 text-sm text-mute" aria-live="polite">
            {busy ? "Reading" : bad ? <span className="text-flesh">{bad}</span> : typeof preview === "string" ? <span className="text-flesh">{preview}</span>
              : Array.isArray(preview) ? (preview.length
                ? <><b className="text-zinc-100 tabular-nums">{preview.length}</b> found, <b className="text-zinc-100 tabular-nums">{fresh}</b> new{preview[0] ? <span className="hidden sm:inline">. {same ? "All rows are" : "First:"} {preview[0].name}</span> : null}</>
                : <span className="text-flesh">{mode === "csv" ? "No rows." : "No domains."}</span>)
              : file ? <span className="text-flesh">Empty file</span> : null}
          </p>
          <div className="ml-auto flex gap-2">
            <ShimmerButton variant="ghost" onClick={close}>Cancel</ShimmerButton>
            <ShimmerButton onClick={doImport} disabled={!Array.isArray(preview) || !preview.length}>{!Array.isArray(preview) || !preview.length ? "Add" : fresh > 0 ? `Add ${fresh}` : `Update ${preview.length}`}</ShimmerButton>
          </div>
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
  useEffect(() => {
    if (!open) return;
    let live = true;
    bridgeAlive(bridgeToken()).then((b) => { if (live) setBridge(b); }).catch(() => live && setBridge(false));
    return () => { live = false; };
  }, [open]);
  const enabled = SOURCES.filter((s) => ws.sources.includes(s.id));
  const runnable = enabled.filter((s) => s.browser || bridge);
  const targetCount = ws.accounts.filter((a) => a.domain).length;

  const run = async () => {
    const ctl = new AbortController();
    abort.current = ctl;
    setRunning(true);
    const targets = ws.accounts.filter((a) => a.domain);
    setProg({ done: 0, total: targets.length, label: "Starting…" });
    const browserSources = runnable.filter((s) => s.browser);
    const bridgeSources = runnable.filter((s) => !s.browser);
    let accounts = targets;
    const errors: string[] = [];
    let failed = false;
    try {
      await withFeature("enrich", async () => {
        if (browserSources.length) {
          const r = await enrich(accounts, browserSources, { fetch: window.fetch.bind(window), cache: sourceCache, signal: ctl.signal }, (d, t, a) => setProg({ done: d, total: t, label: a.name }));
          accounts = r.accounts; errors.push(...r.errors.map((e) => `${e.source}: ${e.error}`));
        }
        if (bridgeSources.length && !ctl.signal.aborted) {
          const tok = bridgeToken()!;
          const r = await enrich(accounts, bridgeSources, { fetch: bridgeFetch(tok), cache: sourceCache, signal: ctl.signal }, (d, t, a) => setProg({ done: d, total: t, label: `${a.name} (helper)` }), 2);
          accounts = r.accounts; errors.push(...r.errors.map((e) => `${e.source}: ${e.error}`));
        }
      });
    } catch (e) {
      failed = true;
      toast(`Stopped: ${(e as Error).message}`, "info");
    } finally {
      setRunning(false);
      abort.current = null;
    }
    // Keep whatever came back, even after a stop.
    const byId = new Map(accounts.map((a) => [a.id, a]));
    update((w) => ({ ...w, accounts: w.accounts.map((a) => byId.get(a.id) ?? a) }));
    const got = accounts.filter((a) => a.updatedAt).length;
    note(`Enriched ${got} of ${targets.length} accounts with ${runnable.map((s) => s.label).join(", ")}${errors.length ? ` (${errors.length} lookups failed)` : ""}${ctl.signal.aborted ? " (stopped)" : ""}`);
    if (failed) return;
    if (ctl.signal.aborted) { toast(`Stopped. ${got} updated.`, "info"); return; }
    onClose();
    confetti({ particleCount: 90, spread: 70, origin: { y: 0.3 }, colors: ["#0b7d47", "#2fa86a", "#f6c443", "#c98a06", "#8fd36a"], disableForReducedMotion: true });
    toast(errors.length ? `Done. ${errors.length} lookups empty or failed.` : "Done. Info updated.", errors.length ? "info" : "ok");
  };

  const stop = () => abort.current?.abort();

  return (
    <Modal open={open} onClose={() => { stop(); onClose(); }} title="Find info">
      {running ? (
        <div className="py-6">
          <LabeledProgress label={prog.label} pct={prog.total ? (prog.done / prog.total) * 100 : 5} />
          <div className="mt-3 flex items-center justify-between text-xs text-mute">
            <span className="tabular-nums">{prog.done} / {prog.total}</span>
            <ShimmerButton variant="ghost" size="sm" onClick={stop}>Stop</ShimmerButton>
          </div>
        </div>
      ) : enabled.length === 0 ? (
        <div className="space-y-4 text-sm text-zinc-300">
          <p>No sources on.</p>
          <ShimmerButton onClick={() => { onClose(); go("settings"); }}>Pick sources</ShimmerButton>
        </div>
      ) : (
        <div className="space-y-4">
          <ul className="space-y-2">
            {enabled.map((s) => (
              <li key={s.id} className="flex items-start gap-3 rounded-xl border border-line p-3">
                <span className="text-xl" aria-hidden>{s.emoji}</span>
                <div className="min-w-0 flex-1 text-sm">
                  <div className="flex flex-wrap items-center gap-2 font-semibold">{s.label} {!s.browser && <Chip className={bridge ? "border-rind/40 text-rind" : "border-peach/40 text-peach"}>{bridge ? "Helper on" : "Needs helper"}</Chip>}</div>
                  {!s.browser && !bridge && <HelperCommand className="mt-2 max-w-full overflow-x-auto" />}
                </div>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-mute tabular-nums">{targetCount ? `${targetCount} with a domain` : "No domains to look up."}</p>
            <div className="ml-auto flex gap-2">
              <ShimmerButton variant="ghost" onClick={onClose}>Cancel</ShimmerButton>
              <ShimmerButton variant="rind" onClick={run} disabled={!runnable.length || !targetCount}><Radar size={16} /> Run {runnable.length}</ShimmerButton>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

type SortKey = "group" | "name" | "score";
const TIER_RANK: Record<string, number> = { A: 0, B: 1, C: 2, ENTERPRISE: 3, OFFSHORE: 4, CHECK: 5, CUSTOMER: 6, EXCLUDED: 7 };

function SortTh({ k, label, sort, onSort, className }: { k: SortKey; label: string; sort: { key: SortKey; dir: 1 | -1 } | null; onSort: (k: SortKey) => void; className?: string }) {
  const on = sort?.key === k;
  return (
    <th scope="col" className={className} aria-sort={on ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
      <button type="button" onClick={() => onSort(k)} className={cn("inline-flex items-center gap-1 hover:text-zinc-100", on && "text-zinc-100")}>
        {label}{on && (sort.dir === 1 ? <ArrowUp size={12} aria-hidden /> : <ArrowDown size={12} aria-hidden />)}
      </button>
    </th>
  );
}

function Detail({ s, onClose }: { s: ScoredAccount; onClose: () => void }) {
  const { ws, update, note } = useWs();
  const a = s.account;
  const fields = Object.entries(a.fields).filter(([k, v]) => !k.startsWith("_src_") && k !== "place_id" && v !== "" && v != null);
  const excludedBy = ws.excludes.filter((e) => buildMatcher([e])(a.name, a.domain));
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({ name: a.name, domain: a.domain ?? "", fields: fields.map(([k, v]) => [k, String(v)] as [string, string]) });
  const [confirmDel, setConfirmDel] = useState(false);
  useEffect(() => { if (!confirmDel) return; const t = setTimeout(() => setConfirmDel(false), 4000); return () => clearTimeout(t); }, [confirmDel]);
  const badDomain = draft.domain.trim() !== "" && !validDomain(draft.domain);
  const saveEdit = () => {
    const name = draft.name.trim();
    if (!name || badDomain) return;
    const domain = validDomain(draft.domain) || undefined;
    update((w) => ({ ...w, accounts: w.accounts.map((x) => x.id !== a.id ? x : {
      ...x, name, domain, updatedAt: new Date().toISOString(),
      fields: { ...x.fields, ...Object.fromEntries(draft.fields.map(([k, v]) => [k, coerce(v)])) },
    }) }));
    note(`Edited ${name}`);
    setEditing(false);
    toast("Saved");
  };
  const remove = () => {
    if (!confirmDel) { setConfirmDel(true); return; }
    update((w) => ({ ...w, accounts: w.accounts.filter((x) => x.id !== a.id) }));
    note(`Deleted ${a.name}`, "decision");
    toast(`${a.name} deleted`);
    onClose();
  };

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  const exclude = () => {
    if (excludedBy.length) return;
    update((w) => ({ ...w, excludes: [...w.excludes, { name: a.name, domain: a.domain }] }));
    note(`Excluded ${a.name}`, "decision");
    toast(`${a.name} excluded`);
    onClose();
  };
  const include = () => {
    const drop = new Set(excludedBy);
    update((w) => ({ ...w, excludes: w.excludes.filter((e) => !drop.has(e)) }));
    note(`Un-excluded ${a.name}`, "decision");
    toast(`${a.name} back in`);
  };

  return (
    <>
      <motion.div className="fixed inset-0 z-40 bg-seed/20" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} aria-hidden />
      <motion.aside role="dialog" aria-modal aria-label={a.name}
        initial={{ x: 420, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 420, opacity: 0 }} transition={{ type: "spring", stiffness: 300, damping: 32 }}
        className="glass-pop fixed inset-y-0 right-0 z-40 w-full max-w-md overflow-y-auto rounded-l-3xl p-6 outline-none">
        <div className="mb-5 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2"><TierBadge tier={groupOf(s)} />{s.grade && <TierBadge tier={s.tier} />}<span className="font-mono text-sm text-mute tabular-nums">{s.score} pts</span>{s.blend !== undefined && <span className="font-mono text-sm text-mute tabular-nums">Blend {s.blend}</span>}</div>
            <h2 className="mt-2 line-clamp-2 font-display text-2xl font-bold break-words" title={a.name}>{a.name}</h2>
            {a.domain && <a href={`https://${a.domain}`} target="_blank" rel="noreferrer noopener" className="text-sm text-mute hover:text-rind hover:underline">{a.domain}</a>}
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-mute hover:bg-ink-3 hover:text-zinc-100" aria-label="Close"><X size={18} /></button>
        </div>
        <H3>Why</H3>
        <ul className="mb-5 space-y-1 text-sm">{s.why.length ? s.why.map((w, i) => <li key={`${i}-${w}`} className={cn(w.startsWith("-") ? "text-flesh-2" : w.startsWith("+") ? "text-rind" : "text-peach")}>{w}</li>) : <li className="text-mute">No rules matched.</li>}</ul>
        {s.lookalikePct !== undefined && <p className="mb-5 text-sm text-zinc-300">Like your customers: <b className="tabular-nums">{s.lookalikePct}th</b> pct</p>}
        {editing ? (
          <form className="mb-5 space-y-3" onSubmit={(e) => { e.preventDefault(); saveEdit(); }}>
            <label className="block text-xs text-mute">Name<Input className="mt-1" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} aria-invalid={!draft.name.trim()} /></label>
            <label className="block text-xs text-mute">Domain<Input className="mt-1" value={draft.domain} onChange={(e) => setDraft({ ...draft, domain: e.target.value })} aria-invalid={badDomain} /></label>
            {badDomain && <p role="alert" className="text-xs text-flesh">Not a domain</p>}
            {draft.fields.map(([k, v], i) => (
              <label key={k} className="block text-xs text-mute">{k}<Input className="mt-1" value={v} onChange={(e) => setDraft({ ...draft, fields: draft.fields.map((f, j) => j === i ? [k, e.target.value] : f) })} /></label>
            ))}
            <div className="flex gap-2">
              <ShimmerButton type="submit" size="sm" disabled={!draft.name.trim() || badDomain}>Save</ShimmerButton>
              <ShimmerButton type="button" variant="ghost" size="sm" onClick={() => setEditing(false)}>Cancel</ShimmerButton>
            </div>
          </form>
        ) : fields.length > 0 && <>
          <H3>Fields</H3>
          <dl className="mb-5 grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
            {fields.map(([k, v]) => <Fragment key={k}><dt className="truncate text-mute">{k}</dt><dd className="min-w-0 truncate" title={String(v)}>{String(v)}{a.fields[`_src_${k}`] ? <span className="ml-1 text-[10px] text-mute">({String(a.fields[`_src_${k}`])})</span> : null}</dd></Fragment>)}
          </dl>
        </>}
        {Object.entries(a.lists ?? {}).filter(([, l]) => l.length).map(([k, l]) => (
          <div key={k} className="mb-4">
            <H3>{k} <span className="tabular-nums">{l.length}</span></H3>
            <div className="flex flex-wrap gap-1.5">{l.slice(0, 30).map((x, i) => <Chip key={`${i}-${x}`}>{x}</Chip>)}{l.length > 30 && <Chip>+{l.length - 30}</Chip>}</div>
          </div>
        ))}
        <div className="mt-6 flex gap-2 border-t border-line pt-4">
          {excludedBy.length
            ? <ShimmerButton variant="ghost" size="sm" onClick={include}><Undo2 size={14} /> Include</ShimmerButton>
            : <ShimmerButton variant="danger" size="sm" onClick={exclude}><Ban size={14} /> Exclude</ShimmerButton>}
          {!editing && <ShimmerButton variant="ghost" size="sm" onClick={() => setEditing(true)}><Pencil size={14} /> Edit</ShimmerButton>}
          <ShimmerButton variant="danger" size="sm" className="ml-auto" onClick={remove} onBlur={() => setConfirmDel(false)}><Trash2 size={14} /> {confirmDel ? "Delete? Click again" : "Delete"}</ShimmerButton>
        </div>
      </motion.aside>
    </>
  );
}

export function Accounts() {
  const { ws, scored, update, note } = useWs();
  const [initial] = useState(readOpen);
  useEffect(() => { try { sessionStorage.removeItem(OPEN_KEY); } catch { /* storage off */ } }, []);
  const [tab, setTab] = useState(initial.tab ?? "all");
  const [q, setQ] = useState("");
  const [imp, setImp] = useState(false);
  const [enr, setEnr] = useState(false);
  const [sel, setSel] = useState<string | null>(initial.id ?? null);
  const [limit, setLimit] = useState(PAGE);
  const [confirmClear, setConfirmClear] = useState(false);
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 } | null>(null);
  const toggleSort = (key: SortKey) => setSort((cur) => cur?.key !== key ? { key, dir: key === "score" ? -1 : 1 } : cur.dir === (key === "score" ? -1 : 1) ? { key, dir: cur.dir === 1 ? -1 : 1 } : null);

  useEffect(() => {
    const i = () => setImp(true), e = () => setEnr(true);
    window.addEventListener("potluck:import", i); window.addEventListener("potluck:enrich", e);
    return () => { window.removeEventListener("potluck:import", i); window.removeEventListener("potluck:enrich", e); };
  }, []);

  // Reset paging when the filter changes.
  useEffect(() => { setLimit(PAGE); }, [tab, q]);
  useEffect(() => { if (!confirmClear) return; const t = setTimeout(() => setConfirmClear(false), 4000); return () => clearTimeout(t); }, [confirmClear]);

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of scored) m.set(groupOf(s), (m.get(groupOf(s)) ?? 0) + 1);
    return m;
  }, [scored]);
  const n = (t: string) => counts.get(t) ?? 0;
  const needle = q.trim().toLowerCase();
  const rows = useMemo(() => sortByGroup(scored).filter((s) =>
    (tab === "all" || groupOf(s) === tab || (tab === "other" && !["A", "B", "C"].includes(groupOf(s))))
    && (!needle || `${s.account.name} ${s.account.domain ?? ""}`.toLowerCase().includes(needle))), [scored, tab, needle]);
  const sorted = useMemo(() => {
    if (!sort) return rows;
    const cmp: Record<SortKey, (x: ScoredAccount, y: ScoredAccount) => number> = {
      group: (x, y) => (TIER_RANK[groupOf(x)] ?? 9) - (TIER_RANK[groupOf(y)] ?? 9),
      name: (x, y) => x.account.name.localeCompare(y.account.name),
      score: (x, y) => x.score - y.score,
    };
    return [...rows].sort((x, y) => sort.dir * cmp[sort.key](x, y) || x.account.name.localeCompare(y.account.name));
  }, [rows, sort]);
  const selected = sel ? scored.find((s) => s.account.id === sel) : undefined;
  const has = ws.accounts.length > 0;
  const longTier = scored.some((s) => groupOf(s).length > 2); // ENTERPRISE and friends need a wider column

  const filtered = sorted.length !== scored.length;
  const exportCsv = () => {
    // Same shape the importer reads: fields as columns, lists joined with "; ", computed columns prefixed so import skips them.
    const keys = [...new Set(ws.accounts.flatMap((a) => Object.keys(a.fields)).filter((k) => !k.startsWith("_src_") && !["name", "domain"].includes(k.toLowerCase())))].sort();
    const listKeys = [...new Set(ws.accounts.flatMap((a) => Object.keys(a.lists ?? {})))].filter((k) => !keys.includes(k)).sort();
    const computed = ["tier", "score", "blend", "why"].map((k) => COMPUTED_PREFIX + k);
    // Export what's on screen: the open tab, search and sort.
    const out = [["name", "domain", ...keys, ...listKeys, ...computed], ...sorted.map((s) => [s.account.name, s.account.domain ?? "", ...keys.map((k) => s.account.fields[k] ?? ""), ...listKeys.map((k) => (s.account.lists?.[k] ?? []).join("; ")), s.tier, s.score, s.blend ?? "", s.why.join("; ")])];
    download(`potluck-companies-${today()}.csv`, toCsv(out), "text/csv");
    toast(`Exported ${sorted.length}`);
  };

  const clearAll = () => {
    if (!ws.accounts.length) return;
    if (!confirmClear) { setConfirmClear(true); return; }
    const total = ws.accounts.length;
    update((w) => ({ ...w, accounts: [] as Account[], drafts: [] }));
    note(`Removed all ${total} accounts`, "decision");
    toast(`Removed ${total}`);
    setConfirmClear(false);
    setSel(null);
  };

  const open = (id: string) => setSel(id);

  return (
    <div>
      <SectionTitle title="Companies" doc="companies" sub={has ? `${ws.accounts.length.toLocaleString()} total, ${n("A")} in A` : undefined}
        right={has && <div className="flex flex-wrap gap-2">
          <ShimmerButton variant="ghost" onClick={() => setImp(true)}><Upload size={16} /> Add</ShimmerButton>
          <ShimmerButton variant="ghost" onClick={exportCsv} disabled={!sorted.length} aria-label={filtered ? `Export ${sorted.length} shown as CSV` : "Export CSV"} title={filtered ? `Export the ${sorted.length} shown` : "Export CSV"}><Download size={16} /><span className="hidden sm:inline">{filtered ? `Export ${sorted.length}` : "Export"}</span></ShimmerButton>
          {CAN_APOLLO && !ws.icons && ws.accounts.some((a) => a.domain) && <ShimmerButton variant="ghost" onClick={() => { update((w) => ({ ...w, icons: true })); note("Company icons turned on", "decision"); }}><ImageIcon size={16} /> Icons</ShimmerButton>}
          <ShimmerButton variant="rind" onClick={() => setEnr(true)}><Radar size={16} /> Find info</ShimmerButton>
        </div>} />
      {!has ? (
        <Empty icon="🪙" title="No companies yet">
          <p className="mb-4">Drop a CSV or paste domains.</p>
          <ShimmerButton onClick={() => setImp(true)}><Upload size={16} /> Add companies</ShimmerButton>
        </Empty>
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="flex flex-col gap-3 border-b border-line p-3 sm:flex-row sm:items-center sm:p-4">
            <div className="min-w-0">
              <FluidTabs active={tab} onChange={setTab} tabs={[
                { id: "all", label: `All ${scored.length}` }, { id: "A", label: `A ${n("A")}` }, { id: "B", label: `B ${n("B")}` }, { id: "C", label: `C ${n("C")}` },
                { id: "other", label: `Other ${scored.length - n("A") - n("B") - n("C")}` },
              ]} />
            </div>
            <div className="relative w-full sm:ml-auto sm:max-w-64">
              <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-mute" aria-hidden />
              <Input type="search" aria-label="Search companies" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setQ("")} placeholder="Search name or domain" className="py-2 pr-9 pl-9" />
              {q && <button onClick={() => setQ("")} aria-label="Clear search" className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1 text-mute hover:text-zinc-100"><X size={14} /></button>}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full table-fixed text-sm">
              <thead>
                <tr className="text-left text-xs font-medium text-mute">
                  <SortTh k="group" label="Group" sort={sort} onSort={toggleSort} className={cn("px-3 py-2.5 sm:px-4", longTier ? "w-24 sm:w-32" : "w-16 sm:w-20")} />
                  <SortTh k="name" label="Company" sort={sort} onSort={toggleSort} className="px-3 sm:px-4" />
                  <SortTh k="score" label="Score" sort={sort} onSort={toggleSort} className="w-24 px-3 sm:w-36 sm:px-4" />
                  <th scope="col" className="hidden w-[38%] px-4 md:table-cell">Why</th>
                </tr>
              </thead>
              <tbody>
                {sorted.slice(0, limit).map((s) => (
                  <tr key={s.account.id} tabIndex={0} aria-label={`${s.account.name}, group ${groupOf(s)}${s.grade ? `, ${s.tier.toLowerCase()}` : ""}, score ${s.score}`}
                    onClick={() => open(s.account.id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(s.account.id); } }}
                    className={cn("cursor-pointer border-t border-line/60 transition-colors hover:bg-rind/6 focus-visible:bg-rind/10 focus-visible:outline-none", sel === s.account.id && "bg-ink-3")}>
                    <td className="py-3 pr-1 pl-3 sm:px-4"><TierBadge tier={groupOf(s)} /></td>
                    <td className="min-w-0 px-3 sm:px-4"><div className="flex items-center gap-3"><CompanyIcon name={s.account.name} domain={s.account.domain} on={CAN_APOLLO && !!ws.icons} className="hidden sm:grid" /><div className="min-w-0"><div className="flex items-center gap-2"><span className="truncate font-semibold">{s.account.name}</span>{s.grade && <TierBadge tier={s.tier} />}</div>{s.account.domain && <div className="truncate text-xs text-mute">{s.account.domain}</div>}</div></div></td>
                    <td className="px-3 sm:px-4"><div className="mb-1 font-mono text-xs tabular-nums">{s.score}{s.blend !== undefined && <span className="ml-1.5 hidden text-mute sm:inline">Blend {s.blend}</span>}</div><ScoreBar score={s.score} /></td>
                    <td className="hidden truncate px-4 text-xs text-mute md:table-cell">{s.why.slice(0, 3).join(", ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length === 0 && (
              <div className="px-4 py-10 text-center text-sm text-mute">
                No matches. {(q || tab !== "all") && <button className="text-rind underline" onClick={() => { setQ(""); setTab("all"); }}>Clear filters</button>}
              </div>
            )}
            {rows.length > limit && <div className="p-4 text-center"><ShimmerButton variant="ghost" size="sm" onClick={() => setLimit((l) => l + 200)}>Show more ({(rows.length - limit).toLocaleString()})</ShimmerButton></div>}
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 text-xs text-mute">
            <span className="tabular-nums">{Math.min(limit, rows.length).toLocaleString()} of {rows.length.toLocaleString()}</span>
            <button onClick={clearAll} onBlur={() => setConfirmClear(false)}
              className={cn("flex items-center gap-1.5 rounded-md px-2 py-1 transition-colors", confirmClear ? "bg-flesh/15 font-semibold text-flesh" : "hover:text-flesh")}>
              <Trash2 size={13} aria-hidden /> {confirmClear ? `Remove all ${ws.accounts.length}? Click again` : "Remove all"}
            </button>
          </div>
        </Card>
      )}
      <ImportModal open={imp} onClose={() => setImp(false)} />
      <EnrichModal open={enr} onClose={() => setEnr(false)} />
      <AnimatePresence>{selected && <Detail key={selected.account.id} s={selected} onClose={() => setSel(null)} />}</AnimatePresence>
    </div>
  );
}
