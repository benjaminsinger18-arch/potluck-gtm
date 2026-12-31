import { useEffect, useMemo, useRef } from "react";
import type { Account } from "@potluck/core";
import { bridgeAlive, bridgeToken } from "@/lib/bridge";
import { hostRun, setRun, useRun } from "@/lib/contact-run";
import { CONTACT_SOURCES, contactHosts, findContacts, reachable, wants } from "@/lib/contacts";
import { allowDuring } from "@/lib/egress";
import { buyerOf } from "@/lib/reach";
import { useWs } from "@/lib/store";
import { toast } from "@/components/watermelon/toast";

const BATCH = 6, /** Looked up by itself each time you open Potluck. A press goes past it. */ AUTO = 500;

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
  const stop = useRef<AbortController | null>(null), stopped = useRef(false), tried = useRef(new Set<string>());

  const run = async (asked: boolean, first?: string) => {
    if (stop.current || demo) return;
    const s = now.current, all = asked ? s.todo : s.todo.filter((a) => !tried.current.has(a.id)).slice(0, Math.max(0, AUTO - tried.current.size));
    const left = first ? [...all.filter((a) => a.id === first), ...all.filter((a) => a.id !== first)] : all;
    if (!left.length) return;
    const ctl = stop.current = new AbortController(); if (asked) stopped.current = false;
    if (asked && !s.on) { update((w) => ({ ...w, sources: [...new Set([...w.sources, ...CONTACT_SOURCES])] })); note("Contact lookup turned on", "decision"); }
    setRun({ done: 0, of: left.length });
    const bridge = await bridgeAlive(bridgeToken()).catch(() => false);
    let found = 0, failed: string | undefined;
    await allowDuring(contactHosts(bridge), async () => {
      for (let i = 0; i < left.length && !ctl.signal.aborted && !failed; i += BATCH) {
        const some = left.slice(i, i + BATCH); some.forEach((a) => tried.current.add(a.id));
        // What you changed while it was looking wins.
        let put = some;
        const show = (got: Account[]) => { const by = new Map(got.map((a) => [a.id, a])), was = put; put = got; update((w) => ({ ...w, accounts: w.accounts.map((a) => { const g = by.get(a.id); return !g ? a : was.includes(a) ? g : { ...g, ...a, fields: { ...g.fields, ...a.fields }, lists: { ...g.lists, ...a.lists } }; }) })); };
        const r = await findContacts(some, ctl.signal, bridge, (a) => buyerOf(now.current.ws, a), show); failed = r.failed; show(r.accounts);
        found += r.accounts.filter(reachable).length;
        setRun({ done: Math.min(i + BATCH, left.length), of: left.length });
      }
    }).catch((e: unknown) => { failed = (e as Error).message; });
    stop.current = null; setRun(null);
    if (asked && !(ctl.signal.aborted && !stopped.current)) toast(failed ? `Stopped: ${failed}` : ctl.signal.aborted ? "Stopped. It keeps what it found." : `Someone to reach at ${found} of ${left.length}`, failed ? "info" : "ok");
  };
  useEffect(() => { hostRun((first) => void run(true, first), () => { stopped.current = true; stop.current?.abort(); }); });
  useEffect(() => () => { stop.current?.abort(); hostRun(null, null); setRun(null); }, []);
  const fresh = todo.filter((a) => !tried.current.has(a.id)).length;
  useEffect(() => { if (on && !demo && fresh && !at && !stopped.current) void run(false); }, [on, demo, fresh, at]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
