// Adapted from Watermelon UI "command-search" (MIT): sections, keyboard nav, ⌘K.
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";

export interface CommandItem { id: string; title: string; section: string; icon: ReactNode; hint?: string; action: () => void }

export function CommandPalette({ items }: { items: CommandItem[] }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [i, setI] = useState(0);
  const ref = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const prev = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => !o); }
    };
    window.addEventListener("keydown", k, true);
    const o = () => setOpen(true);
    window.addEventListener("potluck:palette", o);
    return () => { window.removeEventListener("keydown", k, true); window.removeEventListener("potluck:palette", o); };
  }, []);
  useEffect(() => {
    if (open) {
      prev.current = document.activeElement as HTMLElement | null;
      setQ(""); setI(0);
      const t = setTimeout(() => ref.current?.focus(), 30);
      return () => clearTimeout(t);
    }
    prev.current?.focus?.();
  }, [open]);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return items.filter((x) => (x.title + " " + x.section).toLowerCase().includes(s));
  }, [items, q]);
  const sections = useMemo(() => [...new Set(list.map((x) => x.section))], [list]);
  const cur = Math.min(i, Math.max(list.length - 1, 0));
  const run = (x?: CommandItem) => { if (x) { setOpen(false); x.action(); } };

  useEffect(() => { listRef.current?.querySelector(`[data-idx="${cur}"]`)?.scrollIntoView({ block: "nearest" }); }, [cur]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[60] flex items-start justify-center px-4 pt-[12vh]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-seed/35 backdrop-blur-[2px]" onClick={() => setOpen(false)} />
          <motion.div role="dialog" aria-modal="true" aria-label="Search" initial={{ y: -10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -8, opacity: 0 }}
            transition={{ type: "tween", ease: "easeOut", duration: 0.14 }}
            className="glass-pop relative w-full max-w-lg overflow-hidden rounded-2xl shadow-2xl">
            <div className="flex items-center gap-3 border-b border-line px-4 py-3">
              <Search size={17} className="shrink-0 text-mute" />
              <input ref={ref} value={q} onChange={(e) => { setQ(e.target.value); setI(0); }} placeholder="Search" aria-label="Search"
                role="combobox" aria-expanded="true" aria-controls="cmd-list" aria-activedescendant={list[cur] ? `cmd-${list[cur].id}` : undefined}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") { e.preventDefault(); setI((cur + 1) % Math.max(list.length, 1)); }
                  else if (e.key === "ArrowUp") { e.preventDefault(); setI((cur - 1 + list.length) % Math.max(list.length, 1)); }
                  else if (e.key === "Enter") { e.preventDefault(); run(list[cur]); }
                  else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setOpen(false); }
                  else if (e.key === "Tab") e.preventDefault();
                }}
                className="w-full bg-transparent text-base outline-none placeholder:text-zinc-500" />
            </div>
            <div ref={listRef} id="cmd-list" role="listbox" className="max-h-[50vh] overflow-y-auto p-1.5">
              {sections.map((s) => (
                <div key={s} role="group" aria-label={s} className="mb-1">
                  <div className="px-3 pt-2 pb-1 text-xs font-medium text-zinc-500">{s}</div>
                  {list.filter((x) => x.section === s).map((x) => {
                    const idx = list.indexOf(x);
                    const on = idx === cur;
                    return (
                      <button key={x.id} id={`cmd-${x.id}`} data-idx={idx} role="option" aria-selected={on} tabIndex={-1} type="button"
                        onMouseMove={() => idx !== cur && setI(idx)} onClick={() => run(x)}
                        className={cn("relative flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm", on ? "text-seed" : "text-zinc-300")}>
                        {on && <motion.div layoutId="cmd-active" className="absolute inset-0 rounded-lg bg-lime" transition={{ type: "spring", stiffness: 500, damping: 35 }} />}
                        <span className="relative">{x.icon}</span>
                        <span className="relative flex-1">{x.title}</span>
                        {x.hint && <span className="relative text-xs opacity-70">{x.hint}</span>}
                      </button>
                    );
                  })}
                </div>
              ))}
              {!list.length && <div className="px-3 py-8 text-center text-sm text-mute">No match.</div>}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
