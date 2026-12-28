import { useEffect, useMemo, useRef, useState } from "react";
import { Globe, RefreshCw } from "lucide-react";
import { asPlainPrompt, createProvider, lookupPrompt, readJson } from "@potluck/ai";
import { applyLookup, lookupLines, NET_TYPES, toLookUp, type Account } from "@potluck/core";
import { fillFrom, loadNetworks, matchOwn, NETWORK_HOSTS, TooSoon } from "@potluck/sources";
import { marketAi } from "@/lib/ai";
import { aiReady } from "@/lib/marketAi";
import { withFeature } from "@/lib/egress";
import { useWs } from "@/lib/store";
import { today } from "@/lib/utils";
import { sourceCache } from "@/lib/vault";
import { Card, Textarea } from "@/components/ui";
import { Apollo } from "@/components/Apollo";
import { CAN_APOLLO } from "@/lib/meta";
import { ChatApps } from "@/components/ChatApps";
import { TurnOn } from "@/components/TurnOn";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";
import { toast } from "@/components/watermelon/toast";

/** Companies per chat message, and per search with a connected AI. */
const CHAT = 25, SEARCH = 3;

/** Finds out about your companies: PeeringDB for networks, then an AI that searches the web. */
export function LookUp() {
  const { ws, update, note } = useWs();
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [answer, setAnswer] = useState("");
  const [sent, setSent] = useState<string[] | null>(null); // ids in the message that went out
  const run = useRef<AbortController | null>(null);
  useEffect(() => () => run.current?.abort(), []);

  const infra = ws.packId === "infra-network", on = ws.finders.includes("networks");
  const todo = useMemo(() => toLookUp(ws.accounts), [ws.accounts]);
  const searches = useMemo(() => aiReady(ws) && !!createProvider(ws.ai)?.search, [ws]);
  const prompt = (b: Account[]) => lookupPrompt({ lines: lookupLines(b), ...(infra ? { netTypes: NET_TYPES } : {}) });
  const batch = todo.slice(0, CHAT);

  const merge = (got: Account[]) => { const by = new Map(got.map((a) => [a.id, a])); update((w) => ({ ...w, accounts: w.accounts.map((a) => by.get(a.id) ?? a) })); };

  /** Returns the companies PeeringDB filled in. */
  const registry = async (signal: AbortSignal): Promise<Account[]> => {
    const nets = await withFeature("find", () => loadNetworks({ fetch: window.fetch.bind(window), cache: sourceCache, signal }));
    void sourceCache.flush().catch(() => undefined);
    const own = matchOwn(nets, ws.accounts), mine = new Map(ws.accounts.map((a) => [a.id, a]));
    return nets.flatMap((n) => { const m = mine.get(own.get(n.id) ?? ""); return m && m.id !== n.id && m.fields.net_type === undefined ? [fillFrom(m, n)] : []; });
  };

  const go = async () => {
    const ctl = new AbortController();
    run.current = ctl;
    setErr("");
    let found = 0, left = todo;
    try {
      if (infra) {
        setBusy("PeeringDB");
        try {
          const got = await registry(ctl.signal);
          if (ctl.signal.aborted) return;
          merge(got); found += got.length;
          const by = new Map(got.map((a) => [a.id, a]));
          left = toLookUp(ws.accounts.map((a) => by.get(a.id) ?? a));
        } catch (e) { if (ctl.signal.aborted) return; setErr(e instanceof TooSoon ? `PeeringDB's hourly limit. ${e.message}` : "PeeringDB: no answer"); }
      }
      if (searches) {
        const ai = marketAi(ws, ctl.signal);
        for (let i = 0; i < left.length; i += SEARCH) {
          setBusy(`${Math.min(i + 1, left.length)} of ${left.length}`);
          const part = left.slice(i, i + SEARCH);
          const ask = async () => applyLookup(part, readJson((await ai.search!(prompt(part))).text), today());
          // Now and then an answer can't be read. It gets one more go.
          const r = (await ask()) ?? (ctl.signal.aborted ? null : await ask());
          if (ctl.signal.aborted) return;
          if (r) { merge(r.accounts); found += r.found; }
        }
      }
    } catch (e) { if (!ctl.signal.aborted) setErr((e as Error).message); }
    finally {
      if (run.current === ctl) { run.current = null; setBusy(""); }
      if (found) note(`Looked up ${found} companies`);
      if (found || !ctl.signal.aborted) toast(`${found} filled in`, found ? "ok" : "info");
    }
  };

  const paste = (t: string) => {
    setAnswer(t); setErr("");
    if (!t.trim()) return;
    const by = new Map(ws.accounts.map((a) => [a.id, a]));
    const r = applyLookup((sent ?? []).flatMap((id) => by.get(id) ?? []), readJson(t), today());
    if (!r) { setErr("No companies in that answer"); return; }
    merge(r.accounts); setAnswer(""); setSent(null);
    note(`AI looked up ${r.found} companies on the web`);
    toast(`${r.found} filled in`);
  };

  if (!todo.length && !busy && !err) return null;
  return (<>
    <TurnOn open={ask} onClose={() => setAsk(false)} hosts={NETWORK_HOSTS}
      onOk={() => { update((w) => ({ ...w, finders: [...new Set([...w.finders, "networks"])] })); note("PeeringDB networks turned on", "decision"); setAsk(false); setTimeout(() => void go(), 0); }} />
    <Card className="mb-6 space-y-3">
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-3">
        <h2 className="font-display font-bold">Look up companies</h2>
        <div className="flex items-center gap-3"><span className="text-xs text-mute tabular-nums">{todo.length} to go</span>{CAN_APOLLO && !busy && <Apollo todo={todo} merge={merge} />}</div>
      </div>
      {(infra || searches) && (busy
        ? <div className="flex items-center gap-3"><ShimmerButton variant="ghost" onClick={() => run.current?.abort()}>Stop</ShimmerButton><span className="inline-flex items-center gap-2 text-sm text-mute tabular-nums" aria-live="polite"><RefreshCw size={14} className="animate-spin" /> {busy}</span></div>
        : <ShimmerButton onClick={() => (infra && !on ? setAsk(true) : void go())}><Globe size={16} /> {searches ? "Look up" : "Check PeeringDB"}</ShimmerButton>)}
      {!busy && batch.length > 0 && <>
        <p className="text-xs text-mute tabular-nums">Web search. Sends {batch.length} company {batch.length === 1 ? "name" : "names"}.</p>
        <ChatApps label="Look up with" prompt={asPlainPrompt(prompt(batch))} onOpen={() => { setSent(batch.map((a) => a.id)); setErr(""); }} />
        {sent && <Textarea value={answer} onChange={(e) => paste(e.target.value)} aria-label="Paste companies" placeholder="Paste answer" className="min-h-16 font-mono text-xs" />}
      </>}
      {err && <p role="alert" className="text-sm text-flesh">{err}</p>}
    </Card>
  </>);
}
