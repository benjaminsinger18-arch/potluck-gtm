// Adapted from Watermelon UI "fluid-tabs" (MIT).
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface TabItem { id: string; label: string; icon?: ReactNode; badge?: ReactNode }

export function FluidTabs({ tabs, active, onChange, layoutId = "fluid-pill", className }: { tabs: TabItem[]; active: string; onChange: (id: string) => void; layoutId?: string; className?: string }) {
  return (
    <div role="tablist" className={cn("relative flex w-fit items-center gap-1 rounded-full border border-line bg-ink-2 p-1", className)}>
      {tabs.map((t) => {
        const on = t.id === active;
        return (
          <button key={t.id} role="tab" aria-selected={on} onClick={() => onChange(t.id)} className="relative rounded-full px-3.5 py-2 outline-none">
            {on && (
              <motion.div layoutId={layoutId} transition={{ type: "spring", stiffness: 280, damping: 25, mass: 0.8 }}
                className="absolute inset-0 rounded-full bg-zinc-100" />
            )}
            <motion.span
              className={cn("relative z-10 flex items-center gap-2 text-sm whitespace-nowrap transition-colors", on ? "font-semibold text-ink" : "font-medium text-mute hover:text-zinc-200")}>
              {t.icon}{t.label}{t.badge}
            </motion.span>
          </button>
        );
      })}
    </div>
  );
}
