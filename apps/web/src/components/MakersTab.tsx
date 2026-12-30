import { useMemo, useState } from "react";
import { RotateCcw, Wand2 } from "lucide-react";
import { KINDS, SIZES, guessMaker, isProspect, kindLabel, kindOf, makersPrompt, readMakers, sizeOf, type Kind, type Size } from "@potluck/core";
import { runPrompt } from "@/lib/ai";
import { buyerOf, makerInput } from "@/lib/reach";
import { useWs } from "@/lib/store";
import { cn, plural } from "@/lib/utils";
import { Card, Input } from "./ui";
import { ShimmerButton } from "./watermelon/shimmer-button";
import { toast } from "./watermelon/toast";

/** Who decides, by kind of company and size. Filled in with a good guess, and every box can be changed. */
export function MakersTab() {
  const { ws, scored, update, note } = useWs(), [all, setAll] = useState(false), [busy, setBusy] = useState(false), by = makerInput(ws);
  const mine = useMemo(() => { const m = new Map<Kind, { n: number; eg?: (typeof scored)[number]; sizes: Set<Size> }>(); for (const s of scored.filter((x) => isProspect(x))) { const k = kindOf(s.account), c = m.get(k) ?? { n: 0, sizes: new Set<Size>() }; c.n++; c.eg ??= s; const z = sizeOf(s.account); if (z) c.sizes.add(z); m.set(k, c); } return m; }, [scored]);
  const kinds = [...KINDS.map((k) => k.id), "other" as const], here = kinds.filter((k) => mine.has(k) || ws.makers[k]).sort((a, b) => (mine.get(b)?.n ?? 0) - (mine.get(a)?.n ?? 0)), rest = kinds.filter((k) => !here.includes(k)), shown = all || !here.length ? [...here, ...rest] : here;
  const set = (k: Kind, z: Size, v: string) => update((w) => { const row = { ...w.makers[k], [z]: v }; if (!v.trim() || v.trim() === guessMaker(k, z, by)) delete row[z]; const makers = { ...w.makers, [k]: row }; if (!Object.keys(row).length) delete makers[k]; return { ...w, makers }; });
  const guess = async () => {
    if (ws.ai.kind === "none" || ws.ai.kind === "copy") { toast("Turn on AI in Settings", "info"); return; }
    setBusy(true);
    try {
      const p = makersPrompt(by.sells ?? "", by.buyer ?? "", shown), got = readMakers(await runPrompt(ws, { system: p.system, messages: [{ role: "user", content: p.user }] }, { companies: [ws.profile.company] }, () => {})), before = ws.makers;
      if (!Object.keys(got).length) throw new Error("The AI's answer had no titles in it. Try again.");
      // What you typed yourself stays.
      update((w) => ({ ...w, makers: Object.fromEntries(kinds.flatMap((k) => { const row = { ...got[k], ...w.makers[k] }; return Object.keys(row).length ? [[k, row]] : []; })) }));
      note("Decision makers filled in with AI", "decision"); toast("Decision makers filled in", "ok", () => update((w) => ({ ...w, makers: before })));
    } catch (e) { toast((e as Error).message, "err"); }
    finally { setBusy(false); }
  };
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-2xl"><h2 className="font-display text-lg font-bold">Decision makers</h2><p className="mt-1 text-sm text-mute">The person Potluck looks for at each company. A founder decides in a small one, the head of a team in a big one. Type over any title to change it.</p></div>
        <ShimmerButton size="sm" onClick={() => void guess()} disabled={busy}><Wand2 size={14} /> {busy ? "Working" : "Fill in with AI"}</ShimmerButton>
      </div>
      <div className="mt-5 hidden grid-cols-[minmax(0,1.2fr)_repeat(3,minmax(0,1fr))] gap-3 border-b border-line pb-2 text-xs text-mute md:grid"><span>Kind of company</span>{SIZES.map((s) => <span key={s.id}><span className="font-semibold text-zinc-200">{s.label}</span><span className="block">{s.hint}</span></span>)}</div>
      <ul>
        {shown.map((k) => {
          const has = mine.get(k), eg = has?.eg?.account;
          return (
            <li key={k} className="grid gap-3 border-b border-line py-4 last:border-0 md:grid-cols-[minmax(0,1.2fr)_repeat(3,minmax(0,1fr))] md:items-center">
              <div className="min-w-0"><div className="flex items-center gap-2 font-semibold">{kindLabel(k)}{ws.makers[k] && <button type="button" onClick={() => update((w) => { const makers = { ...w.makers }; delete makers[k]; return { ...w, makers }; })} title="Back to the guess" aria-label={`Back to the guess for ${kindLabel(k)}`} className="tap-icon text-mute hover:text-rind"><RotateCcw size={14} /></button>}</div>
                {has && eg && <div className="truncate text-xs text-mute" title={`${eg.name}: ${buyerOf(ws, eg)}`}>{plural(has.n, "company", "companies")} on your list. {eg.name}: {buyerOf(ws, eg)}</div>}</div>
              {SIZES.map((z) => { const own = ws.makers[k]?.[z.id], g = guessMaker(k, z.id, by); return (
                <label key={z.id} className="min-w-0 text-xs text-mute"><span className="mb-1 block md:hidden">{z.label}, {z.hint.toLowerCase()}</span>
                  <Input key={own ?? g} defaultValue={own ?? g} aria-label={`${kindLabel(k)}, ${z.label.toLowerCase()}`} maxLength={60} onBlur={(e) => set(k, z.id, e.target.value)} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} className={cn("py-2 text-sm", own && "border-rind/60 font-semibold")} /></label>
              ); })}
            </li>
          );
        })}
      </ul>
      {here.length > 0 && rest.length > 0 && <button type="button" onClick={() => setAll(!all)} className="tap mt-3 text-sm font-semibold text-rind hover:underline">{all ? "Only the kinds on your list" : `Show ${rest.length} more kinds of company`}</button>}
    </Card>
  );
}
