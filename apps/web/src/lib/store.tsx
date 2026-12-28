import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { applyLookalike, diffConfig, scoreAll, sortScored, type ScoredAccount, type ScoringConfig } from "@potluck/core";
import { presetFor } from "@potluck/ai";
import { DISCOVERERS, MARKET_HOSTS, NETWORK_HOSTS, NEWS_HOSTS, PLACE_HOSTS, SELLER_HOSTS, SOURCES } from "@potluck/sources";
import { openWorkspace, type Workspace } from "./workspace";
import * as vault from "./vault";
import { setAllowedHosts } from "./egress";
import { tabs } from "./tabs";
import { BRIDGE } from "./bridge";
import { today } from "./utils";
import { clearSession } from "./session";

interface Ctx {
  ws: Workspace;
  scored: ScoredAccount[];
  update: (fn: (w: Workspace) => Workspace) => void;
  setConfig: (c: ScoringConfig) => void;
  note: (text: string, kind?: "decision" | "note" | "open") => void;
  lockNow: () => void;
  saving: boolean;
  /** Looking around with sample data. Nothing is saved. */
  demo: boolean;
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
  for (const id of ws.finders) {
    if (id === "market") { MARKET_HOSTS.forEach((h) => hosts.add(h)); continue; }
    if (id === "networks") { NETWORK_HOSTS.forEach((h) => hosts.add(h)); continue; }
    if (id === "sellers") { SELLER_HOSTS.forEach((h) => hosts.add(h)); continue; }
    if (id === "news") { NEWS_HOSTS.forEach((h) => hosts.add(h)); continue; }
    const d = DISCOVERERS.find((x) => x.id === id);
    if (!d) continue;
    PLACE_HOSTS.forEach((h) => hosts.add(h));
    if (d.browser) d.hosts.forEach((h) => hosts.add(h));
    else hosts.add(new URL(BRIDGE).host);
  }
  return [...hosts].filter((h) => !h.startsWith("("));
}

export function WorkspaceProvider({ initial, demo = false, children, onLock, onElsewhere }: { initial: Workspace; demo?: boolean; children: ReactNode; onLock: () => void; onElsewhere?: () => void }) {
  const [ws, setWs] = useState<Workspace>(() => openWorkspace(initial));
  const [saving, setSaving] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const latest = useRef(ws);
  const dirty = useRef(false);
  const chain = useRef<Promise<void>>(Promise.resolve());

  const update = useCallback((fn: (w: Workspace) => Workspace) => setWs((w) => fn(w)), []);

  // Unsaved results hold business names, so they go when the vault locks.
  useEffect(() => clearSession, []);

  /** Save now if anything changed. Saves run one after another, so an older copy never lands after a newer one. */
  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    chain.current = chain.current.then(async () => {
      if (!dirty.current || !vault.isUnlocked()) return;
      dirty.current = false;
      try {
        await vault.save("workspace", latest.current);
      } catch { dirty.current = vault.isUnlocked(); /* failed: the next save tries again. Locked: nothing to save into */ }
      await vault.sourceCache.flush().catch(() => undefined);
      if (!dirty.current) setSaving(false);
    });
    return chain.current;
  }, []);

  // Encrypted save, started almost at once: a save that waits risks being cut off by a fast reload or close.
  // Saves are chained and skip when nothing changed, so bursts of edits collapse into a few writes.
  useEffect(() => {
    latest.current = ws;
    setAllowedHosts(allowedHosts(ws));
    if (demo) return;
    dirty.current = true;
    setSaving(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), 50);
  }, [ws, flush, demo]);

  // Save before the page goes away or into the background, so a reload or close right after an edit keeps it.
  useEffect(() => {
    const now = () => void flush();
    const vis = () => { if (document.visibilityState === "hidden") now(); };
    window.addEventListener("pagehide", now);
    window.addEventListener("beforeunload", now);
    document.addEventListener("visibilitychange", vis);
    return () => {
      window.removeEventListener("pagehide", now);
      window.removeEventListener("beforeunload", now);
      document.removeEventListener("visibilitychange", vis);
      window.clearTimeout(timer.current);
    };
  }, [flush]);

  const lockNow = useCallback(async () => {
    await flush();
    vault.lock();
    onLock();
  }, [flush, onLock]);

  // Another tab opened the vault: save, lock here, hand over.
  useEffect(() => tabs.on(async (m) => {
    if (m.t !== "claim" || !vault.isUnlocked()) return;
    await flush();
    vault.lock();
    (onElsewhere ?? onLock)();
  }), [flush, onLock, onElsewhere]);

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
    return ws.lookalike.lifts.length ? sortScored(applyLookalike(s, ws.lookalike.lifts, ws.lookalike.defs, ws.lookalike.weight)) : s;
  }, [ws.accounts, ws.config, ws.customers, ws.excludes, ws.lookalike]);

  const setConfig = useCallback((c: ScoringConfig) => update((w) => ({ ...w, config: c, log: [...w.log, ...diffConfig(w.config, c, today())] })), [update]);
  const note = useCallback((text: string, kind: "decision" | "note" | "open" = "note") => update((w) => ({ ...w, log: [...w.log, { at: today(), kind, text }] })), [update]);

  return <C.Provider value={{ ws, scored, update, setConfig, note, lockNow, saving, demo }}>{children}</C.Provider>;
}
