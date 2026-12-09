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

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => !o); }
      else if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", k, true);
    const o = () => setOpen(true);
    window.addEventListener("potluck:palette", o);
    return () => { window.removeEventListener("keydown", k, true); window.removeEventListener("potluck:palette", o); };
  }, []);
  useEffect(() => { if (open) { setQ(""); setI(0); setTimeout(() => ref.current?.focus(), 60); } }, [open]);

  const list = useMemo(() => items.filter((x) => (x.title + " " + x.section).toLowerCase().includes(q.toLowerCase())), [items, q]);
  const sections = useMemo(() => [...new Set(list.map((x) => x.section))], [list]);
  const run = (x?: CommandItem) => { if (x) { x.action(); setOpen(false); } };

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[60] flex items-start justify-center px-4 pt-[14vh]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-seed/30" onClick={() => setOpen(false)} />
          <motion.div initial={{ y: -14, scale: 0.97, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} exit={{ y: -10, scale: 0.98, opacity: 0 }}
            transition={{ type: "tween", ease: "easeOut", duration: 0.16 }}
            className="glass relative w-full max-w-xl overflow-hidden rounded-2xl">
            <div className="flex items-center gap-3 border-b border-line px-4 py-3.5">
              <Search size={18} className="text-flesh" />
              <input ref={ref} value={q} onChange={(e) => { setQ(e.target.value); setI(0); }} placeholder="Jump anywhere, run anything…"
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") { e.preventDefault(); setI((v) => (v + 1) % Math.max(list.length, 1)); }
                  if (e.key === "ArrowUp") { e.preventDefault(); setI((v) => (v - 1 + list.length) % Math.max(list.length, 1)); }
                  if (e.key === "Enter") run(list[i]);
                }}
                className="w-full bg-transparent text-base outline-none placeholder:text-zinc-600" />
            </div>
            <div className="max-h-[50vh] overflow-y-auto p-2">
              {sections.map((s) => (
                <div key={s} className="mb-1">
                  <div className="px-3 pt-2 pb-1 text-[10px] font-bold tracking-widest text-mute uppercase">{s}</div>
                  {list.filter((x) => x.section === s).map((x) => {
                    const idx = list.indexOf(x);
                    return (
                      <button key={x.id} onMouseEnter={() => setI(idx)} onClick={() => run(x)}
                        className={cn("relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm", idx === i ? "text-zinc-100" : "text-zinc-400")}>
                        {idx === i && <motion.div layoutId="cmd-active" className="absolute inset-0 rounded-xl bg-gradient-to-r from-flesh/20 to-transparent" transition={{ type: "spring", stiffness: 500, damping: 35 }} />}
                        <span className="relative">{x.icon}</span>
                        <span className="relative flex-1">{x.title}</span>
                        {x.hint && <span className="relative text-xs text-mute">{x.hint}</span>}
                      </button>
                    );
                  })}
                </div>
              ))}
              {!list.length && <div className="px-3 py-8 text-center text-sm text-mute">Nothing matches “{q}”.</div>}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
