import { useEffect, useRef, useState } from "react";
import { UserSearch } from "lucide-react";
import type { Account } from "@potluck/core";
import { bridgeAlive, bridgeToken } from "@/lib/bridge";
import { CONTACT_SOURCES, contactHosts, findContacts, reachable, wants } from "@/lib/contacts";
import { allowDuring } from "@/lib/egress";
import { buyerOf } from "@/lib/reach";
import { useWs } from "@/lib/store";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";
import { toast } from "@/components/watermelon/toast";

const BATCH = 6;

/** Fills in who to reach for a whole list. The first press says what it sends; after that, new companies are looked up by themselves. */
export function FindContacts({ list }: { list: Account[] }) {
  const { ws, update, note, demo } = useWs(), todo = list.filter(wants), on = CONTACT_SOURCES.every((id) => ws.sources.includes(id));
  const [at, setAt] = useState<{ done: number; of: number } | null>(null), stop = useRef<AbortController | null>(null), tried = useRef(new Set<string>());
  useEffect(() => () => stop.current?.abort(), []);

  const run = async (asked: boolean) => {
    if (stop.current || !todo.length) return;
    const ctl = stop.current = new AbortController(), left = asked ? todo : todo.filter((a) => !tried.current.has(a.id));
    if (!on) { update((w) => ({ ...w, sources: [...new Set([...w.sources, ...CONTACT_SOURCES])] })); note("Contact lookup turned on", "decision"); }
    setAt({ done: 0, of: left.length });
    const bridge = await bridgeAlive(bridgeToken()).catch(() => false);
    let found = 0, failed: string | undefined;
    await allowDuring(contactHosts(bridge), async () => {
      for (let i = 0; i < left.length && !ctl.signal.aborted && !failed; i += BATCH) {
        const some = left.slice(i, i + BATCH); some.forEach((a) => tried.current.add(a.id));
        // What you changed while it was looking wins.
        let put = some;
        const show = (now: Account[]) => { const by = new Map(now.map((a) => [a.id, a])), was = put; put = now; update((w) => ({ ...w, accounts: w.accounts.map((a) => { const got = by.get(a.id); return !got ? a : was.includes(a) ? got : { ...got, ...a, fields: { ...got.fields, ...a.fields }, lists: { ...got.lists, ...a.lists } }; }) })); };
        const r = await findContacts(some, ctl.signal, bridge, (a) => buyerOf(ws, a), show); failed = r.failed; show(r.accounts);
        found += r.accounts.filter(reachable).length;
        setAt({ done: Math.min(i + BATCH, left.length), of: left.length });
      }
    }).catch((e: unknown) => { failed = (e as Error).message; });
    const stopped = ctl.signal.aborted; stop.current = null;
    if (stopped && !asked) return;
    setAt(null);
    if (asked) toast(failed ? `Stopped: ${failed}` : stopped ? `Stopped. It keeps what it found.` : `Someone to reach at ${found} of ${left.length}`, failed ? "info" : "ok");
  };
  const fresh = todo.filter((a) => !tried.current.has(a.id)).length;
  // You said yes once, so companies you add later don't need another press.
  useEffect(() => { if (on && !demo && fresh && !at) void run(false); }, [on, demo, fresh, at]); // eslint-disable-line react-hooks/exhaustive-deps

  if (demo || (!at && !todo.length)) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-ink-2/60 px-4 py-3" role="status">
      <UserSearch size={18} className="shrink-0 text-rind" aria-hidden />
      {at ? <p className="min-w-0 flex-1 text-sm font-medium tabular-nums">Finding contacts, {at.done} of {at.of}</p>
        : <p className="min-w-0 flex-1 basis-56 text-sm"><b className="font-semibold">{todo.length === 1 ? "1 company is" : `${todo.length} companies are`} missing a contact.</b> <span className="text-mute">Reads their website, then public registers, Wikidata and the map. They see the company's name, town or web address, never your list.</span></p>}
      {at ? <ShimmerButton size="sm" variant="ghost" onClick={() => stop.current?.abort()}>Stop</ShimmerButton> : <ShimmerButton size="sm" variant="rind" onClick={() => void run(true)}>Find contacts</ShimmerButton>}
    </div>
  );
}
