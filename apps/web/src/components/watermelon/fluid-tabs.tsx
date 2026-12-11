// Adapted from Watermelon UI "fluid-tabs" (MIT).
import { motion } from "motion/react";
import type { KeyboardEvent, ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface TabItem { id: string; label: string; icon?: ReactNode; badge?: ReactNode }

export function FluidTabs({ tabs, active, onChange, layoutId = "fluid-pill", className }: { tabs: TabItem[]; active: string; onChange: (id: string) => void; layoutId?: string; className?: string }) {
  // Arrow keys move between tabs (WAI-ARIA tabs pattern).
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const i = tabs.findIndex((t) => t.id === active);
    const next = tabs[(i + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length];
    if (!next) return;
    e.preventDefault();
    onChange(next.id);
    (e.currentTarget.querySelector(`[data-tab="${next.id}"]`) as HTMLElement | null)?.focus();
  };
  return (
    <div role="tablist" onKeyDown={onKey} className={cn("relative flex w-fit max-w-full items-center gap-0.5 overflow-x-auto rounded-xl bg-ink-3 p-0.5", className)}>
      {tabs.map((t) => {
        const on = t.id === active;
        return (
          <button key={t.id} type="button" role="tab" data-tab={t.id} aria-selected={on} tabIndex={on ? 0 : -1} onClick={() => onChange(t.id)} className="relative shrink-0 rounded-[10px] px-3 py-1.5">
            {on && (
              <motion.div layoutId={layoutId} transition={{ type: "spring", stiffness: 380, damping: 32 }}
                className="absolute inset-0 rounded-[10px] bg-ink-2 shadow-sm ring-1 ring-line" />
            )}
            <span className={cn("relative z-10 flex items-center gap-2 text-sm whitespace-nowrap transition-colors", on ? "font-semibold text-zinc-100" : "font-medium text-mute hover:text-zinc-200")}>
              {t.icon}{t.label}{t.badge}
            </span>
          </button>
        );
      })}
    </div>
  );
}
