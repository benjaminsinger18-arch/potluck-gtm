// After 21st.dev "Breakdown Stat Card" (@dhxwhy) and Watermelon UI "budget-card" (MIT): one number, split into its parts.
import { motion } from "motion/react";
import { useState } from "react";
import { cn } from "@/lib/utils";

export interface Part { id: string; label: string; value: number; color: string }

/** Total on top, one gapped bar, one row per part. Pointing at a part shows its number in place of the total. */
export function Breakdown({ parts, unit, onPick }: { parts: Part[]; unit: string; onPick: (id: string) => void }) {
  const [hot, setHot] = useState<string | null>(null);
  const total = parts.reduce((n, p) => n + p.value, 0);
  const on = parts.find((p) => p.id === hot);
  const dim = (id: string) => hot !== null && hot !== id && "opacity-35";
  return (
    <div onPointerLeave={() => setHot(null)}>
      <div className="flex items-baseline gap-2" aria-hidden>
        <span className="font-display text-4xl font-bold tabular-nums">{(on?.value ?? total).toLocaleString()}</span>
        <span className="truncate text-sm text-mute">{on ? on.label : unit}</span>
      </div>
      <div className="mt-3 flex h-3.5 gap-1" aria-hidden>
        {parts.map((p, i) => (
          <motion.span key={p.id} onPointerEnter={() => setHot(p.id)} initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: 0.1 + i * 0.07, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            style={{ flexGrow: p.value, background: p.color }} className={cn("min-w-1.5 basis-0 origin-left rounded-full transition-opacity", dim(p.id))} />
        ))}
      </div>
      <ul className="-mx-2 mt-3">
        {parts.map((p) => (
          <li key={p.id}>
            <button type="button" onClick={() => onPick(p.id)} onPointerEnter={() => setHot(p.id)} onFocus={() => setHot(p.id)} onBlur={() => setHot(null)}
              className={cn("flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm transition-[opacity,background-color] hover:bg-rind/6", dim(p.id))}>
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: p.color }} aria-hidden />
              <span className="min-w-0 flex-1 truncate font-medium">{p.label}</span>
              <span className="text-mute tabular-nums">{Math.round((p.value / total) * 100)}%</span>
              <span className="w-10 text-right font-semibold tabular-nums">{p.value.toLocaleString()}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
