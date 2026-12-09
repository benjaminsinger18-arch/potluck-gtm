import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Bot, Database, ShieldCheck, HardDrive, Zap, Trash2, Download, Upload, RefreshCw, ExternalLink, Terminal, CheckCircle2, XCircle, Moon } from "lucide-react";
import { applyTheme, isDark } from "@/lib/theme";
import { exportVault, importVault, type Vault } from "@potluck/core";
import { createProvider, PRESETS, presetFor } from "@potluck/ai";
import { SOURCES } from "@potluck/sources";
import { useWs, allowedHosts } from "@/lib/store";
import { onEgress, clearEgress, withFeature, type EgressEvent } from "@/lib/egress";
import { bridgeAlive, bridgeToken } from "@/lib/bridge";
import * as vault from "@/lib/vault";
import { freshWorkspace, type Workspace } from "@/lib/workspace";
import { download, today, cn } from "@/lib/utils";
import { Card, Chip, Input, Label, Modal, SectionTitle, Select, Switch } from "@/components/ui";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";
import { FluidTabs } from "@/components/watermelon/fluid-tabs";
import { toast } from "@/components/watermelon/toast";

function AiTab() {
  const { ws, update, note } = useWs();
  const p = presetFor(ws.ai.kind);
  const [models, setModels] = useState<string[]>([]);
  const [testing, setTesting] = useState(false);
  const set = (patch: Partial<Workspace["ai"]>) => update((w) => ({ ...w, ai: { ...w.ai, ...patch } }));

  const test = async () => {
    const prov = createProvider(ws.ai);
    if (!prov) return;
    setTesting(true);
    try {
      const list = await withFeature(`ai:${ws.ai.kind}`, () => prov.models());
      setModels(list);
      toast(`Connected. ${list.length} models available.`);
    } catch (e) { toast(`Couldn't connect: ${(e as Error).message}`, "err"); }
    finally { setTesting(false); }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
      <Card>
        <Label>Provider</Label>
        <div className="grid gap-2 sm:grid-cols-2">
          {PRESETS.map((x) => (
            <button key={x.kind} onClick={() => { set({ kind: x.kind, model: x.defaultModel, baseUrl: undefined }); setModels([]); note(`AI provider set to ${x.label}`, "decision"); }}
              className={cn("rounded-xl border p-3 text-left text-sm transition", ws.ai.kind === x.kind ? "border-grape/60 bg-grape/10" : "border-line hover:border-white/20")}>
              <div className="flex items-center justify-between font-semibold">{x.label}{x.local && <span className="text-[10px] font-bold text-rind">LOCAL</span>}</div>
              <div className="text-xs text-mute">{x.blurb}</div>
            </button>
          ))}
        </div>
      </Card>
      <Card>
        <h2 className="mb-4 font-display text-lg font-bold">{p.label}</h2>
        {ws.ai.kind === "none" && <p className="text-sm text-zinc-300">Rules and templates only. Drafts use merge fields and flag anything that needs checking. Nothing goes to any AI.</p>}
        {ws.ai.kind === "copy" && <p className="text-sm text-zinc-300">Every AI button opens the exact prompt for you to paste into any chat app (free tiers work). You paste the answer back. No key needed.</p>}
        {!["none", "copy"].includes(ws.ai.kind) && (
          <div className="space-y-4">
            {(p.needsKey || ws.ai.kind === "custom") && (
              <div>
                <Label hint={p.keyUrl ? <a href={p.keyUrl} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-grape hover:underline">get a key <ExternalLink size={11} /></a> : undefined}>API key</Label>
                <Input type="password" autoComplete="off" value={ws.ai.apiKey ?? ""} onChange={(e) => set({ apiKey: e.target.value })} placeholder="Stored encrypted in your vault" />
              </div>
            )}
            {(ws.ai.kind === "custom" || p.local) && (
              <div><Label hint={ws.ai.kind === "custom" ? "custom hosts need the CLI (npx potluck-gtm serve --allow host)" : undefined}>Base URL</Label><Input value={ws.ai.baseUrl ?? p.baseUrl ?? ""} onChange={(e) => set({ baseUrl: e.target.value })} placeholder="https://my-gateway.example/v1" /></div>
            )}
            <div>
              <Label>Model</Label>
              {models.length ? (
                <Select value={ws.ai.model ?? ""} onChange={(e) => set({ model: e.target.value })}>{models.map((m) => <option key={m}>{m}</option>)}</Select>
              ) : <Input value={ws.ai.model ?? ""} onChange={(e) => set({ model: e.target.value })} placeholder={p.defaultModel ?? "model id"} />}
            </div>
            <ShimmerButton variant="ghost" onClick={test} disabled={testing || (p.needsKey && !ws.ai.apiKey)}><RefreshCw size={15} className={cn(testing && "animate-spin")} /> Test & list models</ShimmerButton>
            <p className="text-xs text-mute">Requests go straight from your browser to {p.hosts.join(", ") || "your URL"}. No Potluck server in between. The provider's own data policy applies.</p>
          </div>
        )}
      </Card>
    </div>
  );
}

function SourcesTab() {
  const { ws, update, note } = useWs();
  const [bridge, setBridge] = useState<boolean | null>(null);
  useEffect(() => { bridgeAlive(bridgeToken()).then(setBridge); }, []);
  const toggle = (id: string, on: boolean) => {
    update((w) => ({ ...w, sources: on ? [...new Set([...w.sources, id])] : w.sources.filter((s) => s !== id) }));
    note(`Data source ${SOURCES.find((s) => s.id === id)?.label} turned ${on ? "on" : "off"}`, "decision");
  };
  return (
    <div className="space-y-6">
      <Card className="flex flex-wrap items-center gap-4">
        <Terminal className={bridge ? "text-rind" : "text-mute"} />
        <div className="flex-1 text-sm">
          <div className="font-semibold">Local bridge {bridge ? <span className="text-rind">connected</span> : <span className="text-mute">not running</span>}</div>
          <div className="text-mute">Some sources can't be called from a browser. Run <code className="rounded bg-ink-3 px-1.5 py-0.5 text-zinc-200">npx potluck-gtm serve</code> and they run on your computer instead.</div>
        </div>
      </Card>
      <div className="grid gap-3 md:grid-cols-2">
        {SOURCES.map((s, i) => {
          const on = ws.sources.includes(s.id);
          return (
            <motion.div key={s.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}
              className={cn("glass rounded-2xl p-4 transition", on && "border-rind/40")}>
              <div className="flex items-start gap-3">
                <span className="text-2xl">{s.emoji}</span>
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-2 font-semibold">{s.label} {s.browser ? <Chip className="border-rind/30 text-rind">in browser</Chip> : <Chip className="border-peach/30 text-peach">CLI bridge</Chip>}</div>
                  <p className="mt-1 text-sm text-mute">{s.blurb}</p>
                  <p className="mt-2 text-xs text-zinc-400"><b className="text-zinc-300">Sends:</b> {s.sends}</p>
                  <p className="text-xs text-mute">Hosts: {s.hosts.join(", ")}</p>
                </div>
                <Switch on={on} onChange={(v) => toggle(s.id, v)} label={s.label} />
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

function PrivacyTab() {
  const { ws, update } = useWs();
  const [ev, setEv] = useState<EgressEvent[]>([]);
  const [nuke, setNuke] = useState(false);
  const [confirm, setConfirm] = useState("");
  useEffect(() => onEgress(setEv), []);
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.3fr]">
      <div className="space-y-6">
        <Card>
          <h2 className="mb-4 flex items-center gap-2 font-display text-lg font-bold"><ShieldCheck className="text-rind" /> Protections</h2>
          <div className="space-y-4 text-sm">
            <div className="flex items-start justify-between gap-4"><div><div className="font-semibold">PII shield for cloud AI</div><div className="text-mute">Swaps emails, phones, company and people names for tokens before a prompt leaves, and restores them in the answer.</div></div><Switch on={ws.piiShield} onChange={(v) => update((w) => ({ ...w, piiShield: v }))} label="PII shield" /></div>
            <div><Label hint={`${ws.autoLockMin || "never"} min`}>Auto-lock when idle</Label><input type="range" min={0} max={120} step={5} value={ws.autoLockMin} onChange={(e) => update((w) => ({ ...w, autoLockMin: Number(e.target.value) }))} className="w-full" aria-label="Auto-lock minutes" /></div>
            <ul className="space-y-1.5 text-zinc-300">
              <li>✅ AES-256-GCM vault, key derived with PBKDF2 (600k rounds)</li>
              <li>✅ Strict Content-Security-Policy: no third-party scripts, fonts or trackers</li>
              <li>✅ Firewall: only hosts you turned on can be reached</li>
              <li>✅ No backend, no account, no analytics</li>
              <li>✅ CSV exports are protected against formula injection</li>
            </ul>
          </div>
        </Card>
        <Card>
          <h2 className="mb-2 font-display font-bold">Allowed right now</h2>
          <div className="flex flex-wrap gap-1.5">{allowedHosts(ws).map((h) => <Chip key={h} className="border-rind/30">{h}</Chip>)}{!allowedHosts(ws).length && <span className="text-sm text-mute">Nothing. This app is fully offline.</span>}</div>
        </Card>
        <Card className="border-red-500/30">
          <h2 className="mb-2 font-display font-bold text-flesh">Nuke</h2>
          <p className="mb-3 text-sm text-mute">Delete every byte Potluck stored in this browser. Export a backup first if you want to keep anything.</p>
          <ShimmerButton variant="danger" onClick={() => setNuke(true)}><Trash2 size={15} /> Delete everything</ShimmerButton>
        </Card>
      </div>
      <Card>
        <div className="mb-3 flex items-center justify-between"><h2 className="flex items-center gap-2 font-display text-lg font-bold"><Zap className="text-peach" /> Egress monitor</h2><button className="text-xs text-mute hover:text-zinc-100" onClick={clearEgress}>Clear</button></div>
        <p className="mb-3 text-sm text-mute">Every request that tries to leave this tab, live.</p>
        <div className="max-h-[520px] overflow-y-auto">
          <table className="w-full text-xs">
            <thead><tr className="text-left text-mute"><th className="py-1">Time</th><th>Host</th><th>Why</th><th>Status</th></tr></thead>
            <tbody>
              {ev.map((e) => (
                <motion.tr key={e.id} initial={{ backgroundColor: "rgba(255,159,28,0.2)" }} animate={{ backgroundColor: "rgba(0,0,0,0)" }} transition={{ duration: 1.2 }} className="border-t border-line/50">
                  <td className="py-1.5 font-mono text-mute">{new Date(e.at).toLocaleTimeString()}</td>
                  <td className="font-mono">{e.method} {e.host}</td>
                  <td className="text-mute">{e.feature}</td>
                  <td>{e.status === "blocked" ? <span className="inline-flex items-center gap-1 text-flesh"><XCircle size={12} /> blocked</span> : e.status === "error" ? <span className="text-peach">error</span> : <span className="inline-flex items-center gap-1 text-rind"><CheckCircle2 size={12} /> {e.status}</span>}</td>
                </motion.tr>
              ))}
            </tbody>
          </table>
          {!ev.length && <p className="py-10 text-center text-sm text-mute">🤫 Silence. Nothing has left your device this session.</p>}
        </div>
      </Card>
      <Modal open={nuke} onClose={() => setNuke(false)} title="Delete everything?">
        <p className="mb-3 text-sm text-zinc-300">This can't be undone. Type <b>nuke</b> to confirm.</p>
        <Input value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="nuke" />
        <div className="mt-4 flex justify-end gap-2">
          <ShimmerButton variant="ghost" onClick={() => setNuke(false)}>Cancel</ShimmerButton>
          <ShimmerButton variant="danger" disabled={confirm !== "nuke"} onClick={async () => { await vault.nuke(); location.hash = ""; location.reload(); }}>💥 Nuke it</ShimmerButton>
        </div>
      </Modal>
    </div>
  );
}

function DataTab() {
  const { ws, update, note } = useWs();
  const [pass, setPass] = useState("");
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <h2 className="mb-2 font-display text-lg font-bold">Encrypted backup</h2>
        <p className="mb-4 text-sm text-mute">Download your whole workspace as one encrypted file, or restore one. Use it to move to another computer or share with a teammate (tell them the passphrase another way).</p>
        <Label>Backup passphrase</Label>
        <Input type="password" value={pass} onChange={(e) => setPass(e.target.value)} placeholder="Can differ from your vault passphrase" />
        <div className="mt-4 flex flex-wrap gap-2">
          <ShimmerButton disabled={pass.length < 8 || busy} onClick={async () => { setBusy(true); const v = await exportVault(pass, ws); download(`potluck-backup-${today()}.potluck.json`, JSON.stringify(v), "application/json"); setBusy(false); toast("Encrypted backup downloaded"); }}><Download size={15} /> Export</ShimmerButton>
          <ShimmerButton variant="ghost" disabled={pass.length < 8 || busy} onClick={() => file.current?.click()}><Upload size={15} /> Restore</ShimmerButton>
          <input ref={file} type="file" accept=".json" hidden onChange={async (e) => {
            const f = e.target.files?.[0]; if (!f) return;
            setBusy(true);
            try { const data = await importVault<Workspace>(pass, JSON.parse(await f.text()) as Vault); update(() => ({ ...freshWorkspace(), ...data })); note(`Restored backup ${f.name}`, "decision"); toast("Backup restored"); }
            catch { toast("Wrong passphrase or not a Potluck backup", "err"); }
            finally { setBusy(false); e.target.value = ""; }
          }} />
        </div>
      </Card>
      <Card>
        <h2 className="mb-4 font-display text-lg font-bold">Workspace</h2>
        <div className="space-y-4 text-sm">
          <div><Label hint={`${ws.batchCap} accounts`}>Batch size cap</Label><input type="range" min={5} max={200} step={5} value={ws.batchCap} onChange={(e) => update((w) => ({ ...w, batchCap: Number(e.target.value) }))} className="w-full" aria-label="Batch cap" /><p className="text-xs text-mute">Smaller batches, better drafts.</p></div>
          <div className="flex items-center justify-between"><span>Source cache (24h)</span><ShimmerButton size="sm" variant="ghost" onClick={async () => { await vault.sourceCache.clear(); toast("Cache cleared"); }}>Clear</ShimmerButton></div>
          <div className="flex items-center justify-between"><span>Drafts ({ws.drafts.length})</span><ShimmerButton size="sm" variant="ghost" onClick={() => update((w) => ({ ...w, drafts: [] }))}>Clear</ShimmerButton></div>
          <div className="flex items-center justify-between"><span>Customers ({ws.customers.length}) · Excludes ({ws.excludes.length})</span><ShimmerButton size="sm" variant="ghost" onClick={() => update((w) => ({ ...w, customers: [], excludes: [] }))}>Clear</ShimmerButton></div>
        </div>
      </Card>
    </div>
  );
}

export function SettingsScreen() {
  const [tab, setTab] = useState("ai");
  const [dark, setDark] = useState(isDark);
  return (
    <div>
      <SectionTitle title="Settings" sub="Pick your AI, choose which free data sources may run, and see every byte that leaves."
        right={<label className="flex items-center gap-3 text-sm font-medium"><Moon size={16} className="text-mute" /> Dark mode <Switch on={dark} onChange={(v) => { applyTheme(v); setDark(v); }} label="Dark mode" /></label>} />
      <FluidTabs layoutId="settings-tabs" active={tab} onChange={setTab} className="mb-6"
        tabs={[{ id: "ai", label: "AI", icon: <Bot size={15} /> }, { id: "sources", label: "Sources", icon: <Database size={15} /> }, { id: "privacy", label: "Privacy", icon: <ShieldCheck size={15} /> }, { id: "data", label: "Data", icon: <HardDrive size={15} /> }]} />
      {tab === "ai" ? <AiTab /> : tab === "sources" ? <SourcesTab /> : tab === "privacy" ? <PrivacyTab /> : <DataTab />}
    </div>
  );
}
