import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { applyLookalike, diffConfig, scoreAll, type ScoredAccount, type ScoringConfig } from "@potluck/core";
import { presetFor } from "@potluck/ai";
import { SOURCES } from "@potluck/sources";
import { freshWorkspace, type Workspace } from "./workspace";
import * as vault from "./vault";
import { setAllowedHosts } from "./egress";
import { BRIDGE } from "./bridge";
import { today } from "./utils";

interface Ctx {
  ws: Workspace;
  scored: ScoredAccount[];
  update: (fn: (w: Workspace) => Workspace) => void;
  setConfig: (c: ScoringConfig) => void;
  note: (text: string, kind?: "decision" | "note" | "open") => void;
  lockNow: () => void;
  saving: boolean;
}

const C = createContext<Ctx | null>(null);
export const useWs = () => useContext(C)!;

/** Hosts the user has turned on: their AI provider + enabled sources (+ the local bridge). */
export function allowedHosts(ws: Workspace): string[] {
  const p = presetFor(ws.ai.kind);
  const hosts = new Set<string>(p.hosts);
  if (ws.ai.baseUrl) try { hosts.add(new URL(ws.ai.baseUrl).host); } catch { /* bad url */ }
  for (const id of ws.sources) {
    const s = SOURCES.find((x) => x.id === id);
    if (s?.browser) s.hosts.forEach((h) => hosts.add(h));
    else hosts.add(new URL(BRIDGE).host);
  }
  return [...hosts].filter((h) => !h.startsWith("("));
}

export function WorkspaceProvider({ initial, children, onLock }: { initial: Workspace; children: ReactNode; onLock: () => void }) {
  const [ws, setWs] = useState<Workspace>(() => ({ ...freshWorkspace(), ...initial }));
  const [saving, setSaving] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const latest = useRef(ws);

  const update = useCallback((fn: (w: Workspace) => Workspace) => setWs((w) => fn(w)), []);

  // Debounced encrypted save.
  useEffect(() => {
    latest.current = ws;
    setAllowedHosts(allowedHosts(ws));
    window.clearTimeout(timer.current);
    setSaving(true);
    timer.current = window.setTimeout(async () => {
      await vault.save("workspace", latest.current);
      await vault.sourceCache.flush();
      setSaving(false);
    }, 400);
  }, [ws]);

  const lockNow = useCallback(async () => {
    window.clearTimeout(timer.current);
    await vault.save("workspace", latest.current);
    await vault.sourceCache.flush();
    vault.lock();
    onLock();
  }, [onLock]);

  // Auto-lock after inactivity.
  useEffect(() => {
    let last = Date.now();
    const bump = () => { last = Date.now(); };
    const evs = ["pointerdown", "keydown", "wheel"] as const;
    evs.forEach((e) => window.addEventListener(e, bump, { passive: true }));
    const iv = window.setInterval(() => { if (ws.autoLockMin > 0 && Date.now() - last > ws.autoLockMin * 60_000) lockNow(); }, 15_000);
    return () => { evs.forEach((e) => window.removeEventListener(e, bump)); window.clearInterval(iv); };
  }, [ws.autoLockMin, lockNow]);

  const scored = useMemo(() => {
    const s = scoreAll(ws.accounts, ws.config, { customers: ws.customers, excludes: ws.excludes });
    return ws.lookalike.lifts.length ? applyLookalike(s, ws.lookalike.lifts, ws.lookalike.defs, ws.lookalike.weight).sort((a, b) => {
      const order = "A B C ENTERPRISE OFFSHORE CHECK CUSTOMER EXCLUDED".split(" ");
      return order.indexOf(a.tier) - order.indexOf(b.tier) || (b.blend ?? b.score) - (a.blend ?? a.score) || a.account.name.localeCompare(b.account.name);
    }) : s;
  }, [ws.accounts, ws.config, ws.customers, ws.excludes, ws.lookalike]);

  const setConfig = useCallback((c: ScoringConfig) => update((w) => ({ ...w, config: c, log: [...w.log, ...diffConfig(w.config, c, today())] })), [update]);
  const note = useCallback((text: string, kind: "decision" | "note" | "open" = "note") => update((w) => ({ ...w, log: [...w.log, { at: today(), kind, text }] })), [update]);

  return <C.Provider value={{ ws, scored, update, setConfig, note, lockNow, saving }}>{children}</C.Provider>;
}
