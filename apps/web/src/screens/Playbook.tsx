import { useState } from "react";
import { ChevronDown, Download, Plus, Wand2, Check, Pencil } from "lucide-react";
import { getPack, playbookMarkdown } from "@potluck/core";
import { icpPrompt } from "@potluck/ai";
import { useWs } from "@/lib/store";
import { runPrompt } from "@/lib/ai";
import { download, sayDay, today, cn } from "@/lib/utils";
import { go } from "@/lib/router";
import { PlanBox } from "@/components/PlanBox";
import { MakersTab } from "@/components/MakersTab";
import { Card, Chip, Input, SectionTitle, Select } from "@/components/ui";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";
import { FluidTabs } from "@/components/watermelon/fluid-tabs";
import { toast } from "@/components/watermelon/toast";

const ICP_LABEL: Record<string, string> = { pain: "Pain", buyer: "Buyer", user: "User", size: "Size", regions: "Regions", triggers: "Signs they're ready", disqualifiers: "Bad fit" };
const labelOf = (k: string) => ICP_LABEL[k] ?? k.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^\w/, (c) => c.toUpperCase());

/** Long text shows a few lines, tap to see all. */
function Clamp({ text, lines = 4 }: { text: string; lines?: number }) {
  const [all, setAll] = useState(false);
  const long = text.length > 280 || text.split("\n").length > lines;
  return (
    <div>
      <div className={cn("whitespace-pre-wrap", !all && long && (lines === 4 ? "line-clamp-4" : "line-clamp-2"))}>{text}</div>
      {long && <button onClick={() => setAll(!all)} className="mt-1 text-xs font-semibold text-rind hover:underline">{all ? "Less" : "More"}</button>}
    </div>
  );
}

function Group({ title, items }: { title: string; items?: string[] }) {
  if (!items?.length) return null;
  return (
    <div>
      <h3 className="mb-2 text-xs font-semibold text-mute">{title}</h3>
      <div className="flex flex-wrap gap-1.5">{items.map((c) => <Chip key={c} className="text-xs">{c}</Chip>)}</div>
    </div>
  );
}

export function Playbook() {
  const { ws, scored, update, note } = useWs();
  const [text, setText] = useState("");
  const [kind, setKind] = useState<"note" | "decision" | "open">("decision");
  const [filter, setFilter] = useState("all");
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState("");
  const pack = getPack(ws.packId);
  const [part, setPart] = useState("plan");

  const sharpen = async () => {
    if (ws.ai.kind === "none" || ws.ai.kind === "copy") { toast("Turn on AI in Settings", "info"); return; }
    setBusy(true); setLive("");
    try {
      const out = await runPrompt(ws, icpPrompt({ answers: { ...ws.icp, product: ws.profile.product, value: ws.profile.valueProp } }), { companies: [ws.profile.company] }, setLive);
      update((w) => ({ ...w, icp: { ...w.icp, summary: out } }));
      note("Target summary updated with AI", "decision");
    } catch (e) { toast((e as Error).message, "err"); }
    finally { setBusy(false); }
  };

  const markDone = (idx: number) => update((w) => ({ ...w, log: w.log.map((l, i) => (i === idx ? { ...l, kind: "decision", text: `Done: ${l.text}` } : l)) }));
  const reopen = (idx: number) => update((w) => ({ ...w, log: w.log.map((l, i) => (i === idx ? { ...l, kind: "open", text: l.text.replace(/^Done: /, "") } : l)) }));
  const icp = Object.entries(ws.icp).filter(([k, v]) => v && k !== "summary");
  const openCount = ws.log.filter((l) => l.kind === "open").length;
  const rows = ws.log.map((l, i) => ({ l, i })).filter(({ l }) => filter === "all" || l.kind === filter).reverse();

  return (
    <div>
      <SectionTitle title="Playbook" doc="playbook"
        right={<ShimmerButton size="sm" variant="ghost" onClick={() => download(`potluck-playbook-${today()}.md`, playbookMarkdown({ title: `${ws.profile.company || "Potluck"} GTM playbook`, icp: ws.icp, scored, log: ws.log }), "text/markdown")}><Download size={14} /> Export</ShimmerButton>} />

      <FluidTabs active={part} onChange={setPart} className="mb-5" tabs={[{ id: "plan", label: "Plan" }, { id: "makers", label: "Decision makers" }]} />
      {part === "makers" ? <MakersTab /> : <>
      <PlanBox start={icp.length ? "have" : "make"} />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="self-start">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold">Target</h2>
            <div className="flex gap-2">
              <ShimmerButton size="sm" variant="ghost" onClick={() => go("onboarding")} aria-label="Edit target"><Pencil size={14} /> Edit</ShimmerButton>
              <ShimmerButton size="sm" onClick={sharpen} disabled={busy}><Wand2 size={14} /> {busy ? "Working" : "Improve with AI"}</ShimmerButton>
            </div>
          </div>
          <dl className="grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-2.5 text-sm">
            <dt className="text-mute">Field</dt><dd className="min-w-0">{pack.name}</dd>
            {icp.map(([k, v]) => (
              <div key={k} className="contents"><dt className="text-mute">{labelOf(k)}</dt><dd className="min-w-0 break-words"><Clamp text={v} lines={2} /></dd></div>
            ))}
          </dl>
          {!icp.length && <button onClick={() => go("onboarding")} className="mt-3 text-sm font-semibold text-rind hover:underline">Describe your buyer</button>}
          {(busy || ws.icp.summary) && (
            <div className="mt-4 rounded-xl border border-rind/30 bg-rind/5 p-4 text-sm">
              {busy ? <div className="whitespace-pre-wrap">{live || "Thinking…"}</div> : <Clamp text={ws.icp.summary!} />}
            </div>
          )}
        </Card>

        <Card>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold">Log</h2>
            <FluidTabs active={filter} onChange={setFilter} className="text-xs"
              tabs={[{ id: "all", label: "All" }, { id: "open", label: `To do ${openCount}` }, { id: "decision", label: "Decisions" }]} />
          </div>
          <form className="mb-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { note(text.trim(), kind); setText(""); } }}>
            <Select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className="w-auto shrink-0 py-2" aria-label="Type">
              <option value="decision">Decision</option><option value="open">To do</option><option value="note">Note</option>
            </Select>
            <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Add to log" aria-label="Log entry" className="min-w-0 py-2" />
            <ShimmerButton type="submit" size="sm" disabled={!text.trim()} aria-label="Add"><Plus size={16} /></ShimmerButton>
          </form>
          <ul className="max-h-[460px] space-y-2 overflow-y-auto text-sm">
            {rows.map(({ l, i }) => (
              <li key={i} className="flex gap-3">
                <span className="w-14 shrink-0 text-xs leading-5 text-mute tabular-nums" title={l.at}>{sayDay(l.at.slice(0, 10))}</span>
                {l.kind === "open" && (
                  <button onClick={() => markDone(i)} className="tap-icon group grid h-4 w-4 shrink-0 translate-y-0.5 place-items-center rounded border border-peach hover:bg-peach/15" aria-label={`Mark done: ${l.text}`}>
                    <Check size={10} className="opacity-0 group-hover:opacity-100" />
                  </button>
                )}
                {l.kind === "decision" && l.text.startsWith("Done: ") && (
                  <button onClick={() => reopen(i)} title="Not done yet" className="tap-icon grid h-4 w-4 shrink-0 translate-y-0.5 place-items-center rounded border border-rind bg-rind/15 text-rind" aria-label={`Reopen: ${l.text.slice(6)}`}><Check size={10} /></button>
                )}
                <span className={cn("min-w-0 break-words", l.kind === "weight" && "text-mute", l.kind === "decision" && "text-zinc-100", l.kind === "note" && "text-zinc-400", l.kind === "open" && "font-semibold text-peach")}>{l.text}</span>
              </li>
            ))}
            {!rows.length && <li className="py-6 text-center text-mute">{filter === "open" ? "Nothing to do" : "Nothing logged yet"}</li>}
          </ul>
        </Card>
      </div>

      {(!!pack.channels?.length || !!pack.personas?.length || !!pack.compliance?.length || !!pack.look?.length) && (
        <Card className="mt-6">
          <h2 className="mb-4 font-display text-lg font-bold">{pack.name}</h2>
          <div className="grid gap-5 md:grid-cols-3">
            <Group title="Reach them" items={pack.channels} />
            <Group title="Talk to" items={pack.personas} />
            {!!pack.compliance?.length && (
              <div>
                <h3 className="mb-2 text-xs font-semibold text-mute">Rules</h3>
                <ul className="space-y-1 text-sm text-zinc-300">{pack.compliance.map((c) => <li key={c} className="flex gap-2"><span className="text-rind">✓</span>{c}</li>)}</ul>
              </div>
            )}
          </div>
          {!!pack.look?.length && (
            <details className="group mt-5 border-t border-line pt-4">
              <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold">
                Free data sources <Chip>{pack.look.length}</Chip>
                <ChevronDown size={16} className="ml-auto text-mute transition-transform group-open:rotate-180" />
              </summary>
              <ul className="mt-2 divide-y divide-line text-sm">
                {pack.look.map((l) => (
                  <li key={l.source} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2">
                    <span className="font-semibold">{l.source}</span>
                    <span className="min-w-0 text-zinc-400">{l.what}</span>
                    <span className="ml-auto flex gap-1.5">
                      <Chip>{l.auth === "none" ? "free" : "free key"}</Chip>
                      <Chip>{l.browser ? "browser" : "helper app"}</Chip>
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </Card>
      )}
      </>}
    </div>
  );
}
