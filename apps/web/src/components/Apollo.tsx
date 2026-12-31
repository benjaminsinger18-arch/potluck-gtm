import { useEffect, useRef, useState } from "react";
import { ExternalLink } from "lucide-react";
import { APOLLO_ASKED, apolloDetails, applyApollo, type Account } from "@potluck/core";
import { withFeature } from "@/lib/egress";
import { useWs } from "@/lib/store";
import { today } from "@/lib/utils";
import { Field, KeyInput, Modal, Select } from "@/components/ui";
import { Logo } from "@/components/Logo";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";
import { toast } from "@/components/watermelon/toast";

const BATCH = 10, SIZES = [10, 25, 50, 100];

/** Looks companies up in Apollo with the user's own key. Uses credits, so it runs only for the number picked here. */
export function Apollo({ todo, merge }: { todo: Account[]; merge: (a: Account[]) => void }) {
  const { ws, update, note } = useWs();
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState(ws.apolloKey ?? "");
  const [pick, setPick] = useState(10);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const run = useRef<AbortController | null>(null);
  useEffect(() => () => run.current?.abort(), []);
  const left = todo.filter((a) => !a.fields[APOLLO_ASKED]);
  const sizes = [...SIZES.filter((n) => n < left.length), left.length], n = Math.min(pick, left.length);

  const go = async () => {
    const ctl = new AbortController(), list = left.slice(0, n), k = key.trim();
    run.current = ctl;
    setErr("");
    let found = 0;
    try {
      for (let i = 0; i < list.length; i += BATCH) {
        setBusy(`${i} of ${list.length}`);
        const part = list.slice(i, i + BATCH);
        const r = await withFeature("Apollo", () => fetch("/api/apollo", { method: "POST", signal: ctl.signal, headers: { "content-type": "application/json", "x-apollo-key": k }, body: JSON.stringify({ details: apolloDetails(part) }) }));
        const j = (await r.json().catch(() => ({}))) as { organizations?: unknown[]; error?: string };
        if (!r.ok) throw new Error(j.error ?? "Apollo didn't answer");
        if (!i) update((w) => ({ ...w, apolloKey: k })); // it works: keep it
        const got = applyApollo(part, j.organizations ?? [], today());
        merge(got.accounts); found += got.found;
      }
      setOpen(false);
    } catch (e) { if (!ctl.signal.aborted) setErr((e as Error).message); }
    finally {
      run.current = null; setBusy("");
      if (found) note(`Apollo filled in ${found} companies`);
      if (found || !ctl.signal.aborted) toast(`${found} filled in`, found ? "ok" : "info");
    }
  };

  if (!left.length && !open) return null;
  return (<>
    <ShimmerButton variant="ghost" onClick={() => { setErr(""); setOpen(true); }}><Logo id="apollo" /> <span className="max-sm:sr-only">Apollo</span></ShimmerButton>
    <Modal open={open} onClose={() => { run.current?.abort(); setOpen(false); }} title="Apollo">
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (!busy) void go(); }}>
        <Field label={<span className="flex items-center justify-between gap-3">API key <a href="https://app.apollo.io/#/settings/integrations/api" target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-xs text-rind hover:underline">Get a key <ExternalLink size={12} /></a></span>}>{(id) => <KeyInput id={id} value={key} disabled={!!busy} onChange={(e) => setKey(e.target.value)} />}</Field>
        <Field label="Companies">{(id) => <Select id={id} value={n} disabled={!!busy} onChange={(e) => setPick(Number(e.target.value))}>{sizes.map((x) => <option key={x} value={x}>{x}</option>)}</Select>}</Field>
        {err && <p role="alert" className="text-sm text-flesh">{err}</p>}
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm text-mute tabular-nums" aria-live="polite">{busy || `Up to ${n} credits`}</span>
          {busy ? <ShimmerButton type="button" variant="ghost" onClick={() => run.current?.abort()}>Stop</ShimmerButton> : <ShimmerButton type="submit" disabled={!key.trim() || !n}>Look up {n}</ShimmerButton>}
        </div>
      </form>
    </Modal>
  </>);
}
