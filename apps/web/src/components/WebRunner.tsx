import { useEffect, useRef, useState } from "react";
import { useRun } from "@/lib/contact-run";
import { CONTACT_SOURCES, wasChecked } from "@/lib/contacts";
import { useHunt } from "@/lib/hunt";
import { useWs } from "@/lib/store";
import { canSearch, fillBlanks, fromRegistry, wantsWeb, webLook } from "@/lib/web-lookup";

const /** Between companies, so a free key lasts and your own searches come first. */ GAP = 10_000, /** When the free limit is used up: Groq frees enough for one more search in about 7 minutes. */ REST = 10 * 60_000, /** Each time you open Potluck. */ MOST = 25;

/**
 * Searches the web for companies with something missing, one at a time, without a word. Runs once you said yes to looking up contacts
 * and an AI with web search is connected. Best group first.
 */
export function WebRunner() {
  const { ws, scored, update, demo } = useWs(), run = useRun(), hunt = useHunt(), [tick, setTick] = useState(0);
  const tried = useRef(new Set<string>()), nets = useRef(false), stop = useRef<AbortController | null>(null);
  const on = !demo && CONTACT_SOURCES.every((id) => ws.sources.includes(id)), search = on && canSearch(ws);
  const next = search && tried.current.size < MOST ? scored.filter((s) => s.tier !== "EXCLUDED" && wantsWeb(s.account) && (wasChecked(s.account) || !s.account.domain) && !tried.current.has(s.account.id))
    .sort((a, b) => Number(!!b.account.prospect) - Number(!!a.account.prospect) || b.score - a.score)[0]?.account : undefined;
  const now = useRef({ ws, next }); now.current = { ws, next };
  const idle = !run && !hunt.busy, put = (got: typeof ws.accounts) => { const by = new Map(got.map((a) => [a.id, a])); update((w) => ({ ...w, accounts: w.accounts.map((a) => { const g = by.get(a.id); return g ? fillBlanks(a, g) : a; }) })); };

  useEffect(() => {
    if (!next || !idle || stop.current) return;
    const t = setTimeout(() => {
      const { ws, next: a } = now.current; if (!a) return;
      const ctl = stop.current = new AbortController(); let wait = 0;
      tried.current.add(a.id);
      void webLook(ws, a, ctl.signal, true).then((got) => { if (!ctl.signal.aborted && got !== a) put([got]); }, () => { if (!ctl.signal.aborted) { tried.current.delete(a.id); wait = REST; } })
        .finally(() => { if (!wait) { stop.current = null; setTick((n) => n + 1); } else setTimeout(() => { if (stop.current === ctl) { stop.current = null; setTick((n) => n + 1); } }, wait); });
    }, GAP);
    return () => clearTimeout(t);
  }, [next?.id, idle, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  // Another key gets a fresh start.
  useEffect(() => () => { stop.current?.abort(); stop.current = null; }, [ws.ai.kind, ws.ai.apiKey]);
  useEffect(() => {
    if (nets.current || demo || ws.packId !== "infra-network" || !ws.finders.includes("networks") || !ws.accounts.length) return;
    nets.current = true;
    void fromRegistry(ws.accounts).then(put, () => setTimeout(() => { nets.current = false; setTick((n) => n + 1); }, REST));
  }, [demo, ws.packId, ws.finders, ws.accounts.length, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
