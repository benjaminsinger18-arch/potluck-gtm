import { motion } from "motion/react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Bot, Database, ShieldCheck, HardDrive, Trash2, Download, Upload, RefreshCw, ExternalLink, CheckCircle2, XCircle,
  Moon, Sun, UserRound, Palette, AlertTriangle, Activity, Wand2, PenLine,
} from "lucide-react";
import { applyTheme, isDark } from "@/lib/theme";
import { brandFrom, mainColor, readLogo } from "@/lib/brand";
import { DOC_TYPES, readDoc } from "@/lib/sheet";
import { exportVault, importVault, passwordOk, rootDomain, writingHabits, type Brand, type SenderProfile, type Vault } from "@potluck/core";
import { Logo, hasLogo } from "@/components/Logo";
import { createProvider, PRESETS, presetFor, ProviderError } from "@potluck/ai";
import { DISCOVERERS, SOURCES } from "@potluck/sources";
import { useWs, allowedHosts } from "@/lib/store";
import { onEgress, clearEgress, withFeature, type EgressEvent } from "@/lib/egress";
import { bridgeAlive, bridgeToken } from "@/lib/bridge";
import * as vault from "@/lib/vault";
import { clearReset, resetHint, setReset } from "@/lib/vault";
import type { Workspace } from "@/lib/workspace";
import { parseBackup } from "@/lib/backup";
import { download, sayDay, today, cn } from "@/lib/utils";
import { go } from "@/lib/router";
import { SETTINGS_SECTION } from "@/lib/openOn";
import { Chip, ConfirmButton, HelperCommand, InfoLink, Input, KeyInput, Modal, SectionTitle, Select, Switch, Textarea, onRadioKeys, radioTabIndex } from "@/components/ui";
import { CAN_APOLLO, CAN_RESET, type DocId } from "@/lib/meta";
import { canRun } from "@/lib/find-info";
import { keyOk } from "@/lib/marketAi";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";
import { toast } from "@/components/watermelon/toast";
import { hintsFor } from "@/lib/hints";

/** Other screens can open a section: sessionStorage.setItem(SETTINGS_SECTION, "profile") then go("settings"). */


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

/* ---------- sections ---------- */

function ProfileSection() {
  const { ws, update } = useWs();
  const set = <K extends keyof SenderProfile>(k: K, v: SenderProfile[K]) => update((w) => ({ ...w, profile: { ...w.profile, [k]: v } }));
  const h = hintsFor(ws.packId);
  const field = (k: "company" | "product" | "senderName" | "postalAddress" | "valueProp" | "optOutLine", label: string, placeholder: string, wide?: boolean, req?: boolean, long = wide) => (
    <div className={cn("relative min-w-0", wide && "sm:col-span-2")}>
      <label className="block">
        <span className="mb-1.5 block text-sm font-semibold text-zinc-200">{label}</span>
        {long ? <Textarea rows={1} value={ws.profile[k]} onChange={(e) => set(k, e.target.value.replace(/\s*\n\s*/g, " "))} placeholder={placeholder} aria-required={req || undefined} className="field-sizing-content max-h-40 min-h-0 resize-none text-base leading-normal sm:text-sm" />
          : <Input value={ws.profile[k]} onChange={(e) => set(k, e.target.value)} placeholder={placeholder} aria-required={req || undefined} />}
      </label>
      {req && !ws.profile[k] && <span aria-hidden className="absolute top-0.5 right-0 text-xs font-medium text-peach">Needed</span>}
    </div>
  );
  return (
    <Panel title="Profile" doc="settings" icon={<UserRound size={18} className="text-rind" />}
      right={<button onClick={() => go("onboarding")} className="tap inline-flex items-center gap-1.5 text-xs font-semibold text-mute hover:text-rind"><Wand2 size={13} /> Re-run setup</button>}>
      <div className="grid gap-4 py-4 sm:grid-cols-2">
        {field("company", "Company", h.company)}
        {field("product", "Product", h.product, false, true)}
        {field("valueProp", "What it does", h.valueProp, true)}
        {field("senderName", "Your name", "Sam Rivera")}
        {field("postalAddress", "Postal address", "123 Main St, Austin, TX 78701", false, true, true)}
        {field("optOutLine", "Opt-out line", "Not relevant? Reply 'no' and I won't follow up.", true)}
      </div>
      <Row title="I email the EU or UK">
        <Switch on={ws.profile.euWarning} onChange={(v) => set("euWarning", v)} label="I email the EU or UK" />
      </Row>
    </Panel>
  );
}

const COLORS = ["#f0b429", "#1d4ed8", "#7c3aed", "#be185d", "#c2410c", "#0f766e", "#334155"];

function StyleSection() {
  const { ws, update } = useWs();
  const b = ws.brand, set = (x: Partial<Brand>) => update((w) => ({ ...w, brand: { ...w.brand, ...x } }));
  const [site, setSite] = useState("");
  const [busy, setBusy] = useState(false);
  const pic = useRef<HTMLInputElement>(null), doc = useRef<HTMLInputElement>(null);
  const habits = useMemo(() => writingHabits(b.samples), [b.samples]);
  const attempt = async (f: () => Promise<void>) => { setBusy(true); try { await f(); } catch (e) { toast((e as Error).message, "err"); } finally { setBusy(false); } };
  const logo = (f?: File) => f && void attempt(async () => { const l = await readLogo(f); if (!l) throw new Error("Can't read that picture"); set({ logo: l, color: (await mainColor(l)) ?? b.color, paint: "on" }); });
  const fromSite = () => void attempt(async () => { const d = rootDomain(site); if (!d) throw new Error("Type a website, like acme.com"); const r = await brandFrom(d); if (!r) throw new Error("No logo on that website"); set({ logo: r.logo, ...(r.color ? { color: r.color, paint: "on" } : {}) }); toast(r.color ? "Got your logo and color" : "Got your logo. It has no color, so pick one."); });
  const add = (f?: File) => f && void attempt(async () => { const t = await readDoc(f); set({ samples: [b.samples.trim(), t].filter(Boolean).join("\n\n").slice(0, 20_000) }); });
  const area = (k: "samples" | "sound" | "say" | "avoid", label: string, placeholder: string, tall?: boolean) => (
    <label className="block"><span className="mb-1.5 block text-sm font-semibold text-zinc-200">{label}</span>
      <Textarea value={b[k]} onChange={(e) => set({ [k]: e.target.value })} placeholder={placeholder} maxLength={20_000} className={tall ? "min-h-36" : "min-h-16"} /></label>
  );
  return (
    <div className="space-y-8">
      <Panel title="Your voice" doc="style" icon={<PenLine size={18} className="text-rind" />} right={<button onClick={() => doc.current?.click()} disabled={busy} className="inline-flex items-center gap-1.5 text-xs font-semibold text-mute hover:text-rind"><Upload size={13} /> Add a file</button>}>
        <input ref={doc} type="file" accept={DOC_TYPES} hidden onChange={(e) => { add(e.target.files?.[0]); e.target.value = ""; }} />
        <div className="space-y-4 py-4">
          <p className="text-sm text-mute">AI messages will sound like this.</p>
          {area("samples", "Things you wrote", "Paste a few emails or posts, or your company's style guide", true)}
          {habits.length > 0 && <div className="flex flex-wrap gap-1.5" aria-label="What Potluck noticed">{habits.map((h) => <Chip key={h}>{h}</Chip>)}</div>}
          {area("sound", "How it should sound", "Friendly and short. Like texting a smart friend.")}
          <div className="grid gap-4 sm:grid-cols-2">
            {area("avoid", "Words to never use", "synergy, leverage, circle back")}
            {area("say", "True things you can say", "SOC 2 certified\nLive in 2 weeks")}
          </div>
        </div>
      </Panel>
      <Panel title="Your look" icon={<Palette size={18} className="text-rind" />}>
        <div className="space-y-5 py-4">
          <form className="flex gap-2 max-sm:flex-col" onSubmit={(e) => { e.preventDefault(); fromSite(); }}>
            <Input value={site} onChange={(e) => setSite(e.target.value)} placeholder="yourcompany.com" aria-label="Your website" />
            <ShimmerButton type="submit" variant="ghost" className="shrink-0" disabled={busy || !site.trim()}>{busy ? <RefreshCw size={16} className="animate-spin" /> : <Wand2 size={16} />} Get logo and color</ShimmerButton>
          </form>
          <div className="flex flex-wrap items-center gap-4">
            <button type="button" onClick={() => pic.current?.click()} aria-label={b.logo ? "Change logo" : "Add logo"} className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-xl border border-dashed border-line bg-white text-xs font-semibold text-[#5b6e61] hover:border-rind">{b.logo ? <img src={b.logo} alt="Your logo" className="size-full object-contain p-1.5" /> : "Logo"}</button>
            <input ref={pic} type="file" accept="image/*" hidden onChange={(e) => { logo(e.target.files?.[0]); e.target.value = ""; }} />
            <div role="group" aria-label="Color" className="flex flex-wrap items-center gap-2">
              {COLORS.map((c, i) => { const v = i ? c : "", on = (b.paint ? b.color : "") === v; return <button key={c} type="button" aria-pressed={on} aria-label={i ? `Color ${c}` : "Potluck gold"} onClick={() => set({ color: v, paint: v && "on" })} style={{ background: c }} className={cn("size-9 rounded-full transition-transform hover:scale-110", on && "ring-2 ring-zinc-100 ring-offset-2 ring-offset-ink-2")} />; })}
              <input type="color" aria-label="Pick any color" value={b.color || "#f0b429"} onChange={(e) => set({ color: e.target.value, paint: "on" })} className="size-9 cursor-pointer rounded-full border border-line bg-transparent p-0.5" />
            </div>
            {(b.logo || b.color) && <button type="button" onClick={() => set({ logo: "", color: "", paint: "" })} className="text-sm font-semibold text-mute hover:text-flesh">Reset</button>}
          </div>
        </div>
      </Panel>
    </div>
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
                className={cn("flex min-w-0 items-center justify-between gap-1.5 rounded-xl border px-2 py-2 sm:gap-2 sm:px-3 text-left text-sm font-semibold transition",
                  on ? "border-rind bg-rind/10 text-zinc-100 ring-1 ring-rind" : "border-line text-zinc-300 hover:border-zinc-500")}>
                <span className="flex min-w-0 items-center gap-1.5 break-words sm:gap-2"><Logo id={x.kind} />{x.label}</span>{x.local && <span className="shrink-0 text-[11px] text-rind">Local</span>}{x.free && <span aria-hidden className="shrink-0 text-[11px] text-rind">Free</span>}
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

const FINDERS = [{ id: "networks", label: "US networks", browser: true }, { id: "sellers", label: "School purchases", browser: true }, { id: "news", label: "News", browser: true }, ...DISCOVERERS, { id: "market", label: "Market size", browser: true }];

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
  const ids = SOURCES.map((s) => s.id), total = ids.length + FINDERS.length + (CAN_APOLLO ? 1 : 0);
  const onCount = ids.filter((id) => ws.sources.includes(id)).length + FINDERS.filter((d) => ws.finders.includes(d.id)).length + (CAN_APOLLO && ws.icons ? 1 : 0), allOn = onCount === total;
  const all = (on: boolean) => { update((w) => ({ ...w, sources: on ? ids : [], finders: on ? FINDERS.map((d) => d.id) : [], ...(CAN_APOLLO ? { icons: on } : {}) })); note(`All data sources turned ${on ? "on" : "off"}`, "decision"); toast(on ? "All on" : "All off", on ? "ok" : "info"); };
  return (
    <Panel title="Data sources" doc="sources" icon={<Database size={18} className="text-rind" />}
      right={<span className="flex items-center gap-3"><span className="text-xs text-mute tabular-nums">{onCount} of {total} on</span>
        <ShimmerButton size="sm" variant="ghost" onClick={() => all(!allOn)}>{allOn ? "Turn all off" : "Turn all on"}</ShimmerButton></span>}>
      <Row title={<span className="flex items-center gap-2"><span className={cn("h-2 w-2 rounded-full", bridge ? "bg-rind" : bridge === null ? "bg-zinc-500 animate-pulse" : "bg-zinc-500")} />Helper app</span>}
        hint={bridge ? "Connected" : bridge === null ? "Checking" : "Not running"}>
        {bridge === false && <HelperCommand className="max-w-full overflow-x-auto" />}
      </Row>
      {SOURCES.map((s) => {
        const on = ws.sources.includes(s.id);
        return (
          <div key={s.id} className="flex items-start gap-3 border-b border-line py-3.5 last:border-b-0">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">{hasLogo(s.id) && <Logo id={s.id} size={16} />}{s.label}
                {!canRun(s, false) && <Chip className="border-peach/30 text-peach">Needs helper</Chip>}
              </div>
              <p className="mt-0.5 text-sm text-mute">{s.blurb}</p>
            </div>
            <Switch on={on} onChange={(v) => toggle(s.id, v)} label={s.label} />
          </div>
        );
      })}
      {CAN_APOLLO && <div className="flex items-center gap-3 border-b border-line py-3.5">
        <div className="flex-1"><p className="text-sm font-semibold">Company icons</p><p className="mt-0.5 text-sm text-mute">Logos, and photos from their team page.</p></div>
        <Switch on={!!ws.icons} label="Company icons" onChange={(on) => { update((w) => ({ ...w, icons: on })); note(`Company icons turned ${on ? "on" : "off"}`, "decision"); }} />
      </div>}
      <h3 className="pt-5 pb-1 font-display text-sm font-bold">Find and Market</h3>
      {FINDERS.map((d) => (
        <div key={d.id} className="flex items-center gap-3 border-b border-line py-3 last:border-b-0">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-sm font-semibold">{d.label}
            {!d.browser && <Chip className="border-peach/30 text-peach">Needs helper</Chip>}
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
  if (hint) return <Row title="Password reset" hint={hint}><ConfirmButton size="sm" variant="ghost" onConfirm={() => void clearReset().then(() => { setHint(null); toast("Reset emails off", "info"); })}>Turn off</ConfirmButton></Row>;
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
        right={<button className="tap text-xs font-semibold text-mute hover:text-zinc-100 disabled:opacity-40" disabled={!ev.length} onClick={clearEgress}>Clear</button>}>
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
    try { const v = await exportVault(pass, ws); download(`potluck-backup-${today()}.potluck.json`, JSON.stringify(v), "application/json"); update((w) => ({ ...w, backedUp: today() })); toast("Backup downloaded"); }
    catch (e) { toast((e as Error).message || "Export failed", "err"); }
    finally { setBusy(""); }
  };

  return (
    <div className="space-y-8">
      <Panel title="Backup" doc="settings" icon={<HardDrive size={18} className="text-rind" />}>
        <Row stack title="Backup password" hint={ws.backedUp ? `Last backup ${sayDay(ws.backedUp)}` : "Never backed up"}>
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
              update(() => ({ ...ws, backedUp: today() })); note(`Restored backup ${f.name}`, "decision"); toast("Backup restored");
            }
            catch (e) { toast((e as Error)?.name === "OperationError" ? "Wrong password, or a damaged file" : "That's not a Potluck backup", "err"); }
            finally { setBusy(""); e.target.value = ""; }
          }} />
        </div>
      </Panel>
      <Panel title="Workspace" icon={<Database size={18} className="text-rind" />}>
        <Row stack title="Drafts at a time" hint={`${ws.batchCap} companies`}>
          <input type="range" min={5} max={200} step={5} value={ws.batchCap} onChange={(e) => update((w) => ({ ...w, batchCap: Number(e.target.value) }))} className="w-full accent-rind" aria-label="Drafts at a time" />
        </Row>
        <Row title="Saved lookups">
          <ShimmerButton size="sm" variant="ghost" onClick={async () => { await vault.sourceCache.clear(); toast("Lookups cleared"); }}>Clear</ShimmerButton>
        </Row>
        <Row title="Drafts" hint={`${ws.drafts.filter((d) => !d.sent).length}. What you sent stays`}>
          <ConfirmButton size="sm" variant="ghost" disabled={!ws.drafts.some((d) => !d.sent)} onConfirm={() => { update((w) => ({ ...w, drafts: w.drafts.filter((d) => d.sent) })); toast("Drafts cleared"); }}>Clear</ConfirmButton>
        </Row>
        <Row title="Customers and excludes" hint={`${ws.customers.length} customers, ${ws.excludes.length} excludes`}>
          <ConfirmButton size="sm" variant="ghost" disabled={!ws.customers.length && !ws.excludes.length} onConfirm={() => { update((w) => ({ ...w, customers: [], excludes: [] })); toast("Lists cleared"); }}>Clear</ConfirmButton>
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
  { id: "style", label: "Your style", icon: PenLine, view: StyleSection },
  { id: "ai", label: "AI", icon: Bot, view: AiSection },
  { id: "sources", label: "Data sources", icon: Database, view: SourcesSection },
  { id: "privacy", label: "Privacy", icon: ShieldCheck, view: PrivacySection },
  { id: "appearance", label: "Appearance", icon: Palette, view: AppearanceSection },
  { id: "data", label: "Backup & data", icon: HardDrive, view: DataSection },
  { id: "danger", label: "Danger zone", icon: AlertTriangle, view: DangerSection },
] as const;
type SectionId = (typeof NAV)[number]["id"];

function initialSection(): SectionId {
  // Only read here: React can start a first render and throw it away. It is cleared once the screen is up.
  const want = sessionStorage.getItem(SETTINGS_SECTION);
  return NAV.find((n) => n.id === want)?.id ?? "profile";
}

export function SettingsScreen() {
  const { demo } = useWs();
  // The sample can't be backed up, restored over or erased: this browser may hold someone's real workspace.
  const nav = NAV.filter((n) => !demo || (n.id !== "data" && n.id !== "danger"));
  const [sec, setSec] = useState<SectionId>(initialSection);
  useEffect(() => sessionStorage.removeItem(SETTINGS_SECTION), []);
  const View = (nav.find((n) => n.id === sec) ?? nav[0]!).view;
  return (
    <div>
      <SectionTitle title="Settings" doc="settings" />
      <div className="grid items-start gap-6 lg:grid-cols-[190px_minmax(0,1fr)] lg:gap-10">
        <nav aria-label="Settings sections" className="flex flex-wrap lg:sticky lg:top-6 lg:mx-0 lg:flex-col lg:gap-1">
          {nav.map((n) => {
            const on = n.id === sec;
            const Icon = n.icon;
            return (
              <button key={n.id} onClick={() => setSec(n.id)} aria-current={on ? "page" : undefined}
                className={cn("relative flex shrink-0 items-center gap-2 rounded-xl px-2.5 py-2 text-left lg:gap-2.5 lg:px-3 text-sm whitespace-nowrap transition-colors",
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
