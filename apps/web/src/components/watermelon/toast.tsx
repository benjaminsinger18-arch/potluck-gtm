// Adapted from Watermelon UI "inline-toast" (MIT): a global, stacked version.
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { IoCheckmarkCircle, IoAlertCircle, IoInformationCircle } from "react-icons/io5";

type Kind = "ok" | "err" | "info";
interface T { id: number; text: string; kind: Kind }
let push: (t: Omit<T, "id">) => void = () => {};
let n = 0;
export const toast = (text: string, kind: Kind = "ok") => push({ text, kind });

export function Toaster() {
  const [list, setList] = useState<T[]>([]);
  useEffect(() => {
    push = (t) => {
      const id = ++n;
      setList((l) => [...l.slice(-3), { ...t, id }]);
      setTimeout(() => setList((l) => l.filter((x) => x.id !== id)), t.kind === "err" ? 6000 : 3200);
    };
  }, []);
  const icon = { ok: <IoCheckmarkCircle className="text-rind" size={20} />, err: <IoAlertCircle className="text-flesh" size={20} />, info: <IoInformationCircle className="text-sky" size={20} /> };
  return (
    <div className="pointer-events-none fixed bottom-5 left-1/2 z-[100] flex -translate-x-1/2 flex-col items-center gap-2" aria-live="polite">
      <AnimatePresence>
        {list.map((t) => (
          <motion.div key={t.id} layout
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            transition={{ type: "spring", bounce: 0, duration: 0.4 }}
            className="pointer-events-auto relative flex min-w-[280px] max-w-[90vw] items-center gap-3 overflow-hidden rounded-full border border-line bg-ink-2/95 px-5 py-3 text-sm font-medium shadow-2xl">
            <motion.div initial={{ x: "-100%" }} animate={{ x: "0%" }} transition={{ duration: t.kind === "err" ? 6 : 3.2, ease: "linear" }} className="absolute inset-0 bg-ink-2" />
            <span className="relative z-10">{icon[t.kind]}</span>
            <span className="relative z-10">{t.text}</span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
