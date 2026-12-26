import { useId, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export type Seam = "A" | "B" | "C" | "other";

const WHEEL = (x: number) => <g className="cart-wheel" style={{ transformOrigin: `${x}px 62px` }}><circle cx={x} cy="62" r="7" fill="#2b2f33" /><circle cx={x} cy="62" r="4.4" fill="#6d757c" /><path d={`M${x - 4} 62h8M${x} 58v8`} stroke="#2b2f33" strokeWidth="1.6" /></g>;

/** What is in the cart: heaped gold nuggets, stacked silver bars, copper-veined ore, or plain rock nobody has checked. */
const LOAD: Record<Seam, ReactNode> = {
  A: <>
    <path d="M18 38 26 25l12-6 11-8 13 5 10 10 8 12Z" fill="#c98a10" />
    <path d="M20 37l7-11 10-2 5 7-3 7Z" fill="#f3bd32" /><path d="M27 26l10-2 1 6-8 2Z" fill="#ffe28a" />
    <path d="M37 24l11-12 13 4 2 12-12 7-11-3Z" fill="#ffcf4a" /><path d="M40 23l9-10 6 2-3 9-8 3Z" fill="#fff0b3" />
    <path d="M58 37l2-11 11-1 8 12Z" fill="#f0b429" /><path d="M61 27l9-1 2 5-9 2Z" fill="#ffe28a" />
    <path d="M44 37l6-6 9 1 3 6Z" fill="#e2a01c" />
    <path d="m74 8 1.6 4.4L80 14l-4.4 1.6L74 20l-1.6-4.4L68 14l4.4-1.6ZM28 10l1 2.9 2.9 1-2.9 1L28 18l-1-3.1-2.9-1 2.9-1Z" fill="#fff6cf" />
  </>,
  B: <>
    {[[17, 26], [49, 26], [33, 13]].map(([x, y]) => <g key={`${x}${y}`} transform={`translate(${x} ${y})`}><path d="M5 0h20l5 12H0Z" fill="#aebcc0" /><path d="M5 0h20l1.6 4H3.400Z" fill="#f1f6f7" /><path d="M0 12 5 0l2 0-4 12Z" fill="#d6dfe1" /><path d="M10 7h10" stroke="#7f8f94" strokeWidth="1.6" strokeLinecap="round" /></g>)}
  </>,
  C: <>
    <path d="M17 38 21 24l13-11 17 1 16 5 12 19Z" fill="#6a4b3a" /><path d="M21 24l13-11 8 9-9 9Z" fill="#87604a" /><path d="M51 14l16 5 5 9-14 2-8-8Z" fill="#7b5743" />
    <path d="M27 38l5-9 8-1 3-8 7-4M58 38l1-8 9-3M40 28l9 5 2 5" fill="none" stroke="#e8894a" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
    <path d="m45 19 4-10 5 9-3 5ZM64 27l5-8 4 9-4 4Z" fill="#f2a267" /><path d="m49 9 5 9-4 1ZM69 19l4 9-4 0Z" fill="#c9672c" />
  </>,
  other: <>
    <path d="M17 38c-1-9 5-15 13-15s13 6 13 15Z" fill="#7d8583" /><path d="M21 31c1-4 4-6 8-6" stroke="#a9b1af" strokeWidth="2.6" fill="none" strokeLinecap="round" />
    <path d="M38 38c-1-14 7-22 18-21 9 1 14 9 13 21Z" fill="#949c99" /><path d="M44 27c2-5 5-7 10-7" stroke="#bfc6c3" strokeWidth="2.6" fill="none" strokeLinecap="round" />
    <path d="M62 38c0-7 4-11 9-10s9 5 9 10Z" fill="#6c7472" />
    <path d="M56 24.500c0-2 1.5-3.2 3.3-3.2 2 0 3.3 1.2 3.3 2.9 0 2.4-3.1 2.5-3.1 5" stroke="#3c4341" strokeWidth="2" fill="none" strokeLinecap="round" /><circle cx="59.5" cy="33" r="1.3" fill="#3c4341" />
  </>,
};

export function OreArt({ tier, className }: { tier: Seam; className?: string }) {
  return (
    <svg viewBox="0 0 96 72" className={className} aria-hidden>
      {LOAD[tier]}
      <path d="M10 36h76l-7 22H17Z" fill="#8a5a2e" /><path d="M12.5 43h71M15 50h66" stroke="#6b4220" strokeWidth="1.8" /><path d="M8 34.500h80v4.500H8Z" fill="#a8743f" /><path d="M22 39l4 19M74 39l-4 19" stroke="#4d565c" strokeWidth="3.2" />
      {WHEEL(30)}{WHEEL(66)}
    </svg>
  );
}

const SEAMS: { id: Seam; label: string }[] = [{ id: "A", label: "Gold" }, { id: "B", label: "Silver" }, { id: "C", label: "Copper" }, { id: "other", label: "Unsorted" }];

/** The Prospects header: a mine with one cart per group. Press a cart to see what is in it, press again for everything. */
export function Mine({ counts, tab, onTab }: { counts: Record<Seam, number>; tab: string; onTab: (t: string) => void }) {
  const id = useId();
  return (
    <div className="mine lamp relative isolate mb-6 overflow-hidden rounded-2xl">
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 1200 210" preserveAspectRatio="xMidYMid slice" aria-hidden>
        <defs><radialGradient id={`${id}l`}><stop offset="0" stopColor="#ffd873" stopOpacity=".55" /><stop offset="1" stopColor="#ffd873" stopOpacity="0" /></radialGradient></defs>
        <rect width="1200" height="210" fill="#2a1c12" />
        <path d="M0 0h1200v26l-90 10-120-12-150 16-170-14-160 12-150-14-130 14L110 24 0 36Z" fill="#4a3220" />
        <path d="M0 74l180-14 210 16 260-12 240 16 310-14v36l-280 10-260-14-250 12-220-12L0 108Z" fill="none" stroke="#3d2919" strokeWidth="12" />
        <path d="M0 168l300-10 340 12 300-10 260 8v42H0Z" fill="#1d130b" />
        {[[70, 60, "#f0b429"], [240, 128, "#c9d3d6"], [372, 52, "#e8894a"], [548, 140, "#f0b429"], [660, 58, "#c9d3d6"], [842, 132, "#e8894a"], [935, 50, "#f0b429"], [1130, 120, "#f0b429"], [150, 146, "#e8894a"], [1040, 148, "#c9d3d6"]].map(([x, y, f]) => <path key={`${x}`} d={`M${x} ${y}l7-5 8 3 1 7-8 4-7-3Z`} fill={String(f)} opacity=".75" />)}
        {[4, 592, 1168].map((x) => <g key={x}><path d={`M${x} 12h28v190h-28Z`} fill="#6b4526" /><path d={`M${x + 4} 12h5v190h-5Z`} fill="#8a5c34" /></g>)}
        <path d="M0 6h1200v20H0Z" fill="#7a5029" /><path d="M0 6h1200v5H0Z" fill="#996838" />
        <circle cx="606" cy="58" r="120" fill={`url(#${id}l)`} />
        <path d="M606 26v12" stroke="#2b2f33" strokeWidth="3" /><path d="M596 40h20l3 24h-26Z" fill="#ffd873" /><path d="M594 37h24v5h-24ZM591 63h30v5h-30Z" fill="#3b4147" />
      </svg>
      <span className="glow" aria-hidden />
      <div className="absolute inset-x-0 bottom-3 hidden h-2.5 border-y-2 border-[#8d969b] sm:block" aria-hidden />
      <div className="relative mx-auto grid max-w-5xl grid-cols-4 gap-1 px-2 pt-9 pb-3 sm:gap-4 sm:px-8" role="group" aria-label="Groups">
        {SEAMS.map((s) => {
          const on = tab === s.id;
          return (
            <button key={s.id} type="button" aria-pressed={on} aria-label={`${s.label}, ${s.id === "other" ? "other" : `group ${s.id}`}: ${counts[s.id]}`} onClick={() => onTab(on ? "all" : s.id)}
              className={cn("cart group relative flex min-w-0 flex-col items-center rounded-xl px-1 pt-1.5 text-white outline-none focus-visible:ring-2 focus-visible:ring-[#ffcf4a]", tab !== "all" && !on && "opacity-55 hover:opacity-100")}>
              <span className="flex max-w-full flex-col items-center sm:flex-row sm:items-baseline sm:gap-2"><span className="font-display text-2xl leading-none font-bold tabular-nums sm:text-3xl">{counts[s.id]}</span><span className="text-xs font-semibold text-[#f3e3c4] sm:text-sm">{s.label}</span></span>
              <OreArt tier={s.id} className="cart-art mt-1 w-full max-w-32" />
              {on && <span className="absolute inset-x-3 -bottom-1 h-1 rounded-full bg-[#ffcf4a]" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
