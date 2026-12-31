import { useId } from "react";
import { cn } from "@/lib/utils";

export type Seam = "A" | "B" | "C" | "other";

/** Light top, front (lit to shaded) and side of a bar, per metal. */
const BAR = { A: ["#fbe7a8", "#f0c04a", "#b8821f", "#875a12"], B: ["#fafcfd", "#cfd7dc", "#96a2aa", "#6b7780"], C: ["#f3c6a4", "#cf8656", "#96532d", "#6c391c"] } as const;

/** Three cast bars in the group's metal, or raw ore for the ones nobody sorted yet. */
function OreArt({ tier, className }: { tier: Seam; className?: string }) {
  const id = useId();
  if (tier === "other") return (
    <svg viewBox="0 0 96 48" className={className} aria-hidden>
      <path d="m20 44 4-15 12-9 13 4 6 20Z" fill="#66707f" /><path d="m24 29 12-9 5 9-9 6Z" fill="#9aa5b5" /><path d="m41 29 8-5 6 20H43Z" fill="#4b5462" />
      <path d="m48 44 3-19 13-11 14 9 4 21Z" fill="#747f8f" /><path d="m51 25 13-11 4 11-9 7Z" fill="#acb6c4" /><path d="m68 25 10-2 4 21H70Z" fill="#525c6b" />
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

const SEAMS: { id: Seam; label: string; metal: string }[] = [
  { id: "A", label: "High potential targets", metal: "#f0c04a" }, { id: "B", label: "Contact next", metal: "#cfd7dc" }, { id: "C", label: "Not a fit yet", metal: "#cf8656" }, { id: "other", label: "Other", metal: "#747f8f" },
];

/** The Prospects header: gold, silver, bronze and raw ore. Press one to see who is in it, press again for everyone. */
export function Mine({ counts, tab, onTab }: { counts: Record<Seam, number>; tab: string; onTab: (t: string) => void }) {
  return (
    <div className="mb-6 grid grid-cols-4 gap-2 sm:mb-8 sm:gap-4" role="group" aria-label="Groups">
      {SEAMS.map((s) => {
        const on = tab === s.id;
        return (
          <button key={s.id} type="button" aria-pressed={on} aria-label={`${s.label}, ${s.id === "other" ? "no group" : `group ${s.id}`}: ${counts[s.id]}`} onClick={() => onTab(on ? "all" : s.id)} style={{ borderTopColor: s.metal }}
            className={cn("panel flex min-w-0 flex-col-reverse items-start justify-end gap-2 overflow-hidden rounded-xl border-t-2! px-2.5 py-3 text-left transition-[border-color,opacity] sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-5 sm:py-5", on ? "ring-2 ring-rind" : "hover:border-zinc-600", tab !== "all" && !on && "opacity-65 hover:opacity-100")}>
            <span className="min-w-0"><span className="block font-display text-2xl leading-none font-bold tabular-nums sm:text-3xl">{counts[s.id]}</span><span className="mt-1.5 block text-xs leading-tight text-mute sm:mt-2 sm:text-sm">{s.label}</span></span>
            <OreArt tier={s.id} className="w-10 shrink-0 sm:w-14 lg:w-20" />
          </button>
        );
      })}
    </div>
  );
}
