import { animate, AnimatePresence, motion, useInView, useMotionValue, useTransform } from "motion/react";
import { useEffect, useRef, useState, type ReactNode, type InputHTMLAttributes, type TextareaHTMLAttributes, type SelectHTMLAttributes } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 260, damping: 26 }}
      className={cn("glass min-w-0 rounded-2xl p-5", className)}>
      {children}
    </motion.div>
  );
}

export function SectionTitle({ title, sub, right }: { title: ReactNode; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight md:text-4xl">{title}</h1>
        {sub && <p className="mt-1.5 max-w-2xl text-sm text-mute">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

const TIER: Record<string, string> = {
  A: "bg-rind/15 text-rind border-rind/40",
  B: "bg-peach/15 text-peach border-peach/40",
  C: "bg-ink-3 text-mute border-line",
  CUSTOMER: "bg-sky/15 text-sky border-sky/40",
  CHECK: "bg-peach/15 text-peach border-peach/40",
  EXCLUDED: "bg-ink-3 text-zinc-500 border-line line-through",
  ENTERPRISE: "bg-grape/15 text-grape border-grape/40",
  OFFSHORE: "bg-ink-3 text-zinc-300 border-line",
};

export function TierBadge({ tier }: { tier: string }) {
  return (
    <motion.span layout key={tier} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 500, damping: 22 }}
      className={cn("inline-flex min-w-7 items-center justify-center rounded-md border px-1.5 py-0.5 text-[11px] font-bold tracking-wide", TIER[tier] ?? TIER.C)}>
      {tier}
    </motion.span>
  );
}

export function Chip({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn("inline-flex items-center gap-1 rounded-full border border-line bg-ink-2 px-2 py-0.5 text-[11px] text-zinc-300", className)}>{children}</span>;
}

export function CountUp({ value, className, suffix = "" }: { value: number; className?: string; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: false });
  const mv = useMotionValue(0);
  const rounded = useTransform(mv, (v) => `${Math.round(v).toLocaleString()}${suffix}`);
  useEffect(() => {
    if (!inView) return;
    const c = animate(mv, value, { duration: 1.1, ease: [0.16, 1, 0.3, 1] });
    return () => c.stop();
  }, [value, inView, mv]);
  return <motion.span ref={ref} className={className}>{rounded}</motion.span>;
}

export function ScoreBar({ score, max = 100 }: { score: number; max?: number }) {
  const pct = Math.max(0, Math.min(100, (score / max) * 100));
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-ink-3">
      <motion.div layout initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ type: "spring", stiffness: 120, damping: 20 }}
        className={cn("h-full rounded-full", score >= 60 ? "bg-gradient-to-r from-rind to-rind-2" : score >= 40 ? "bg-gradient-to-r from-peach to-peach" : "bg-zinc-600")} />
    </div>
  );
}

const field = "w-full rounded-xl border border-line bg-ink-2 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 transition focus:border-rind/60 focus:outline-none focus:ring-2 focus:ring-rind/20";
export const Input = ({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) => <input className={cn(field, className)} {...p} />;
export const Textarea = ({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea className={cn(field, "min-h-24 text-sm leading-relaxed", className)} {...p} />;
export const Select = ({ className, ...p }: SelectHTMLAttributes<HTMLSelectElement>) => <select className={cn(field, "appearance-none pr-8", className)} {...p} />;

export function Label({ children, hint }: { children: ReactNode; hint?: ReactNode }) {
  return <label className="mb-1.5 flex items-baseline justify-between gap-2 text-sm font-semibold text-zinc-200">{children}{hint && <span className="text-xs font-normal text-mute">{hint}</span>}</label>;
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
      className={cn("relative h-6 w-11 shrink-0 rounded-full border transition-colors", on ? "border-rind bg-rind" : "border-line bg-ink-3")}>
      <motion.span layout transition={{ type: "spring", stiffness: 600, damping: 32 }}
        className={cn("absolute top-0.5 h-4.5 w-4.5 rounded-full shadow", on ? "right-0.5 bg-white" : "left-0.5 bg-zinc-500")} />
    </button>
  );
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    if (open) window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-center justify-center p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-seed/30" onClick={onClose} />
          <motion.div role="dialog" aria-modal initial={{ y: 30, scale: 0.96, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} exit={{ y: 20, scale: 0.97, opacity: 0 }}
            transition={{ type: "spring", stiffness: 320, damping: 28 }}
            className={cn("glass relative max-h-[88vh] w-full overflow-y-auto rounded-3xl p-6 shadow-2xl", wide ? "max-w-3xl" : "max-w-lg")}>
            <div className="mb-4 flex items-center justify-between gap-4">
              <h2 className="font-display text-xl font-bold">{title}</h2>
              <button onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-mute hover:bg-ink-3 hover:text-zinc-100"><X size={18} /></button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Empty({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-line px-6 py-14 text-center">
      <motion.div animate={{ y: [0, -6, 0] }} transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }} className="text-4xl">{icon}</motion.div>
      <h3 className="font-display text-lg font-bold">{title}</h3>
      {children && <div className="max-w-md text-sm text-mute">{children}</div>}
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded border border-line bg-ink-3 px-1.5 py-0.5 font-mono text-[10px] text-mute">{children}</kbd>;
}

/** The one command that starts the helper app, with a copy button. */
export function HelperCommand({ className }: { className?: string }) {
  const [done, setDone] = useState(false);
  const cmd = "npx potluck-gtm serve";
  return (
    <button type="button" onClick={() => { navigator.clipboard.writeText(cmd).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); }); }}
      className={cn("inline-flex items-center gap-2 rounded-lg border border-line bg-ink-3 px-2.5 py-1 font-mono text-xs text-zinc-200 hover:border-rind", className)} title="Copy">
      {cmd} <span className="font-sans font-semibold text-rind">{done ? "Copied" : "Copy"}</span>
    </button>
  );
}
