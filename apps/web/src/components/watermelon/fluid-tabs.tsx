// Behaviour adapted from Watermelon UI "fluid-tabs" (MIT); drawn as underlined tabs whose line slides, after shadcn/ui's line tabs (MIT).
import { useId, type KeyboardEvent, type ReactNode } from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";

export interface TabItem { id: string; label: string; icon?: ReactNode; badge?: ReactNode }

export function FluidTabs({ tabs, active, onChange, className }: { tabs: TabItem[]; active: string; onChange: (id: string) => void; className?: string }) {
  const id = useId();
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
    <div className={cn("max-w-full overflow-x-auto overflow-y-hidden border-b border-line [scrollbar-width:none]", className)}>
      <div role="tablist" onKeyDown={onKey} className="flex w-max gap-1">
        {tabs.map((t) => {
          const on = t.id === active;
          return (
            <button key={t.id} type="button" role="tab" data-tab={t.id} aria-selected={on} tabIndex={on ? 0 : -1} onClick={() => onChange(t.id)}
              className={cn("relative inline-flex shrink-0 items-center gap-2 px-3 py-2 text-sm font-medium whitespace-nowrap -outline-offset-2 transition-colors", on ? "text-zinc-100" : "text-mute hover:text-zinc-200")}>
              {t.icon}{t.label}{t.badge}
              {on && <motion.span layoutId={id} className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-rind" transition={{ type: "spring", stiffness: 520, damping: 40 }} aria-hidden />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
