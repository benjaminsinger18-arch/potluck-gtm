import { useId } from "react";
import { cn } from "@/lib/utils";

export type Seam = "A" | "B" | "C" | "other";

/** Light top, front (lit to shaded) and side of a bar, per metal. */
const BAR = { A: ["#f7e0a0", "#e3b04b", "#b27d24", "#8a5d17"], B: ["#f4f7f7", "#c6cfd1", "#939fa3", "#6d797d"], C: ["#f0c2a2", "#c98058", "#94532f", "#6e3a1f"] } as const;

/** Three cast bars in the group's metal, or raw ore for the ones nobody sorted yet. */
export function OreArt({ tier, className }: { tier: Seam; className?: string }) {
  const id = useId();
  if (tier === "other") return (
    <svg viewBox="0 0 96 48" className={className} aria-hidden>
      <path d="m20 44 4-15 12-9 13 4 6 20Z" fill="#6f7a75" /><path d="m24 29 12-9 5 9-9 6Z" fill="#a4aeaa" /><path d="m41 29 8-5 6 20H43Z" fill="#525c58" />
      <path d="m48 44 3-19 13-11 14 9 4 21Z" fill="#7d8883" /><path d="m51 25 13-11 4 11-9 7Z" fill="#b6bfbc" /><path d="m68 25 10-2 4 21H70Z" fill="#59635f" />
    </svg>
  );
  const [top, lit, front, side] = BAR[tier];
  return (
    <svg viewBox="0 0 96 48" className={className} aria-hidden>
      <defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={lit} /><stop offset="1" stopColor={front} /></linearGradient></defs>
      {[[8, 26], [46, 26], [27, 9]].map(([x, y]) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <path d="M0 18 5 6h25l5 12Z" fill={`url(#${id})`} /><path d="M5 6 11 0h23l-4 6Z" fill={top} /><path d="M30 6 34 0l7 11-6 7Z" fill={side} />
          <path d="M11 11h13l1 3.500H10Z" fill="none" stroke={side} strokeOpacity=".55" strokeWidth=".8" />
        </g>
      ))}
    </svg>
  );
}

const SEAMS: { id: Seam; label: string }[] = [{ id: "A", label: "High potential targets" }, { id: "B", label: "Contact next" }, { id: "C", label: "Not a fit yet" }, { id: "other", label: "Other" }];

/** The Prospects header: one stack of metal per group. Press one to see what is in it, press again for everything. */
export function Mine({ counts, tab, onTab }: { counts: Record<Seam, number>; tab: string; onTab: (t: string) => void }) {
  return (
    <div className="mine relative isolate mb-6 overflow-hidden rounded-2xl bg-(--rock)">
      {/* Layers in the rock, drawn like a survey map. */}
      <svg className="absolute inset-0 -z-10 h-full w-full" viewBox="0 0 1200 160" preserveAspectRatio="none" aria-hidden>
        <g fill="none" stroke="#d3a144" strokeWidth="1" vectorEffect="non-scaling-stroke">
          {Array.from({ length: 9 }, (_, i) => { const y = 6 + i * 20; return <path key={i} opacity={0.2 - i * 0.012} d={`M0 ${y + 14}C160 ${y - 12} 300 ${y + 34} 470 ${y + 10}S770 ${y - 14} 910 ${y + 12}s210 ${22 - i * 3} 290 -6`} />; })}
        </g>
      </svg>
      <div className="grid grid-cols-2 sm:grid-cols-4" role="group" aria-label="Groups">
        {SEAMS.map((s, i) => {
          const on = tab === s.id;
          return (
            <button key={s.id} type="button" aria-pressed={on} aria-label={`${s.label}, ${s.id === "other" ? "no group" : `group ${s.id}`}: ${counts[s.id]}`} onClick={() => onTab(on ? "all" : s.id)}
              className={cn("relative flex min-w-0 items-center justify-between gap-3 px-4 py-4 text-left text-white transition-colors outline-none hover:bg-white/5 focus-visible:ring-2 focus-visible:ring-[#e3b04b] focus-visible:ring-inset sm:px-5 sm:py-5",
                i % 2 && "border-l border-white/10", i === 2 && "sm:border-l sm:border-white/10", i > 1 && "border-t border-white/10 sm:border-t-0", on && "bg-white/8", tab !== "all" && !on && "opacity-60 hover:opacity-100")}>
              <span className="min-w-0"><span className="block font-display text-3xl leading-none font-bold tabular-nums">{counts[s.id]}</span><span className="mt-1.5 block text-sm leading-tight text-[#e9d9b4]">{s.label}</span></span>
              <OreArt tier={s.id} className="w-16 shrink-0 sm:w-14 lg:w-20" />
              {on && <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#e3b04b]" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
