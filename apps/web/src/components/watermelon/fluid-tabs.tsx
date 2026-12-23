// Adapted from Watermelon UI "fluid-tabs" (MIT). The selection slides as a liquid glass lens.
import type { KeyboardEvent, ReactNode } from "react";
import { GlassLens } from "@/components/liquid-glass/glass-lens";
import { cn } from "@/lib/utils";

export interface TabItem { id: string; label: string; icon?: ReactNode; badge?: ReactNode }

export function FluidTabs({ tabs, active, onChange, className }: { tabs: TabItem[]; active: string; onChange: (id: string) => void; className?: string }) {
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
    // The outer box scrolls; its padding leaves room for the lens to swell.
    <div className={cn("-m-2 w-fit max-w-[calc(100%+1rem)] overflow-x-auto overflow-y-hidden p-2 [scrollbar-width:none]", className)}>
      <div role="tablist" data-glass-host="" onKeyDown={onKey} className="relative isolate flex w-max items-center gap-0.5 rounded-full bg-seed/6 p-1 dark:bg-white/8">
        <GlassLens value={active} orientation="horizontal" />
        {tabs.map((t) => {
          const on = t.id === active;
          return (
            <button key={t.id} type="button" role="tab" data-tab={t.id} aria-selected={on} tabIndex={on ? 0 : -1} onClick={() => onChange(t.id)}
              className={cn("relative shrink-0 rounded-full px-3.5 py-1.5 text-sm font-semibold whitespace-nowrap transition-colors", on ? "text-zinc-100" : "text-mute hover:text-zinc-200")}>
              {on && <span aria-hidden data-glass-highlight="" className="absolute inset-0 rounded-full bg-ink-2 shadow-sm [[data-glass-moving]_&]:opacity-0" />}
              <span className="relative z-20 flex items-center gap-2">{t.icon}{t.label}{t.badge}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
