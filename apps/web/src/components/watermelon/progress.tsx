// Adapted from Watermelon UI "labeled-progress-indicator" (MIT).
import { AnimatePresence, motion } from "motion/react";

export function LabeledProgress({ label, pct }: { label: string; pct: number }) {
  return (
    <div className="flex w-full flex-col items-center gap-3" role="progressbar" aria-label={label} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div className="relative flex h-8 w-full items-center justify-center perspective-[800px]">
        <AnimatePresence mode="popLayout">
          <motion.span key={label}
            initial={{ opacity: 0, y: 10, scale: 1.6, rotateX: -60 }}
            animate={{ opacity: 1, y: 0, scale: 1, rotateX: 0 }}
            exit={{ opacity: 0, rotateX: 90, scale: 0.9 }}
            transition={{ type: "spring", stiffness: 500, damping: 40 }}
            className="truncate font-display text-lg font-bold text-zinc-300">{label}</motion.span>
        </AnimatePresence>
      </div>
      <div className="h-3 w-full overflow-hidden rounded-full border border-line bg-ink-3 shadow-inner">
        <motion.div initial={{ width: 0 }} animate={{ width: `${Math.max(2, Math.min(100, pct))}%` }} transition={{ duration: 0.6, ease: "easeOut" }}
          className="relative h-full overflow-hidden rounded-full bg-gradient-to-r from-rind via-rind-2 to-peach">
          <motion.div aria-hidden initial={{ x: "-100%" }} animate={{ x: "200%" }} transition={{ duration: 1.6, repeat: Infinity, ease: "linear" }}
            className="absolute inset-y-0 w-full bg-linear-to-r from-transparent via-white/50 to-transparent" />
        </motion.div>
      </div>
    </div>
  );
}
