import { useEffect, useState } from "react";
import type { Account } from "@potluck/core";
import { bridgeAlive, bridgeToken } from "./bridge";
import { CONTACT_SOURCES, contactHosts, findContacts, reachable, wasChecked } from "./contacts";
import { allowDuring } from "./egress";
import { buyerOf } from "./reach";
import { useWs } from "./store";
import { canSearch, wantsWeb, webLook } from "./web-lookup";
import { toast } from "@/components/watermelon/toast";

/** Looked up since the app opened, so opening the same company twice doesn't ask twice. */
const tried = new Set<string>();

/** Finds who to reach at one company. Starts by itself once you said yes to the places it asks; `full` says there is nothing left to find. */
export function useLookup(a: Account, full: boolean, /** You pressed call or email: that is asking. */ pressed = false) {
  const { ws, update, demo } = useWs(), buyer = buyerOf(ws, a), key = `${a.id}:${buyer}`, [busy, setBusy] = useState(false);
  const allowed = CONTACT_SOURCES.every((id) => ws.sources.includes(id)), who = String(a.fields.contact ?? "").trim();
  const look = async (asked: boolean, quiet = false) => {
    if (demo) return;
    tried.add(key); setBusy(true);
    // Pressing the button is a yes to every place it names, from then on.
    if (asked && !allowed) update((w) => ({ ...w, sources: [...new Set([...w.sources, ...CONTACT_SOURCES])] }));
    const bridge = await bridgeAlive(bridgeToken()).catch(() => false);
    let was = a;
    const put = (got?: Account) => { if (!got || got === was) return; const old = was; was = got; update((w) => ({
      ...w, accounts: w.accounts.map((x) => (x.id !== a.id ? x : x === old ? got : { ...got, ...x, fields: { ...got.fields, ...x.fields }, lists: { ...got.lists, ...x.lists } })), // what you changed meanwhile wins
      // Written before we knew who it was for.
      drafts: w.drafts.map((d) => { const first = String(got.fields.contact ?? "").replace(/^(?:Dr|Mr|Mrs|Ms)\.? /, "").split(" ")[0]; return d.accountId === a.id && !d.sent && first && !who ? { ...d, body: d.body.replace(/^(Hi|Hello|Hey) there\b/, `$1 ${first}`) } : d; }),
    })); };
    let { accounts: [got], failed } = await allowDuring(contactHosts(bridge), () => findContacts([a], new AbortController().signal, bridge, () => buyer, ([x]) => put(x))).catch((e: unknown) => ({ accounts: [a], failed: (e as Error).message }));
    put(got);
    // Nobody named anywhere: the AI you connected searches the web for them.
    if (!failed && got && !got.fields.contact && canSearch(ws) && wantsWeb(got)) { const w = await webLook(ws, got, new AbortController().signal).catch(() => got); put(w); if (w !== got) got = w; }
    setBusy(false);
    if (asked && !quiet) toast(failed ?? (got && reachable(got) ? "Found someone to reach" : got && wasChecked(got) ? "No contact found" : "Some places didn't answer. Try again later."), !failed && got && reachable(got) ? "ok" : "info");
  };
  useEffect(() => { if ((allowed || pressed) && !full && !tried.has(key)) void look(pressed, true); }, [key, allowed]); // eslint-disable-line react-hooks/exhaustive-deps
  return { busy, buyer, allowed, look: () => void look(true), /** Asking again could still find something. */ canLook: !demo && !full && !(tried.has(key) && !busy && wasChecked(a)) };
}
