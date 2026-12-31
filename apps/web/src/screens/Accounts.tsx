import { AnimatePresence } from "motion/react";
import { useEffect, useMemo, useRef, useState, useDeferredValue } from "react";
import { Image as ImageIcon, Upload, Radar, Download, Search, Trash2, X, FileText, Globe, Ban, Undo2, Pencil, ArrowUp, ArrowDown, Check, MapPin } from "lucide-react";
import { CAN_APOLLO } from "@/lib/meta";
import { CALL_SAY, CHANNELS, COMPUTED_PREFIX, accountsFromCsv, accountsFromDomains, buildMatcher, channelOf, coerce, dedupe, groupOf, guessColumns, isProspect, parseCsv, sortByGroup, toCsv, toLookUp, touches, typeOf, validDomain, type Account, type ScoredAccount } from "@potluck/core";
import { SOURCES, type Source } from "@potluck/sources";
import { useWs } from "@/lib/store";
import { bridgeAlive, bridgeToken } from "@/lib/bridge";
import { canRun, findInfo, minutesFor } from "@/lib/find-info";
import { FindContacts } from "@/components/FindContacts";
import { CHANNEL_ICON, keyOf } from "@/lib/draft";
import { openReach } from "@/lib/motion-out";
import { LinkedInLink } from "@/components/LinkedInLink";
import { Ways } from "@/components/Ways";
import { buyerOf, emailWay, phoneWay } from "@/lib/reach";
import { Apollo } from "@/components/Apollo";
import { Logo, hasLogo } from "@/components/Logo";
import { Mine } from "@/components/Mine";
import { download, sayDay, today, cn } from "@/lib/utils";
import { SHEET_TYPES, readSheet } from "@/lib/sheet";
import { go } from "@/lib/router";
import { clearOpen, readOpen } from "@/lib/openOn";
import { Card, Chip, Empty, Field, Input, Modal, SectionTitle, Select, Switch, Textarea, HelperCommand } from "@/components/ui";
import { FieldList, Lists, fieldsOf, nameOf } from "@/components/Fields";
import { CompanyTable } from "@/components/CompanyTable";
import { CompanyPanel, H3, type PanelNav } from "@/components/CompanyPanel";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";
import { FluidTabs } from "@/components/watermelon/fluid-tabs";
import { LabeledProgress } from "@/components/watermelon/progress";
import { toast } from "@/components/watermelon/toast";

const PAGE = 100;

function ImportModal({ open, onClose, prospects }: { open: boolean; onClose: () => void; prospects: boolean }) {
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

  // Typing stays quick: a long list is read a moment behind.
  const typed = useDeferredValue(text);
  const preview = useMemo(() => {
    const text = typed;
    if (!text.trim()) return null;
    try { return mode === "csv" ? accountsFromCsv(text, col >= 0 ? { name: col } : undefined).accounts : accountsFromDomains(text); }
    catch (e) { const m = (e as Error).message; return /company name or domain/i.test(m) ? "Need a company or domain column." : m; }
  }, [typed, mode, col]);
  const header = useMemo(() => (mode === "csv" ? (parseCsv(text.slice(0, 20_000))[0] ?? []).map((h) => h.trim()) : []), [text, mode]);
  const nameCol = col >= 0 ? col : guessColumns(header).name;
  // An order export lists one customer many times.
  const same = useMemo(() => Array.isArray(preview) && preview.length > 1 && dedupe([], preview).length === 1, [preview]);
  // How many are actually new after merging duplicates with what's already here.
  const had = useMemo(() => dedupe(ws.accounts).length, [ws.accounts]);
  const fresh = useMemo(() => (Array.isArray(preview) ? Math.max(0, dedupe(ws.accounts, preview).length - had) : 0), [preview, ws.accounts, had]);

  const close = () => { reading.current++; setBusy(false); setBad(""); setText(""); setFile(""); setCol(-1); if (fileRef.current) fileRef.current.value = ""; onClose(); };

  const typedIn = (t: string) => { reading.current++; setBusy(false); setBad(""); setText(t); setFile(""); setCol(-1); };

  const doImport = () => {
    if (typed !== text || !Array.isArray(preview) || !preview.length) return;
    update((w) => ({ ...w, accounts: dedupe(w.accounts, preview.map((a) => ({ ...a, prospect: prospects }))) }));
    note(`Imported ${preview.length} rows, ${fresh} new (${mode === "csv" ? "CSV" : "domain list"})`);
    toast(fresh ? `${fresh} added${preview.length > fresh ? `, ${preview.length - fresh} merged` : ""}` : `${preview.length} merged, none new`);
    close();
  };

  return (
    <Modal open={open} onClose={close} title={prospects ? "Add prospects" : "Add companies"} wide>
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
        <Textarea aria-label={mode === "csv" ? "CSV text" : "Domains"} value={text} onChange={(e) => typedIn(e.target.value)}
          onPaste={(e) => {
            // Browsers take many seconds to insert thousands of lines by hand. Set them at once instead.
            const t = e.clipboardData.getData("text/plain"), el = e.currentTarget;
            if (t.length < 20_000) return;
            e.preventDefault(); typedIn(text.slice(0, el.selectionStart) + t.replace(/\r\n?/g, "\n") + text.slice(el.selectionEnd));
          }} className="min-h-40 font-mono text-xs"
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
            {busy || typed !== text ? "Reading" : bad ? <span className="text-flesh">{bad}</span> : typeof preview === "string" ? <span className="text-flesh">{preview}</span>
              : Array.isArray(preview) ? (preview.length
                ? <><b className="text-zinc-100 tabular-nums">{preview.length}</b> found, <b className="text-zinc-100 tabular-nums">{fresh}</b> new{preview[0] ? <span className="hidden sm:inline">. {same ? "All rows are" : "First:"} {preview[0].name}</span> : null}</>
                : <span className="text-flesh">{mode === "csv" ? "No rows." : "No domains."}</span>)
              : file ? <span className="text-flesh">Empty file</span> : null}
          </p>
          <div className="ml-auto flex gap-2">
            <ShimmerButton variant="ghost" onClick={close}>Cancel</ShimmerButton>
            <ShimmerButton onClick={doImport} disabled={typed !== text || !Array.isArray(preview) || !preview.length}>{!Array.isArray(preview) || !preview.length ? "Add" : fresh > 0 ? `Add ${fresh}` : `Update ${preview.length}`}</ShimmerButton>
          </div>
        </div>
      </div>
    </Modal>
  );
}

/** The places most people want. The rest are one press away. */
const MAIN = new Set(["website", "fdic", "ncua", "jobs", "dns", "wikidata"]);

function EnrichModal({ open, onClose, targets: all }: { open: boolean; onClose: () => void; targets: Account[] }) {
  const { ws, update, note } = useWs();
  const [running, setRunning] = useState(false);
  const [prog, setProg] = useState({ done: 0, total: 0, label: "" });
  const [bridge, setBridge] = useState(false);
  const [more, setMore] = useState(false);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => {
    if (!open) return;
    let live = true;
    bridgeAlive(bridgeToken()).then((b) => { if (live) setBridge(b); }).catch(() => live && setBridge(false));
    return () => { live = false; };
  }, [open]);
  const can = (s: Source) => canRun(s, bridge);
  const runnable = SOURCES.filter((s) => ws.sources.includes(s.id) && can(s));
  const targets = all.filter((a) => a.domain);
  const toggle = (s: Source, on: boolean) => {
    update((w) => ({ ...w, sources: on ? [...new Set([...w.sources, s.id])] : w.sources.filter((x) => x !== s.id) }));
    note(`Data source ${s.label} turned ${on ? "on" : "off"}`, "decision");
  };

  const allOn = SOURCES.every((s) => ws.sources.includes(s.id)), mins = minutesFor(targets.length, runnable);
  const setAll = (on: boolean) => { update((w) => ({ ...w, sources: on ? SOURCES.map((s) => s.id) : [] })); note(`All data sources turned ${on ? "on" : "off"}`, "decision"); setMore(true); };

  const run = async () => {
    const ctl = new AbortController();
    abort.current = ctl;
    setRunning(true);
    setProg({ done: 0, total: targets.length, label: "Starting…" });
    const { accounts, errors, failed } = await findInfo(targets, runnable, ctl.signal, (done, total, label) => setProg({ done, total, label }), (x) => buyerOf(ws, x));
    setRunning(false);
    abort.current = null;
    if (failed) toast(`Stopped: ${failed}`, "info");
    // Keep whatever came back, even after a stop.
    const byId = new Map(accounts.map((a) => [a.id, a]));
    update((w) => ({ ...w, accounts: w.accounts.map((a) => byId.get(a.id) ?? a) }));
    const got = accounts.filter((a, i) => a !== targets[i]).length;
    const missed = runnable.flatMap((s) => { const l = errors.filter((e) => e.source === s.id); return l.length ? [`${s.label}: ${l.length} failed (${l[0]!.error})`] : []; });
    note(`New info for ${got} of ${targets.length} from ${runnable.map((s) => s.label).join(", ")}${missed.length ? `. ${missed.join(". ")}` : ""}${ctl.signal.aborted ? " (stopped)" : ""}`);
    if (failed) return;
    if (ctl.signal.aborted) { toast(`Stopped. New info for ${got}.`, "info"); return; }
    onClose();
    toast([`New info for ${got} of ${targets.length}`, ...missed].join(". "), missed.length ? "info" : "ok");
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
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between"><span className="text-sm text-mute tabular-nums">{SOURCES.filter((s) => ws.sources.includes(s.id)).length} of {SOURCES.length} on</span><ShimmerButton size="sm" variant="ghost" onClick={() => setAll(!allOn)}>{allOn ? "Turn all off" : "Turn all on"}</ShimmerButton></div>
          <ul className="divide-y divide-line rounded-xl border border-line px-3">
            {SOURCES.filter((s) => more || ws.sources.includes(s.id) || MAIN.has(s.id)).map((s) => (
              <li key={s.id} className="flex items-center gap-3 py-2.5" title={s.blurb}>
                <span className="flex min-w-0 flex-1 items-center gap-2 text-sm font-semibold">{hasLogo(s.id) && <Logo id={s.id} size={16} />}{s.label}</span>
                {!can(s) && <Chip className="border-peach/40 text-peach">Needs helper</Chip>}
                <Switch on={ws.sources.includes(s.id)} label={s.label} onChange={(on) => toggle(s, on)} />
              </li>
            ))}
            {!more && <li><button type="button" className="w-full py-2.5 text-left text-sm font-medium text-rind hover:underline" onClick={() => setMore(true)}>More places to look</button></li>}
          </ul>
          {SOURCES.some((s) => ws.sources.includes(s.id) && !can(s)) && <div className="space-y-1.5 text-xs text-mute"><p>Some need the helper. Run this:</p><HelperCommand className="max-w-full overflow-x-auto" /></div>}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-mute tabular-nums">{targets.length ? `${targets.length} ${targets.length === 1 ? "company" : "companies"}${mins ? `, about ${mins} min` : ""}` : "Add a website to a company first."}</p>
            <div className="ml-auto flex gap-2">
              <ShimmerButton variant="ghost" onClick={onClose}>Cancel</ShimmerButton>
              <ShimmerButton variant="rind" onClick={run} disabled={!runnable.length || !targets.length}><Radar size={16} /> Find info</ShimmerButton>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

type SortKey = "group" | "name" | "score";
const TIER_RANK: Record<string, number> = { A: 0, B: 1, C: 2, ENTERPRISE: 3, OFFSHORE: 4, CHECK: 5, CUSTOMER: 6, EXCLUDED: 7 };

function SortBy({ k, label, sort, onSort }: { k: SortKey; label: string; sort: { key: SortKey; dir: 1 | -1 } | null; onSort: (k: SortKey) => void }) {
  const on = sort?.key === k;
  return (
    <button type="button" onClick={() => onSort(k)} aria-label={`Sort by ${label.toLowerCase()}${on ? (sort.dir === 1 ? ", ascending" : ", descending") : ""}`} className={cn("tap inline-flex items-center gap-1 hover:text-zinc-100", on && "text-zinc-100")}>
      {label}{on && (sort.dir === 1 ? <ArrowUp size={12} aria-hidden /> : <ArrowDown size={12} aria-hidden />)}
    </button>
  );
}

function Detail({ s, nav, onClose }: { s: ScoredAccount; nav?: PanelNav; onClose: () => void }) {
  const { ws, update, note } = useWs();
  const a = s.account;
  const fields = fieldsOf(a);
  const excludedBy = ws.excludes.filter((e) => buildMatcher([e])(a.name, a.domain));
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({ name: a.name, domain: a.domain ?? "", fields: fields.map(([k, v]) => [k, String(v)] as [string, string]) });
  const [confirmDel, setConfirmDel] = useState(false);
  useEffect(() => { if (!confirmDel) return; const t = setTimeout(() => setConfirmDel(false), 4000); return () => clearTimeout(t); }, [confirmDel]);
  const badDomain = draft.domain.trim() !== "" && !validDomain(draft.domain);
  // A number stays a number, or the ranking rules can't read it. Empty clears it.
  const badNumber = (k: string, v: string) => typeof a.fields[k] === "number" && v.trim() !== "" && typeof coerce(v) !== "number";
  const badNumbers = draft.fields.some(([k, v]) => badNumber(k, v));
  const saveEdit = () => {
    const name = draft.name.trim();
    if (!name || badDomain || badNumbers) return;
    const domain = validDomain(draft.domain) || undefined;
    update((w) => ({ ...w, accounts: w.accounts.map((x) => x.id !== a.id ? x : {
      ...x, name, domain, updatedAt: new Date().toISOString(),
      // What you typed is yours now: Find info won't write over it.
      fields: { ...x.fields, ...Object.fromEntries(draft.fields.flatMap(([k, v]) => { const n = coerce(v); return n === x.fields[k] ? [] : [[k, n], [`_src_${k}`, ""]]; })) },
    }) }));
    note(`Edited ${name}`);
    setEditing(false);
    toast("Saved");
  };
  const remove = () => {
    if (!confirmDel) { setConfirmDel(true); return; }
    const gone = ws.drafts.filter((d) => d.accountId === a.id);
    update((w) => ({ ...w, accounts: w.accounts.filter((x) => x.id !== a.id), drafts: w.drafts.filter((d) => d.accountId !== a.id) }));
    note(`Deleted ${a.name}`, "decision");
    toast(`${a.name} deleted`, "ok", () => update((w) => ({ ...w, accounts: w.accounts.some((x) => x.id === a.id) ? w.accounts : [...w.accounts, a], drafts: [...gone.filter((d) => !w.drafts.some((x) => keyOf(x) === keyOf(d))), ...w.drafts] })));
    onClose();
  };

  const exclude = () => {
    if (excludedBy.length) return;
    update((w) => ({ ...w, excludes: [...w.excludes, { name: a.name, domain: a.domain }] }));
    note(`Excluded ${a.name}`, "decision");
    toast(`${a.name} excluded`, "ok", () => update((w) => ({ ...w, excludes: w.excludes.filter((e) => !(e.name === a.name && e.domain === a.domain)) })));
    onClose();
  };
  const prospect = isProspect(s), buyer = buyerOf(ws, a);
  // Under "Who to reach" already.
  const shown = [...(a.fields.contact ? ["contact", "contact_title"] : []), ...(phoneWay(a).text.includes(String(a.fields.phone || "?")) ? ["phone"] : []), ...(emailWay(a, buyer).text.includes(String(a.fields.email || "?")) ? ["email"] : [])];
  const [looking, setLooking] = useState("");
  const look = useRef<AbortController | null>(null);
  useEffect(() => () => look.current?.abort(), []);
  const find = async () => {
    const bridge = await bridgeAlive(bridgeToken()).catch(() => false), use = SOURCES.filter((x) => ws.sources.includes(x.id) && canRun(x, bridge));
    if (!use.length) { toast("Pick where to look first: press Find info above the list.", "info"); return; }
    const ctl = look.current = new AbortController();
    setLooking("Looking");
    const { accounts: [got], errors, failed } = await findInfo([a], use, ctl.signal, undefined, (x) => buyerOf(ws, x));
    if (ctl.signal.aborted) return;
    setLooking("");
    if (got && got !== a) update((w) => ({ ...w, accounts: w.accounts.map((x) => (x.id === a.id ? got : x)) }));
    toast(got && got !== a ? "New info added" : failed ?? (errors.length ? `Nothing new. ${errors[0]!.error}.` : "Nothing new"), got && got !== a ? "ok" : "info");
  };
  const won = () => {
    update((w) => ({ ...w, accounts: w.accounts.map((x) => (x.id === a.id ? { ...x, prospect: false } : x)), customers: buildMatcher(w.customers)(a.name, a.domain)?.kind === "exact" ? w.customers : [...w.customers, { name: a.name, domain: a.domain }] }));
    note(`${a.name} is a customer now`, "decision");
    toast(`${a.name} moved to Companies`);
    onClose();
  };
  const lost = () => {
    const was = ws.customers;
    update((w) => ({ ...w, customers: w.customers.filter((c) => !buildMatcher([c])(a.name, a.domain)) }));
    note(`${a.name} is not a customer`, "decision");
    toast(`${a.name} is not a customer`, "ok", () => update((w) => ({ ...w, customers: was })));
  };
  const include = () => {
    const drop = new Set(excludedBy);
    update((w) => ({ ...w, excludes: w.excludes.filter((e) => !drop.has(e)) }));
    note(`Un-excluded ${a.name}`, "decision");
    toast(`${a.name} back in`);
  };

  return (
    <CompanyPanel s={s} icons={!!ws.icons} onClose={onClose} nav={nav} top={<>
        <div className="mb-4"><H3>Who to reach</H3><Ways a={a} /></div>
        <div className="mb-6 grid grid-cols-2 gap-2">
          {CHANNELS.map((c) => { const Icon = CHANNEL_ICON[c.id]; const id = c.id; return id === "linkedin" ? <LinkedInLink key={id} a={a} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line px-4 text-sm font-semibold hover:bg-ink-3"><Icon size={16} className="text-linkedin" /> LinkedIn</LinkedInLink>
            : <ShimmerButton key={id} variant={id === "email" ? "melon" : "ghost"} onClick={() => openReach(a.id, id)}><Icon size={16} /> {id === "email" ? "Email" : "Call"}</ShimmerButton>; })}
          <ShimmerButton variant="ghost" onClick={() => void find()} disabled={!a.domain || !!looking}><Radar size={16} className={cn(looking && "animate-spin")} /> {looking || "Find info"}</ShimmerButton>
        </div>
      </>}>
        {ws.drafts.some((d) => d.accountId === a.id && d.sent) && (
          <div className="mb-5"><H3>So far</H3>
            <ul className="divide-y divide-line border-y border-line text-sm">{ws.drafts.filter((d) => d.accountId === a.id && d.sent).sort((x, y) => x.sent!.localeCompare(y.sent!)).map((d) => (
              d.calls?.length ? d.calls.map((c, i) => <li key={`${keyOf(d)} ${i}`} className="flex justify-between gap-4 py-2"><span>Called {sayDay(c.on)}</span><b className={cn("font-semibold", c.got === "answered" ? "text-rind" : "text-mute")}>{CALL_SAY[c.got]}</b></li>) :
              <li key={keyOf(d)} className="py-2">{channelOf(d) === "call" ? "Called" : channelOf(d) === "email" ? "Emailed" : "LinkedIn message"} {sayDay(d.sent!)}{d.replied ? <b className="text-rind">, replied {sayDay(d.replied)}</b> : <button type="button" className="tap ml-2 font-semibold text-rind hover:underline" onClick={() => { update((w) => ({ ...w, drafts: w.drafts.map((x) => (keyOf(x) === keyOf(d) ? { ...x, replied: today() } : x)) })); toast("Nice. No more follow-ups for them."); }}>They replied</button>}</li>
            ))}</ul>
          </div>
        )}
        {editing ? (
          <form className="mb-5 space-y-3" onSubmit={(e) => { e.preventDefault(); saveEdit(); }}>
            <label className="block text-xs text-mute">Name<Input className="mt-1" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} aria-invalid={!draft.name.trim()} /></label>
            <label className="block text-xs text-mute">Domain<Input className="mt-1" value={draft.domain} onChange={(e) => setDraft({ ...draft, domain: e.target.value })} aria-invalid={badDomain} /></label>
            {badDomain && <p role="alert" className="text-xs text-flesh">Type a web address, like acme.com</p>}
            {draft.fields.map(([k, v], i) => (
              <label key={k} className="block text-xs text-mute">{nameOf(k)}<Input className="mt-1" value={v} aria-invalid={badNumber(k, v)} onChange={(e) => setDraft({ ...draft, fields: draft.fields.map((f, j) => j === i ? [k, e.target.value] : f) })} />{badNumber(k, v) && <span role="alert" className="mt-1 block text-flesh">Type a number, like 1200</span>}</label>
            ))}
            <div className="flex gap-2">
              <ShimmerButton type="submit" size="sm" disabled={!draft.name.trim() || badDomain || badNumbers}>Save</ShimmerButton>
              <ShimmerButton type="button" variant="ghost" size="sm" onClick={() => setEditing(false)}>Cancel</ShimmerButton>
            </div>
          </form>
        ) : fields.length > 0 && <>
          <H3>What we know</H3>
          <FieldList a={a} skip={shown} more={s.lookalikePct !== undefined ? [["Like your customers", `${s.lookalikePct}%`]] : []} />
        </>}
        <Lists a={a} />
        <div className="mt-6 flex flex-wrap gap-2 border-t border-line pt-4">
          {prospect && <ShimmerButton size="sm" onClick={won}><Check size={14} /> Mark as customer</ShimmerButton>}
          {s.tier === "CUSTOMER" && <ShimmerButton variant="ghost" size="sm" onClick={lost}><Undo2 size={14} /> Not a customer</ShimmerButton>}
          {excludedBy.length
            ? <ShimmerButton variant="ghost" size="sm" onClick={include}><Undo2 size={14} /> Include</ShimmerButton>
            : <ShimmerButton variant="danger" size="sm" onClick={exclude}><Ban size={14} /> Exclude</ShimmerButton>}
          {!editing && <ShimmerButton variant="ghost" size="sm" onClick={() => setEditing(true)}><Pencil size={14} /> Edit</ShimmerButton>}
          <ShimmerButton variant="danger" size="sm" className="ml-auto" onClick={remove} onBlur={() => setConfirmDel(false)}><Trash2 size={14} /> {confirmDel ? "Delete? Click again" : "Delete"}</ShimmerButton>
        </div>
    </CompanyPanel>
  );
}

/** Companies (yours) and Prospects (to win) are the same screen over two halves of one list. */
export function Accounts({ prospects = false }: { prospects?: boolean }) {
  const { ws, scored: everyone, update, note } = useWs();
  const scored = useMemo(() => everyone.filter((s) => isProspect(s) === prospects), [everyone, prospects]);
  const mine = useMemo(() => scored.map((s) => s.account), [scored]);
  const [initial] = useState(readOpen);
  useEffect(() => { try { clearOpen(); } catch { /* storage off */ } }, []);
  const [tab, setTab] = useState(initial.tab ?? "all");
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("");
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

  const touched = useMemo(() => touches(ws.drafts), [ws.drafts]), reached = mine.some((a) => touched.has(a.id));
  const [stage, setStage] = useState(initial.stage ?? ""), at = reached ? stage : "";
  // Reset paging when the filter changes.
  useEffect(() => { setLimit(PAGE); }, [tab, q, kind, stage]);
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
    && (!kind || typeOf(s.account) === kind)
    && (!at || (at === "new" ? !touched.has(s.account.id) : at === "replied" ? !!touched.get(s.account.id)?.replied : touched.has(s.account.id) && !touched.get(s.account.id)!.replied))
    && (!needle || `${s.account.name} ${s.account.domain ?? ""} ${s.account.fields.contact ?? ""} ${s.account.fields.city ?? ""}`.toLowerCase().includes(needle))), [scored, tab, needle, kind, at, touched]);
  const kinds = useMemo(() => { const m = new Map<string, number>(); for (const s of scored) { const t = typeOf(s.account); if (t) m.set(t, (m.get(t) ?? 0) + 1); } return [...m].sort((a, b) => b[1] - a[1]).slice(0, 40); }, [scored]);
  const sorted = useMemo(() => {
    if (!sort) return rows;
    const cmp: Record<SortKey, (x: ScoredAccount, y: ScoredAccount) => number> = {
      group: (x, y) => (TIER_RANK[groupOf(x)] ?? 9) - (TIER_RANK[groupOf(y)] ?? 9),
      name: (x, y) => x.account.name.localeCompare(y.account.name),
      score: (x, y) => x.fit - y.fit,
    };
    return [...rows].sort((x, y) => sort.dir * cmp[sort.key](x, y) || x.account.name.localeCompare(y.account.name));
  }, [rows, sort]);
  const selected = sel ? scored.find((s) => s.account.id === sel) : undefined;
  const has = mine.length > 0;

  const filtered = sorted.length !== scored.length;
  const exportCsv = () => {
    // Same shape the importer reads: fields as columns, lists joined with "; ", computed columns prefixed so import skips them.
    const keys = [...new Set(mine.flatMap((a) => Object.keys(a.fields)).filter((k) => !k.startsWith("_src_") && !["name", "domain"].includes(k.toLowerCase())))].sort();
    const listKeys = [...new Set(mine.flatMap((a) => Object.keys(a.lists ?? {})))].filter((k) => !keys.includes(k)).sort();
    const computed = ["tier", "score", "points", "blend", "why", "contacted", "replied"].map((k) => COMPUTED_PREFIX + k);
    // Export what's on screen: the open tab, search and sort.
    const out = [["name", "domain", ...keys, ...listKeys, ...computed], ...sorted.map((s) => [s.account.name, s.account.domain ?? "", ...keys.map((k) => s.account.fields[k] ?? ""), ...listKeys.map((k) => (s.account.lists?.[k] ?? []).join("; ")), s.tier, s.fit, s.score, s.blend ?? "", s.why.join("; "), touched.get(s.account.id)?.last ?? "", touched.get(s.account.id)?.replied ?? ""])];
    download(`potluck-${prospects ? "prospects" : "companies"}-${today()}.csv`, toCsv(out), "text/csv");
    toast(`Exported ${sorted.length}`);
  };

  const clearAll = () => {
    if (!mine.length) return;
    if (!confirmClear) { setConfirmClear(true); return; }
    const total = mine.length, gone = new Set(mine.map((a) => a.id));
    update((w) => ({ ...w, accounts: w.accounts.filter((a) => !gone.has(a.id)), drafts: w.drafts.filter((d) => !gone.has(d.accountId)) }));
    note(`Removed all ${total} ${prospects ? "prospects" : "accounts"}`, "decision");
    toast(`Removed ${total}`);
    setConfirmClear(false);
    setSel(null);
  };

  const open = (id: string) => { setMoved(false); setSel(id); };
  // The panel walks the list behind it, in the order you see.
  const [moved, setMoved] = useState(false), spot = sorted.findIndex((s) => s.account.id === sel);
  const nav: PanelNav | undefined = spot < 0 ? undefined : { at: spot + 1, of: sorted.length, moved, go: (d) => { const to = sorted[spot + d]; if (to) { setMoved(true); setSel(to.account.id); } } };

  return (
    <div>
      <SectionTitle title={prospects ? "Prospects" : "Companies"} doc={prospects ? "prospects" : "companies"} sub={has ? `${mine.length.toLocaleString()} total${n("A") ? `, ${n("A")} high potential target${n("A") === 1 ? "" : "s"}` : n("B") ? `, ${n("B")} to contact next` : ""}` : undefined}
        right={has && <div className="flex flex-wrap gap-2">
          <ShimmerButton variant="ghost" onClick={() => setImp(true)}><Upload size={16} /> Add</ShimmerButton>
          <ShimmerButton variant="ghost" onClick={exportCsv} disabled={!sorted.length} aria-label={filtered ? `Export ${sorted.length} shown as CSV` : "Export CSV"} title={filtered ? `Export the ${sorted.length} shown` : "Export CSV"}><Download size={16} /><span className="hidden sm:inline">{filtered ? `Export ${sorted.length}` : "Export"}</span></ShimmerButton>
          {CAN_APOLLO && !ws.icons && mine.some((a) => a.domain) && <ShimmerButton variant="ghost" onClick={() => { update((w) => ({ ...w, icons: true })); note("Company icons turned on", "decision"); }}><ImageIcon size={16} /><span className="max-sm:sr-only">Icons</span></ShimmerButton>}
          {CAN_APOLLO && <Apollo todo={toLookUp(mine)} merge={(got) => { const by = new Map(got.map((a) => [a.id, a])); update((w) => ({ ...w, accounts: w.accounts.map((a) => by.get(a.id) ?? a) })); }} />}
          <ShimmerButton variant="rind" onClick={() => setEnr(true)}><Radar size={16} /> Find info</ShimmerButton>
        </div>} />
      {prospects && has && <Mine counts={{ A: n("A"), B: n("B"), C: n("C"), other: scored.length - n("A") - n("B") - n("C") }} tab={tab} onTab={setTab} />}
      {!has ? (
        prospects ? (
          <Empty title="No prospects yet">
            <div className="flex flex-wrap justify-center gap-2">
              <ShimmerButton onClick={() => go("find")}><MapPin size={16} /> Find</ShimmerButton>
              <ShimmerButton variant="ghost" onClick={() => setImp(true)}><Upload size={16} /> Add prospects</ShimmerButton>
            </div>
          </Empty>
        ) :
        <Empty title="No companies yet">
          <p className="mb-4">Drop a CSV or paste domains.</p>
          <ShimmerButton onClick={() => setImp(true)}><Upload size={16} /> Add companies</ShimmerButton>
        </Empty>
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="flex flex-wrap items-center gap-3 border-b border-line p-3 sm:flex-nowrap sm:p-4">
            <div className={cn("min-w-0 max-sm:basis-full", prospects && "sm:flex-1")}>
              {prospects ? <p className="px-1 text-sm font-semibold">{tab === "all" && !filtered ? `All ${scored.length}` : <>{tab === "all" ? "" : tab === "other" ? "Unsorted, " : `Group ${tab}, `}{sorted.length} of {scored.length} <button className="ml-2 font-medium text-rind hover:underline" onClick={() => { setQ(""); setTab("all"); setKind(""); setStage(""); }}>Show all</button></>}</p> : <FluidTabs active={tab} onChange={setTab} tabs={[
                { id: "all", label: `All ${scored.length}` }, { id: "A", label: `A ${n("A")}` }, { id: "B", label: `B ${n("B")}` }, { id: "C", label: `C ${n("C")}` },
                { id: "other", label: `Other ${scored.length - n("A") - n("B") - n("C")}` },
              ]} />}
            </div>
            {reached && <Select aria-label="Contacted" className={cn("min-w-32 flex-1 sm:w-40 sm:flex-none", !prospects && "sm:ml-auto")} value={at} onChange={(e) => setStage(e.target.value)}><option value="">Everyone</option><option value="new">Not contacted</option><option value="waiting">No reply yet</option><option value="replied">Replied</option></Select>}
            {kinds.length > 1 && <Select aria-label="Type" className={cn("min-w-32 flex-1 sm:w-44 sm:flex-none", !reached && "sm:ml-auto")} value={kind} onChange={(e) => setKind(e.target.value)}><option value="">All types</option>{kinds.map(([t, c]) => <option key={t} value={t}>{t} ({c})</option>)}</Select>}
            <div className={cn("relative min-w-32 flex-1 sm:w-full sm:max-w-56 sm:flex-auto", kinds.length < 2 && !reached && "sm:ml-auto")}>
              <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-mute" aria-hidden />
              <Input type="search" aria-label={prospects ? "Search prospects" : "Search companies"} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setQ("")} placeholder="Search" className={cn("py-2 pl-9", q ? "pr-9" : "pr-2")} />
              {q && <button onClick={() => setQ("")} aria-label="Clear search" className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1 text-mute hover:text-zinc-100"><X size={14} /></button>}
            </div>
          </div>
          <FindContacts />
          <div className="overflow-x-auto">
            <CompanyTable rows={sorted.slice(0, limit)} reach icons={!!ws.icons} open={sel} onOpen={open} touched={touched}
              head={{ sorted: sort, group: <SortBy k="group" label="Group" sort={sort} onSort={toggleSort} />, name: <SortBy k="name" label="Company" sort={sort} onSort={toggleSort} />, score: <SortBy k="score" label="Score" sort={sort} onSort={toggleSort} /> }} />
            {rows.length === 0 && (
              <div className="px-4 py-10 text-center text-sm text-mute">
                No matches. {(q || kind || at || tab !== "all") && <button className="text-rind underline" onClick={() => { setQ(""); setTab("all"); setKind(""); setStage(""); }}>Clear filters</button>}
              </div>
            )}
            {rows.length > limit && <div className="p-4 text-center"><ShimmerButton variant="ghost" size="sm" onClick={() => setLimit((l) => l + 200)}>Show more ({(rows.length - limit).toLocaleString()})</ShimmerButton></div>}
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 text-xs text-mute">
            <span className="tabular-nums">{Math.min(limit, rows.length).toLocaleString()} of {rows.length.toLocaleString()}</span>
            <button onClick={clearAll} onBlur={() => setConfirmClear(false)}
              className={cn("flex items-center gap-1.5 rounded-md px-2 py-1 transition-colors", confirmClear ? "bg-flesh/15 font-semibold text-flesh" : "hover:text-flesh")}>
              <Trash2 size={13} aria-hidden /> {confirmClear ? `Remove all ${mine.length}? Click again` : "Remove all"}
            </button>
          </div>
        </Card>
      )}
      <ImportModal prospects={prospects} open={imp} onClose={() => setImp(false)} />
      <EnrichModal open={enr} onClose={() => setEnr(false)} targets={mine} />
      <AnimatePresence custom={moved && !!selected}>{selected && <Detail key={selected.account.id} s={selected} nav={nav} onClose={() => setSel(null)} />}</AnimatePresence>
    </div>
  );
}

