import { useEffect, useMemo, useRef, useState } from "react";
import type { Account } from "@potluck/core";
import { bridgeAlive, bridgeToken } from "@/lib/bridge";
import { hostRun, setRun, useRun } from "@/lib/contact-run";
import { CONTACT_SOURCES, contactHosts, findContacts, reachable, wants } from "@/lib/contacts";
import { allowDuring } from "@/lib/egress";
import { buyerOf } from "@/lib/reach";
import { useWs } from "@/lib/store";
import { toast } from "@/components/watermelon/toast";

const BATCH = 5, /** Batches side by side. */ LANES = 3, /** How long to rest when our server has had enough. */ REST = 10 * 60_000, /** Looked up by itself each time you open Potluck. A press goes past it. */ AUTO = 500;

/** Everyone still missing a way in, best group first. */
export function useMissing(): Account[] {
  const { scored } = useWs();
  return useMemo(() => {
    const x = scored.filter((s) => ["A", "B", "C"].includes(s.tier) && wants(s.account)), rank = (s: (typeof x)[number]) => "ABC".indexOf(s.tier) - (s.account.prospect ? 10 : 0);
    return x.sort((a, b) => rank(a) - rank(b) || b.score - a.score).map((s) => s.account);
  }, [scored]);
}

/** Fills in who to reach at every company, in the background. After one yes, new companies are looked up by themselves. */
export function ContactRunner() {
  const { ws, update, note, demo } = useWs(), todo = useMissing(), on = CONTACT_SOURCES.every((id) => ws.sources.includes(id)), at = useRun();
  const now = useRef({ ws, todo, on }); now.current = { ws, todo, on };
  const stop = useRef<AbortController | null>(null), stopped = useRef(false), tried = useRef(new Set<string>()), rest = useRef(0), [woke, wake] = useState(0);

  const run = async (asked: boolean) => {
    if (stop.current || demo) return;
    const s = now.current, left = asked ? s.todo : s.todo.filter((a) => !tried.current.has(a.id)).slice(0, Math.max(0, AUTO - tried.current.size));
    if (!left.length) return;
    const ctl = stop.current = new AbortController(); if (asked) stopped.current = false;
    if (asked && !s.on) { update((w) => ({ ...w, sources: [...new Set([...w.sources, ...CONTACT_SOURCES])] })); note("Contact lookup turned on", "decision"); }
    setRun({ done: 0, of: left.length });
    const bridge = await bridgeAlive(bridgeToken()).catch(() => false);
    let found = 0, done = 0, next = 0, busy = false, failed: string | undefined;
    await allowDuring(contactHosts(bridge), async () => {
      const lane = async () => { while (next < left.length && !ctl.signal.aborted && !failed && !busy) {
        const some = left.slice(next, next += BATCH); some.forEach((a) => tried.current.add(a.id));
        // What you changed while it was looking wins.
        let put = some;
        const show = (got: Account[]) => { const by = new Map(got.map((a) => [a.id, a])), was = put; put = got; update((w) => ({ ...w, accounts: w.accounts.map((a) => { const g = by.get(a.id); return !g ? a : was.includes(a) ? g : { ...g, ...a, fields: { ...g.fields, ...a.fields }, lists: { ...g.lists, ...a.lists } }; }) })); };
        const r = await findContacts(some, ctl.signal, bridge, (a) => buyerOf(now.current.ws, a), show); failed ??= r.failed; show(r.accounts);
        if (r.busy) { busy = true; some.forEach((a) => tried.current.delete(a.id)); return; }
        found += r.accounts.filter(reachable).length;
        done += some.length; setRun({ done, of: left.length });
      } };
      await Promise.all(Array.from({ length: LANES }, lane));
    }).catch((e: unknown) => { failed = (e as Error).message; });
    stop.current = null; setRun(null);
    if (busy) { rest.current = Date.now() + REST; setTimeout(() => wake((n) => n + 1), REST + 100); }
    if (asked && !(ctl.signal.aborted && !stopped.current)) toast(busy ? "Taking a break. It goes on by itself in 10 minutes." : failed ? `Stopped: ${failed}` : ctl.signal.aborted ? "Stopped. It keeps what it found." : `Someone to reach at ${found} of ${left.length}`, failed || busy ? "info" : "ok");
  };
  useEffect(() => { hostRun(() => void run(true), () => { stopped.current = true; stop.current?.abort(); }); });
  useEffect(() => () => { stop.current?.abort(); hostRun(null, null); setRun(null); }, []);
  const fresh = todo.filter((a) => !tried.current.has(a.id)).length;
  useEffect(() => { if (on && !demo && fresh && !at && !stopped.current && Date.now() >= rest.current) void run(false); }, [on, demo, fresh, at, woke]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
