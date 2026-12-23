import { motion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Bot, Database, ShieldCheck, HardDrive, Trash2, Download, Upload, RefreshCw, ExternalLink, CheckCircle2, XCircle,
  Moon, Sun, UserRound, Palette, AlertTriangle, Activity, Wand2,
} from "lucide-react";
import { applyTheme, isDark } from "@/lib/theme";
import { exportVault, importVault, passwordOk, type SenderProfile, type Vault } from "@potluck/core";
import { createProvider, PRESETS, presetFor, ProviderError } from "@potluck/ai";
import { DISCOVERERS, SOURCES } from "@potluck/sources";
import { useWs, allowedHosts } from "@/lib/store";
import { onEgress, clearEgress, withFeature, type EgressEvent } from "@/lib/egress";
import { bridgeAlive, bridgeToken } from "@/lib/bridge";
import * as vault from "@/lib/vault";
import { clearReset, resetHint, setReset } from "@/lib/vault";
import type { Workspace } from "@/lib/workspace";
import { parseBackup } from "@/lib/backup";
import { download, today, cn } from "@/lib/utils";
import { go } from "@/lib/router";
import { Chip, HelperCommand, InfoLink, Input, KeyInput, Modal, SectionTitle, Select, Switch, onRadioKeys, radioTabIndex } from "@/components/ui";
import { CAN_APOLLO, CAN_RESET, type DocId } from "@/lib/meta";
import { keyOk } from "@/lib/marketAi";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";
import { toast } from "@/components/watermelon/toast";
import { hintsFor } from "@/lib/hints";

/** Other screens can open a section: sessionStorage.setItem(SETTINGS_SECTION, "profile") then go("settings"). */
export const SETTINGS_SECTION = "potluck-settings-section";


/** Pick a sensible model from what the key can use: the preset default, else a fast/cheap one, else the first. */
function pickModel(list: string[], preferred?: string, current?: string) {
  if (current && list.includes(current)) return current;
  if (preferred && list.includes(preferred)) return preferred;
  // Some lists mix in models that can't chat.
  const chat = list.filter((x) => !/embed|rerank|image|imagine|video|whisper|tts|audio|speech|transcri|moderation|guard|aya-vision|flux/i.test(x));
  for (const k of ["flash-lite", "flash", "fast", "-mini", "haiku", "small", "8b"]) { const m = chat.find((x) => x.includes(k)); if (m) return m; }
  return chat[0] ?? list[0];
}

/* ---------- local layout kit ---------- */

function Panel({ title, icon, right, children, tone, doc }: { title: string; icon: ReactNode; right?: ReactNode; children: ReactNode; tone?: "danger"; doc?: DocId }) {
  return (
    <section className="min-w-0">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className={cn("flex items-center gap-2 font-display text-lg font-bold", tone === "danger" && "text-flesh")}>{icon}{title}{doc && <InfoLink doc={doc} label={title} />}</h2>
        {right}
      </div>
      <div className={cn("panel min-w-0 rounded-2xl px-5 py-1", tone === "danger" && "border-flesh/30")}>{children}</div>
    </section>
  );
}

/** One setting: name (+ one short hint) on the left, control on the right. Wraps on narrow screens. */
function Row({ title, hint, children, stack }: { title: ReactNode; hint?: ReactNode; children?: ReactNode; stack?: boolean }) {
  return (
    <div className={cn("flex gap-x-6 gap-y-2.5 border-b border-line py-4 last:border-b-0", stack ? "flex-col" : "flex-wrap items-center justify-between")}>
      <div className="min-w-0">
        <div className="text-sm font-semibold text-zinc-100">{title}</div>
        {hint && <div className="mt-0.5 text-xs text-mute">{hint}</div>}
      </div>
      {children}
    </div>
  );
}

/** Two-step button for destructive actions: first press arms it, second press runs it. */
function ConfirmButton({ onConfirm, children, armed = "Sure?", disabled }: { onConfirm: () => void; children: ReactNode; armed?: string; disabled?: boolean }) {
  const [on, setOn] = useState(false);
  useEffect(() => { if (!on) return; const t = setTimeout(() => setOn(false), 3000); return () => clearTimeout(t); }, [on]);
  return (
    <ShimmerButton size="sm" variant={on ? "danger" : "ghost"} disabled={disabled}
      onClick={() => { if (on) { setOn(false); onConfirm(); } else setOn(true); }}>
      {on ? armed : children}
    </ShimmerButton>
  );
}

/* ---------- sections ---------- */

function ProfileSection() {
  const { ws, update } = useWs();
  const set = <K extends keyof SenderProfile>(k: K, v: SenderProfile[K]) => update((w) => ({ ...w, profile: { ...w.profile, [k]: v } }));
  const h = hintsFor(ws.packId);
  const field = (k: "company" | "product" | "senderName" | "postalAddress" | "valueProp" | "optOutLine", label: string, placeholder: string, wide?: boolean, req?: boolean) => (
    <div className={cn("relative min-w-0", wide && "sm:col-span-2")}>
      <label className="block">
        <span className="mb-1.5 block text-sm font-semibold text-zinc-200">{label}</span>
        <Input value={ws.profile[k]} onChange={(e) => set(k, e.target.value)} placeholder={placeholder} aria-required={req || undefined} />
      </label>
      {req && !ws.profile[k] && <span aria-hidden className="absolute top-0.5 right-0 text-xs font-medium text-peach">Needed</span>}
    </div>
  );
  return (
    <Panel title="Profile" doc="settings" icon={<UserRound size={18} className="text-rind" />}
      right={<button onClick={() => go("onboarding")} className="inline-flex items-center gap-1.5 text-xs font-semibold text-mute hover:text-rind"><Wand2 size={13} /> Re-run setup</button>}>
      <div className="grid gap-4 py-4 sm:grid-cols-2">
        {field("company", "Company", h.company)}
        {field("product", "Product", h.product, false, true)}
        {field("valueProp", "What it does", h.valueProp, true)}
        {field("senderName", "Your name", "Sam Rivera")}
        {field("postalAddress", "Postal address", "123 Main St, Austin, TX 78701", false, true)}
        {field("optOutLine", "Opt-out line", "Not relevant? Reply 'no' and I won't follow up.", true)}
      </div>
      <Row title="I email the EU or UK">
        <Switch on={ws.profile.euWarning} onChange={(v) => set("euWarning", v)} label="I email the EU or UK" />
      </Row>
    </Panel>
  );
}

function AiSection() {
  const { ws, update, note } = useWs();
  const p = presetFor(ws.ai.kind);
  const [models, setModels] = useState<string[]>([]);
  const [state, setState] = useState<"idle" | "testing" | "ok" | "err">(ws.ai.verified ? "ok" : "idle");
  const [err, setErr] = useState("");
  const set = (patch: Partial<Workspace["ai"]>) => update((w) => ({ ...w, ai: { ...w.ai, ...patch } }));
  const needsSetup = !["none", "copy"].includes(ws.ai.kind);
  const ready = keyOk(ws.ai);

  const test = async () => {
    const prov = createProvider(ws.ai);
    if (!prov) return;
    setState("testing"); setErr("");
    try {
      const list = await withFeature(`ai:${ws.ai.kind}`, () => prov.models());
      setModels(list);
      set({ model: pickModel(list, p.defaultModel, ws.ai.model), verified: today() });
      setState("ok");
      toast("Saved");
    } catch (e) { setErr(e instanceof ProviderError ? e.message : "Couldn't connect"); setState("err"); set({ verified: undefined }); }
  };

  // Test as soon as a key is pasted.
  const keyRef = useRef(ws.ai.apiKey);
  useEffect(() => {
    if (keyRef.current === ws.ai.apiKey) return;
    keyRef.current = ws.ai.apiKey;
    setState("idle");
    if (!ready) {
      if (p.keyStart && ws.ai.apiKey) { setErr(`Starts with ${p.keyStart}`); setState("err"); }
      return;
    }
    const t = setTimeout(test, 700);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ws.ai.apiKey]);

  const pick = (kind: Workspace["ai"]["kind"], label: string, model?: string) => {
    if (kind === ws.ai.kind) return;
    set({ kind, model, baseUrl: undefined, apiKey: undefined, verified: undefined });
    keyRef.current = undefined;
    setModels([]); setState("idle"); setErr("");
    note(`AI provider set to ${label}`, "decision");
  };

  const status = !needsSetup ? null
    : state === "ok" ? <Chip className="border-rind/40 text-rind"><CheckCircle2 size={12} /> Connected</Chip>
    : state === "testing" ? <Chip><RefreshCw size={12} className="animate-spin" /> Testing</Chip>
    : state === "err" ? <Chip className="border-flesh/40 text-flesh"><XCircle size={12} /> Not connected</Chip>
    : <Chip>Not tested</Chip>;

  return (
    <Panel title="AI" doc="ai" icon={<Bot size={18} className="text-rind" />} right={status}>
      <div className="py-4">
        <div role="radiogroup" aria-label="AI provider" onKeyDown={onRadioKeys} className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {PRESETS.map((x, i) => {
            const on = ws.ai.kind === x.kind;
            return (
              <button key={x.kind} role="radio" aria-checked={on} tabIndex={radioTabIndex(on, i, PRESETS.some((y) => y.kind === ws.ai.kind))} onClick={() => pick(x.kind, x.label, x.defaultModel)}
                className={cn("flex min-w-0 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-sm font-semibold transition",
                  on ? "border-rind bg-rind/10 text-zinc-100 ring-1 ring-rind" : "border-line text-zinc-300 hover:border-zinc-500")}>
                <span className="min-w-0 break-words">{x.label}</span>{x.local && <span className="shrink-0 text-[11px] text-rind">Local</span>}{x.free && <span aria-hidden className="shrink-0 text-[11px] text-rind">Free</span>}
              </button>
            );
          })}
        </div>
      </div>
      {needsSetup && (
        <>
          {(p.needsKey || ws.ai.kind === "custom") && (
            <Row stack title="API key" hint={p.keyUrl ? <a href={p.keyUrl} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-rind hover:underline">{p.free ? "Get a free key" : "Get a key"} <ExternalLink size={11} /></a> : undefined}>
              <KeyInput aria-label="API key" value={ws.ai.apiKey ?? ""} onChange={(e) => set({ apiKey: e.target.value.trim(), verified: undefined })} />
            </Row>
          )}
          {(ws.ai.kind === "custom" || p.local) && (
            <Row stack title="Base URL">
              <Input aria-label="Base URL" value={ws.ai.baseUrl ?? p.baseUrl ?? ""} onChange={(e) => { set({ baseUrl: e.target.value, verified: undefined }); setState("idle"); }} />
            </Row>
          )}
          <Row stack title="Model">
            {models.length ? (
              <Select aria-label="Model" value={ws.ai.model ?? ""} onChange={(e) => set({ model: e.target.value })}>{models.map((m) => <option key={m}>{m}</option>)}</Select>
            ) : <Input aria-label="Model" value={ws.ai.model ?? ""} onChange={(e) => set({ model: e.target.value })} placeholder={p.defaultModel ?? "model id"} />}
          </Row>
          <div className="flex flex-wrap items-center gap-3 py-4">
            <ShimmerButton onClick={test} disabled={state === "testing" || !ready}><RefreshCw size={15} className={cn(state === "testing" && "animate-spin")} /> Test & save</ShimmerButton>
            {state === "err" && <span role="alert" className="min-w-0 text-sm break-words text-flesh">{err || "Couldn't connect"}</span>}
          </div>
        </>
      )}
      {!needsSetup && (
        <Row title={ws.ai.kind === "copy" ? "Copy-paste mode" : "AI off"} />
      )}
    </Panel>
  );
}

function SourcesSection() {
  const { ws, update, note } = useWs();
  const [bridge, setBridge] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    bridgeAlive(bridgeToken()).then((v) => { if (live) setBridge(v); });
    return () => { live = false; };
  }, []);
  const toggle = (id: string, on: boolean) => {
    update((w) => ({ ...w, sources: on ? [...new Set([...w.sources, id])] : w.sources.filter((s) => s !== id) }));
    note(`Data source ${SOURCES.find((s) => s.id === id)?.label} turned ${on ? "on" : "off"}`, "decision");
  };
  return (
    <Panel title="Data sources" doc="sources" icon={<Database size={18} className="text-rind" />}
      right={<span className="text-xs text-mute">{ws.sources.length + ws.finders.length} on</span>}>
      <Row title={<span className="flex items-center gap-2"><span className={cn("h-2 w-2 rounded-full", bridge ? "bg-rind" : bridge === null ? "bg-zinc-500 animate-pulse" : "bg-zinc-500")} />Helper app</span>}
        hint={bridge ? "Connected" : bridge === null ? "Checking" : "Not running"}>
        {bridge === false && <HelperCommand className="max-w-full overflow-x-auto" />}
      </Row>
      {SOURCES.map((s) => {
        const on = ws.sources.includes(s.id);
        return (
          <div key={s.id} className="flex items-start gap-3 border-b border-line py-3.5 last:border-b-0">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">{s.label}
                {s.browser || (s.id === "website" && CAN_APOLLO) ? <Chip className="border-rind/30 text-rind">Browser</Chip> : <Chip className="border-peach/30 text-peach">Helper</Chip>}
              </div>
            </div>
            <Switch on={on} onChange={(v) => toggle(s.id, v)} label={s.label} />
          </div>
        );
      })}
      {CAN_APOLLO && <div className="flex items-center gap-3 border-b border-line py-3.5">
        <span className="flex-1 text-sm font-semibold">Company icons</span>
        <Switch on={!!ws.icons} label="Company icons" onChange={(on) => { update((w) => ({ ...w, icons: on })); note(`Company icons turned ${on ? "on" : "off"}`, "decision"); }} />
      </div>}
      <h3 className="pt-5 pb-1 font-display text-sm font-bold">Find and Market</h3>
      {[{ id: "networks", label: "US networks", browser: true }, { id: "sellers", label: "School purchases", browser: true }, { id: "news", label: "News", browser: true }, ...DISCOVERERS, { id: "market", label: "Market size", browser: true }].map((d) => (
        <div key={d.id} className="flex items-center gap-3 border-b border-line py-3 last:border-b-0">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-sm font-semibold">{d.label}
            {d.browser ? <Chip className="border-rind/30 text-rind">Browser</Chip> : <Chip className="border-peach/30 text-peach">Helper</Chip>}
          </div>
          <Switch on={ws.finders.includes(d.id)} label={d.label} onChange={(on) => {
            update((w) => ({ ...w, finders: on ? [...new Set([...w.finders, d.id])] : w.finders.filter((x) => x !== d.id) }));
            note(`${d.label} turned ${on ? "on" : "off"}`, "decision");
          }} />
        </div>
      ))}
    </Panel>
  );
}

/** Where password reset codes go. */
function ResetRow() {
  const [hint, setHint] = useState<string | null | undefined>(undefined);
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { void resetHint().then(setHint, () => setHint(null)); }, []);
  if (hint === undefined) return null;
  if (hint) return <Row title="Password reset" hint={hint}><ConfirmButton onConfirm={() => void clearReset().then(() => { setHint(null); toast("Reset emails off", "info"); })}>Turn off</ConfirmButton></Row>;
  const save = async () => {
    setBusy(true);
    try {
      if (!(await setReset(pass, email))) { toast("Wrong password", "err"); return; }
      setHint(await resetHint()); setEmail(""); setPass(""); toast("Saved");
    } catch (e) { toast((e as Error).message, "err"); }
    finally { setBusy(false); }
  };
  return (
    <Row stack title="Password reset" hint="Off">
      <form className="flex flex-col gap-2 sm:flex-row" noValidate onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <Input type="email" autoComplete="email" aria-label="Reset email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <Input type="password" autoComplete="current-password" aria-label="Current password" placeholder="Current password" value={pass} onChange={(e) => setPass(e.target.value)} />
        <ShimmerButton type="submit" size="sm" disabled={busy || !email.trim() || !pass}>Turn on</ShimmerButton>
      </form>
    </Row>
  );
}

function PrivacySection() {
  const { ws, update } = useWs();
  const [ev, setEv] = useState<EgressEvent[]>([]);
  useEffect(() => onEgress(setEv), []);
  const hosts = allowedHosts(ws);
  return (
    <div className="space-y-8">
      <Panel title="Privacy" doc="settings" icon={<ShieldCheck size={18} className="text-rind" />}>
        <Row title="Privacy shield">
          <Switch on={ws.piiShield} onChange={(v) => update((w) => ({ ...w, piiShield: v }))} label="Privacy shield" />
        </Row>
        <Row stack title="Auto-lock" hint={ws.autoLockMin ? `After ${ws.autoLockMin} min idle` : "Never"}>
          <input type="range" min={0} max={120} step={5} value={ws.autoLockMin} onChange={(e) => update((w) => ({ ...w, autoLockMin: Number(e.target.value) }))}
            className="w-full accent-rind" aria-label="Auto-lock minutes" />
        </Row>
        {CAN_RESET && <ResetRow />}
        <Row stack title="Allowed to reach" hint={hosts.length ? `${hosts.length} host${hosts.length === 1 ? "" : "s"}` : "Nothing"}>
          {hosts.length > 0 && <div className="flex flex-wrap gap-1.5">{hosts.map((h) => <Chip key={h} className="max-w-full border-rind/30 break-all">{h}</Chip>)}</div>}
        </Row>
      </Panel>
      <Panel title="Activity log" icon={<Activity size={18} className="text-peach" />}
        right={<button className="text-xs font-semibold text-mute hover:text-zinc-100 disabled:opacity-40" disabled={!ev.length} onClick={clearEgress}>Clear</button>}>
        {ev.length ? (
          <ul className="max-h-[420px] overflow-y-auto py-2" aria-label="Network requests">
            {ev.map((e) => (
              <motion.li key={e.id} initial={{ backgroundColor: "rgba(246,196,67,0.25)" }} animate={{ backgroundColor: "rgba(0,0,0,0)" }} transition={{ duration: 1.2 }}
                className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-baseline gap-x-3 rounded-lg px-1 py-1.5 text-xs">
                <span className="font-mono text-mute tabular-nums">{new Date(e.at).toLocaleTimeString()}</span>
                <span className="min-w-0"><span className="font-mono break-all text-zinc-200">{e.method} {e.host}</span> <span className="text-mute">{e.feature}</span></span>
                {e.status === "blocked" ? <span className="inline-flex items-center gap-1 font-semibold text-flesh"><XCircle size={12} /> Blocked</span>
                  : e.status === "open" ? <span className="text-mute">Waiting</span>
                  : e.status === "error" ? <span className="font-semibold text-peach">Error</span>
                  : <span className="inline-flex items-center gap-1 text-rind"><CheckCircle2 size={12} /> {e.status}</span>}
              </motion.li>
            ))}
          </ul>
        ) : <p className="py-8 text-center text-sm text-mute">Nothing sent yet</p>}
      </Panel>
    </div>
  );
}

function AppearanceSection() {
  const [dark, setDark] = useState(isDark);
  const opt = (v: boolean, label: string, icon: ReactNode, swatch: string) => (
    <button role="radio" aria-checked={dark === v} onClick={() => { applyTheme(v); setDark(v); }}
      className={cn("flex min-w-0 flex-1 items-center gap-3 rounded-xl border p-3 text-left text-sm font-semibold transition",
        dark === v ? "border-rind bg-rind/10 ring-1 ring-rind" : "border-line hover:border-zinc-500")}>
      <span className={cn("grid h-10 w-14 shrink-0 place-items-end rounded-lg border border-line p-1.5", swatch)}>
        <span className="h-1.5 w-6 rounded-full bg-[#0b7d47]" /><span className="sr-only">preview</span>
      </span>
      <span className="flex items-center gap-1.5">{icon}{label}</span>
    </button>
  );
  return (
    <Panel title="Appearance" icon={<Palette size={18} className="text-rind" />}>
      <div role="radiogroup" aria-label="Theme" className="flex flex-wrap gap-3 py-4">
        {opt(false, "Light", <Sun size={15} />, "bg-[#f1f7ef]")}
        {opt(true, "Dark", <Moon size={15} />, "bg-[#0c1611]")}
      </div>
    </Panel>
  );
}

function DataSection() {
  const { ws, update, note } = useWs();
  const [pass, setPass] = useState("");
  const [busy, setBusy] = useState<"" | "export" | "restore">("");
  const [restoreArmed, setRestoreArmed] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => { if (!restoreArmed) return; const t = setTimeout(() => setRestoreArmed(false), 3000); return () => clearTimeout(t); }, [restoreArmed]);
  const short = !passwordOk(pass);

  const exportNow = async () => {
    setBusy("export");
    try { const v = await exportVault(pass, ws); download(`potluck-backup-${today()}.potluck.json`, JSON.stringify(v), "application/json"); toast("Backup downloaded"); }
    catch (e) { toast((e as Error).message || "Export failed", "err"); }
    finally { setBusy(""); }
  };

  return (
    <div className="space-y-8">
      <Panel title="Backup" doc="settings" icon={<HardDrive size={18} className="text-rind" />}>
        <Row stack title="Backup password">
          <Input type="password" autoComplete="new-password" aria-label="Backup password" value={pass} onChange={(e) => setPass(e.target.value)} />
        </Row>
        <div className="flex flex-wrap gap-2 py-4">
          <ShimmerButton disabled={short || !!busy} aria-busy={busy === "export"} onClick={exportNow}>
            {busy === "export" ? <RefreshCw size={15} className="animate-spin" /> : <Download size={15} />} {busy === "export" ? "Exporting" : "Export"}
          </ShimmerButton>
          <ShimmerButton variant={restoreArmed ? "danger" : "ghost"} disabled={short || !!busy} aria-busy={busy === "restore"}
            onClick={() => { if (restoreArmed) { setRestoreArmed(false); file.current?.click(); } else setRestoreArmed(true); }}>
            {busy === "restore" ? <RefreshCw size={15} className="animate-spin" /> : <Upload size={15} />} {busy === "restore" ? "Restoring" : restoreArmed ? "Replace all data" : "Restore"}
          </ShimmerButton>
          <input ref={file} type="file" accept=".json,application/json" hidden aria-label="Backup file" onChange={async (e) => {
            const f = e.target.files?.[0]; if (!f) return;
            setBusy("restore");
            try {
              const ws = parseBackup(await importVault<unknown>(pass, JSON.parse(await f.text()) as Vault));
              if (!ws) throw new Error("bad shape");
              update(() => ws); note(`Restored backup ${f.name}`, "decision"); toast("Backup restored");
            }
            catch { toast("Wrong password or not a Potluck backup", "err"); }
            finally { setBusy(""); e.target.value = ""; }
          }} />
        </div>
      </Panel>
      <Panel title="Workspace" icon={<Database size={18} className="text-rind" />}>
        <Row stack title="Emails per batch" hint={`${ws.batchCap} companies`}>
          <input type="range" min={5} max={200} step={5} value={ws.batchCap} onChange={(e) => update((w) => ({ ...w, batchCap: Number(e.target.value) }))} className="w-full accent-rind" aria-label="Emails per batch" />
        </Row>
        <Row title="Saved lookups">
          <ShimmerButton size="sm" variant="ghost" onClick={async () => { await vault.sourceCache.clear(); toast("Lookups cleared"); }}>Clear</ShimmerButton>
        </Row>
        <Row title="Drafts" hint={`${ws.drafts.length}`}>
          <ConfirmButton disabled={!ws.drafts.length} onConfirm={() => { update((w) => ({ ...w, drafts: [] })); toast("Drafts cleared"); }}>Clear</ConfirmButton>
        </Row>
        <Row title="Customers and excludes" hint={`${ws.customers.length} customers, ${ws.excludes.length} excludes`}>
          <ConfirmButton disabled={!ws.customers.length && !ws.excludes.length} onConfirm={() => { update((w) => ({ ...w, customers: [], excludes: [] })); toast("Lists cleared"); }}>Clear</ConfirmButton>
        </Row>
      </Panel>
    </div>
  );
}

function DangerSection() {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const close = () => { setOpen(false); setTyped(""); };
  const ok = typed.trim().toLowerCase() === "delete";
  const run = async () => { if (!ok) return; await vault.nuke(); location.hash = ""; location.reload(); };
  return (
    <Panel title="Danger zone" tone="danger" icon={<AlertTriangle size={18} />}>
      <Row title="Start over">
        <ShimmerButton size="sm" variant="danger" onClick={() => setOpen(true)}><Trash2 size={14} /> Delete everything</ShimmerButton>
      </Row>
      <Modal open={open} onClose={close} title="Delete everything?">
        <p className="mb-3 text-sm text-zinc-300">Type <b>delete</b> to confirm.</p>
        <form onSubmit={(e) => { e.preventDefault(); run(); }}>
          <Input autoFocus aria-label="Type delete to confirm" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="delete" />
          <div className="mt-4 flex justify-end gap-2">
            <ShimmerButton type="button" variant="ghost" onClick={close}>Cancel</ShimmerButton>
            <ShimmerButton type="submit" variant="danger" disabled={!ok}><Trash2 size={14} /> Delete everything</ShimmerButton>
          </div>
        </form>
      </Modal>
    </Panel>
  );
}

/* ---------- screen ---------- */

const NAV = [
  { id: "profile", label: "Profile", icon: UserRound, view: ProfileSection },
  { id: "ai", label: "AI", icon: Bot, view: AiSection },
  { id: "sources", label: "Data sources", icon: Database, view: SourcesSection },
  { id: "privacy", label: "Privacy", icon: ShieldCheck, view: PrivacySection },
  { id: "appearance", label: "Appearance", icon: Palette, view: AppearanceSection },
  { id: "data", label: "Backup & data", icon: HardDrive, view: DataSection },
  { id: "danger", label: "Danger zone", icon: AlertTriangle, view: DangerSection },
] as const;
type SectionId = (typeof NAV)[number]["id"];

function initialSection(): SectionId {
  const want = sessionStorage.getItem(SETTINGS_SECTION);
  if (want) sessionStorage.removeItem(SETTINGS_SECTION);
  return NAV.find((n) => n.id === want)?.id ?? "profile";
}

export function SettingsScreen() {
  const [sec, setSec] = useState<SectionId>(initialSection);
  const View = NAV.find((n) => n.id === sec)!.view;
  return (
    <div>
      <SectionTitle title="Settings" doc="settings" />
      <div className="grid items-start gap-6 lg:grid-cols-[190px_minmax(0,1fr)] lg:gap-10">
        <nav aria-label="Settings sections" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 lg:sticky lg:top-6 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0">
          {NAV.map((n) => {
            const on = n.id === sec;
            const Icon = n.icon;
            return (
              <button key={n.id} onClick={() => setSec(n.id)} aria-current={on ? "page" : undefined}
                className={cn("relative flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm whitespace-nowrap transition-colors",
                  on ? "font-semibold text-zinc-100" : "font-medium text-mute hover:text-zinc-100",
                  n.id === "danger" && !on && "hover:text-flesh", n.id === "danger" && "lg:mt-4")}>
                {on && <motion.span layoutId="settings-nav" className="absolute inset-0 rounded-xl border border-line bg-ink-2" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                {on && <motion.span layoutId="settings-nav-bar" className="absolute inset-y-2 left-0 hidden w-0.5 rounded-full bg-rind lg:block" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                <Icon size={16} className={cn("relative", on && (n.id === "danger" ? "text-flesh" : "text-rind"))} />
                <span className="relative">{n.label}</span>
              </button>
            );
          })}
        </nav>
        <motion.div key={sec} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }} className="min-w-0 max-w-3xl">
          <View />
        </motion.div>
      </div>
    </div>
  );
}
