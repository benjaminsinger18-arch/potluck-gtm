import { useEffect, useMemo, useRef, useState } from "react";
import { RefreshCw, Undo2, Wand2 } from "lucide-react";
import { asPlainPrompt, readJson, rulesPrompt } from "@potluck/ai";
import { getPack, readRules, ruleFields, scoreAll, shield, unshield, withRules, type ScoringConfig } from "@potluck/core";
import { runPrompt } from "@/lib/ai";
import { aiReady } from "@/lib/marketAi";
import { useWs } from "@/lib/store";
import { Card, Textarea } from "@/components/ui";
import { ChatApps } from "@/components/ChatApps";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";
import { toast } from "@/components/watermelon/toast";

const BAD = "No rules in that answer";

/** Say what a good customer looks like; an AI writes the rules. Uses the AI from Settings, or any chat app. */
export function AiRules({ config, onRules }: { config: ScoringConfig; onRules: (c: ScoringConfig) => void }) {
  const { ws, note } = useWs();
  const [want, setWant] = useState(ws.ask.rank ?? "");
  const [answer, setAnswer] = useState("");
  const [sent, setSent] = useState<Record<string, string> | null>(null); // hidden values in the prompt that went out
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [before, setBefore] = useState<ScoringConfig | null>(null);
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);

  const fields = useMemo(() => {
    const pack = getPack(ws.packId);
    const mine = new Set(scoreAll(ws.accounts, pack.scoring, { customers: ws.customers }).filter((s) => s.tier === "CUSTOMER").map((s) => s.account.id));
    return ruleFields(ws.accounts, pack, mine);
  }, [ws.accounts, ws.customers, ws.packId]);
  const pack = useMemo(() => {
    const { summary: _, ...icp } = ws.icp;
    return rulesPrompt({
      want, fields, seller: { product: ws.profile.product, value: ws.profile.valueProp, ...icp },
      current: config.rules.filter((r) => r.enabled !== false).map(({ label, field, op, value, points }) => ({ label, field, op, value, points })),
    });
  }, [want, fields, ws.profile, ws.icp, config.rules]);
  const ctx = useMemo(() => ({ companies: [ws.profile.company], names: [ws.profile.senderName] }), [ws.profile]);
  const handoff = useMemo(() => {
    const plain = asPlainPrompt(pack);
    return ws.piiShield ? shield(plain, ctx) : { text: plain, map: {} };
  }, [pack, ctx, ws.piiShield]);

  const use = (text: string) => {
    const rules = readRules(readJson(text), fields, config.rules);
    if (!rules) return false;
    setBefore(config); setErr(""); setAnswer(""); setSent(null);
    onRules(withRules(config, rules, ws.accounts));
    note(`AI wrote ${rules.length} ranking rules${want.trim() ? `: ${want.trim().slice(0, 80)}` : ""}`, "decision");
    toast(`${rules.length} rules`);
    return true;
  };

  const make = async () => {
    setBusy(true); setErr("");
    try {
      const out = await runPrompt(ws, pack, ctx);
      if (live.current && !use(out)) setErr("No usable rules came back. Try again.");
    } catch (e) { if (live.current) setErr((e as Error).message); }
    finally { if (live.current) setBusy(false); }
  };

  const paste = (t: string) => {
    setAnswer(t);
    setErr(!t.trim() || use(unshield(t, sent ?? {})) ? "" : BAD);
  };

  const ready = aiReady(ws);
  return (
    <Card className="mb-6 space-y-3">
      <div className="flex min-h-9 items-center justify-between gap-3">
        <h2 className="font-display font-bold">Make rules with AI</h2>
        {before && <ShimmerButton size="sm" variant="ghost" onClick={() => { onRules(before); setBefore(null); toast("Undone", "info"); }}><Undo2 size={14} /> Undo</ShimmerButton>}
      </div>
      <Textarea value={want} onChange={(e) => setWant(e.target.value)} disabled={busy} aria-label="What makes a good customer" placeholder="What makes a good customer?" className="min-h-16" />
      {ready && <ShimmerButton onClick={() => void make()} disabled={busy}>{busy ? <RefreshCw size={16} className="animate-spin" /> : <Wand2 size={16} />} {busy ? "Writing" : "Make rules"}</ShimmerButton>}
      <ChatApps prompt={handoff.text} onOpen={() => { setSent(handoff.map); setErr(""); }} />
      {sent && <Textarea value={answer} onChange={(e) => paste(e.target.value)} aria-label="Paste answer" placeholder="Paste answer" className="min-h-16 font-mono text-xs" />}
      {err && <p role="alert" className="text-sm text-flesh">{err}</p>}
    </Card>
  );
}
