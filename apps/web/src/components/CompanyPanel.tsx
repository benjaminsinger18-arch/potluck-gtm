import { useEffect, type ReactNode } from "react";
import { motion } from "motion/react";
import { X } from "lucide-react";
import { groupOf, type ScoredAccount } from "@potluck/core";
import { TierBadge } from "@/components/ui";
import { cn } from "@/lib/utils";

export const H3 = ({ children }: { children: ReactNode }) => <h3 className="mb-2 text-xs font-semibold text-mute">{children}</h3>;

/** One company, sliding in from the right: group, score, website and the reasons. The rest is the caller's. */
export function CompanyPanel({ s, score = s.fit, onClose, children }: { s: ScoredAccount; score?: number; onClose: () => void; children: ReactNode }) {
  const a = s.account;
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // While you type, Escape only leaves the field, or your edit would be gone.
      const at = e.target instanceof Element ? e.target.closest<HTMLElement>("aside input, aside textarea, aside select") : null;
      if (at) at.blur(); else onClose();
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <>
      <motion.div className="fixed inset-0 z-40 bg-seed/20" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} aria-hidden />
      <motion.aside role="dialog" aria-modal aria-label={a.name}
        initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 40, opacity: 0 }} transition={{ duration: 0.15 }}
        className="pop fixed inset-y-0 right-0 z-40 w-full max-w-md overflow-y-auto px-6 pb-6 outline-none">
        <div className="band -mx-6 mb-5 flex items-start justify-between gap-3 px-6 py-6">
          <div className="min-w-0">
            <div className="flex items-center gap-2"><TierBadge tier={groupOf(s)} />{s.grade && <TierBadge tier={s.tier} />}<span className="font-display text-xl font-bold tabular-nums">{score}</span><span className="text-sm text-mute tabular-nums">{s.score} pts</span></div>
            <h2 className="mt-2 line-clamp-2 font-display text-2xl leading-tight font-bold break-words" title={a.name}>{a.name}</h2>
            {a.domain && <a href={`https://${a.domain}`} target="_blank" rel="noreferrer noopener" className="text-sm text-mute hover:text-rind hover:underline">{a.domain}</a>}
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-mute hover:bg-ink-3 hover:text-zinc-100" aria-label="Close"><X size={18} /></button>
        </div>
        <H3>Why</H3>
        <ul className="mb-5 space-y-1 text-sm">{s.why.length ? s.why.map((w, i) => <li key={`${i}-${w}`} className={cn(w.startsWith("-") ? "text-flesh-2" : w.startsWith("+") ? "text-rind" : "text-peach")}>{w}</li>) : <li className="text-mute">No rules matched.</li>}</ul>
        {children}
      </motion.aside>
    </>
  );
}
