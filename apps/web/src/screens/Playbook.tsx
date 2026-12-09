import { useState } from "react";
import { BookOpen, Download, Plus, Wand2, Check } from "lucide-react";
import { getPack, playbookMarkdown } from "@potluck/core";
import { icpPrompt } from "@potluck/ai";
import { useWs } from "@/lib/store";
import { runPrompt } from "@/lib/ai";
import { download, today, cn } from "@/lib/utils";
import { go } from "@/lib/router";
import { Card, Chip, Input, SectionTitle } from "@/components/ui";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";
import { toast } from "@/components/watermelon/toast";

export function Playbook() {
  const { ws, scored, update, note } = useWs();
  const [text, setText] = useState("");
  const [kind, setKind] = useState<"note" | "decision" | "open">("decision");
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState("");

  const sharpen = async () => {
    if (ws.ai.kind === "none" || ws.ai.kind === "copy") { toast("Turn on an AI provider in Settings to sharpen the ICP.", "info"); return; }
    setBusy(true); setLive("");
    try {
      const out = await runPrompt(ws, icpPrompt({ answers: { ...ws.icp, product: ws.profile.product, value: ws.profile.valueProp } }), { companies: [ws.profile.company] }, setLive);
      update((w) => ({ ...w, icp: { ...w.icp, summary: out } }));
      note("ICP summary refreshed with AI", "decision");
    } catch (e) { toast((e as Error).message, "err"); }
    finally { setBusy(false); }
  };

  const toggleOpen = (idx: number) => update((w) => ({ ...w, log: w.log.map((l, i) => (i === idx ? { ...l, kind: "decision", text: `Done: ${l.text}` } : l)) }));

  return (
    <div>
      <SectionTitle title="Playbook" sub="Your ICP, every decision with its date, and open items. Export it as Markdown for Obsidian or Notion."
        right={<ShimmerButton variant="ghost" onClick={() => download(`potluck-playbook-${today()}.md`, playbookMarkdown({ title: `${ws.profile.company || "Potluck"} GTM playbook`, icp: ws.icp, scored, log: ws.log }), "text/markdown")}><Download size={16} /> Markdown</ShimmerButton>} />
      {(() => {
        const p = getPack(ws.packId);
        if (!p.channels?.length && !p.look?.length) return null;
        return (
          <Card className="mb-6">
            <h2 className="mb-4 font-display text-lg font-bold">{p.emoji} How {p.name.toLowerCase()} deals happen</h2>
            <div className="grid gap-6 md:grid-cols-3">
              <div><h3 className="mb-2 text-sm font-semibold">Where to reach them</h3><ul className="space-y-1 text-sm text-zinc-300">{p.channels?.map((c) => <li key={c}>{c}</li>)}</ul></div>
              <div><h3 className="mb-2 text-sm font-semibold">Who to talk to</h3><ul className="space-y-1 text-sm text-zinc-300">{p.personas?.map((c) => <li key={c}>{c}</li>)}</ul></div>
              <div><h3 className="mb-2 text-sm font-semibold">Rules to follow</h3><ul className="space-y-1 text-sm text-zinc-300">{p.compliance?.map((c) => <li key={c}>{c}</li>)}</ul></div>
            </div>
            {!!p.look?.length && (
              <div className="mt-6">
                <h3 className="mb-2 text-sm font-semibold">Free data to look up</h3>
                <ul className="divide-y divide-line text-sm">
                  {p.look.map((l) => (
                    <li key={l.source} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2">
                      <span className="font-semibold">{l.source}</span>
                      <span className="text-zinc-300">{l.what}</span>
                      <span className="ml-auto flex gap-1.5">
                        <Chip>{l.auth === "none" ? "no key" : "free key"}</Chip>
                        <Chip>{l.browser ? "in browser" : "needs CLI"}</Chip>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Card>
        );
      })()}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-display text-lg font-bold"><BookOpen size={18} className="text-grape" /> ICP</h2>
            <div className="flex gap-2">
              <ShimmerButton size="sm" variant="ghost" onClick={() => go("onboarding")}>Edit</ShimmerButton>
              <ShimmerButton size="sm" onClick={sharpen} disabled={busy}><Wand2 size={14} /> Sharpen</ShimmerButton>
            </div>
          </div>
          <dl className="space-y-2 text-sm">
            <div><dt className="text-mute">Playbook</dt><dd>{getPack(ws.packId).emoji} {getPack(ws.packId).name}</dd></div>
            {Object.entries(ws.icp).filter(([k, v]) => v && k !== "summary").map(([k, v]) => <div key={k}><dt className="text-mute capitalize">{k}</dt><dd>{v}</dd></div>)}
          </dl>
          {(busy || ws.icp.summary) && <div className="mt-4 rounded-xl border border-grape/30 bg-grape/5 p-4 text-sm whitespace-pre-wrap">{busy ? live || "Thinking…" : ws.icp.summary}</div>}
        </Card>
        <Card>
          <h2 className="mb-3 font-display text-lg font-bold">Log</h2>
          <form className="mb-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { note(text.trim(), kind); setText(""); } }}>
            <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className="rounded-xl border border-line bg-ink/70 px-2 text-sm" aria-label="Kind">
              <option value="decision">Decision</option><option value="open">Open item</option><option value="note">Note</option>
            </select>
            <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="We're skipping agencies this quarter because…" />
            <ShimmerButton type="submit" size="sm" variant="ghost" aria-label="Add"><Plus size={16} /></ShimmerButton>
          </form>
          <ul className="max-h-[460px] space-y-2 overflow-y-auto text-sm">
            {ws.log.map((l, i) => ({ l, i })).reverse().map(({ l, i }) => (
              <li key={i} className="flex gap-3">
                <span className="w-20 shrink-0 font-mono text-xs text-mute">{l.at}</span>
                {l.kind === "open" ? <button onClick={() => toggleOpen(i)} className="grid h-4 w-4 shrink-0 translate-y-0.5 place-items-center rounded border border-peach" aria-label="Mark done"><Check size={10} className="opacity-0 hover:opacity-100" /></button> : null}
                <span className={cn(l.kind === "weight" && "text-flesh-2", l.kind === "decision" && "text-zinc-100", l.kind === "note" && "text-zinc-400", l.kind === "open" && "text-peach")}>{l.text}</span>
              </li>
            ))}
            {!ws.log.length && <li className="text-mute">Nothing logged yet.</li>}
          </ul>
        </Card>
      </div>
    </div>
  );
}
