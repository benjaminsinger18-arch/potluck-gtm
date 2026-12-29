// Adapted from Watermelon UI "inline-toast" (MIT): a global, stacked version.
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { IoCheckmarkCircle, IoAlertCircle, IoInformationCircle } from "react-icons/io5";

type Kind = "ok" | "err" | "info";
interface T { id: number; text: string; kind: Kind; undo?: () => void }
let push: ((t: Omit<T, "id">) => void) | null = null;
const queue: Omit<T, "id">[] = [];
let n = 0;
/** Toasts fired before the Toaster mounts are queued, not lost. */
export const toast = (text: string, kind: Kind = "ok", undo?: () => void) => { const t = { text, kind, undo }; if (push) push(t); else queue.push(t); };

export function Toaster() {
  const [list, setList] = useState<T[]>([]);
  useEffect(() => {
    const timers = new Set<ReturnType<typeof setTimeout>>();
    push = (t) => {
      const id = ++n;
      setList((l) => [...l.filter((x) => x.text !== t.text).slice(-2), { ...t, id }]);
      const tm = setTimeout(() => { timers.delete(tm); setList((l) => l.filter((x) => x.id !== id)); }, t.undo ? 8000 : t.kind === "err" ? 6000 : 3200);
      timers.add(tm);
    };
    queue.splice(0).forEach((t) => push?.(t));
    return () => { push = null; timers.forEach(clearTimeout); };
  }, []);
  const icon = { ok: <IoCheckmarkCircle className="text-rind" size={18} />, err: <IoAlertCircle className="text-flesh" size={18} />, info: <IoInformationCircle className="text-sky" size={18} /> };
  return (
    <div className="pointer-events-none fixed top-2 left-1/2 z-[100] flex -translate-x-1/2 flex-col items-center gap-2 lg:top-3 lg:left-[calc(50%+7rem)]" role="status" aria-live="polite">
      <AnimatePresence>
        {list.map((t) => (
          <motion.div key={t.id} layout
            initial={{ opacity: 0, y: -12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.97 }}
            transition={{ type: "spring", bounce: 0, duration: 0.35 }}
            onClick={() => setList((l) => l.filter((x) => x.id !== t.id))}
            className="pointer-events-auto flex w-max max-w-[90vw] items-center gap-2.5 pop rounded-full px-4 py-2.5 text-sm font-medium">
            <span className="shrink-0">{icon[t.kind]}</span>
            <span>{t.text}</span>
            {t.undo && <button type="button" className="tap -mr-1 rounded px-1 font-bold text-rind hover:underline" onClick={() => { t.undo!(); }}>Undo</button>}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
