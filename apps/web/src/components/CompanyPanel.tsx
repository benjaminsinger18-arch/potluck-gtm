import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { motion } from "motion/react";
import { ChevronDown, ChevronUp, X } from "lucide-react";
import { groupOf, typeOf, type ScoredAccount } from "@potluck/core";
import { CAN_APOLLO } from "@/lib/meta";
import { CompanyIcon, TierBadge } from "@/components/ui";
import { cn } from "@/lib/utils";

export const H3 = ({ children }: { children: ReactNode }) => <h3 className="mb-2 text-xs font-semibold text-mute">{children}</h3>;

/** Where this company is in the list behind it, and how to move along that list. */
export interface PanelNav { at: number; of: number; go: (step: 1 | -1) => void; /** Got here from the one next to it: swap in place, don't slide in again. */ moved: boolean }
const SLIDE = { from: (still: boolean) => (still ? { x: 0, opacity: 1 } : { x: 40, opacity: 0 }), in: { x: 0, opacity: 1 }, out: (still: boolean) => (still ? { opacity: 0, transition: { duration: 0 } } : { x: 40, opacity: 0 }) };
const FADE = { from: (still: boolean) => ({ opacity: still ? 1 : 0 }), in: { opacity: 1 }, out: (still: boolean) => ({ opacity: 0, transition: { duration: still ? 0 : 0.15 } }) };

/** One company, sliding in from the right: group, score, website and the reasons. The rest is the caller's. */
export function CompanyPanel({ s, score = s.fit, onClose, top, nav, icons = false, children }: { s: ScoredAccount; score?: number; onClose: () => void; /** Shown before the reasons. */ top?: ReactNode; nav?: PanelNav; /** Real logos are on; else a drawing. */ icons?: boolean; children: ReactNode }) {
  const a = s.account;
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const typing = e.target instanceof Element && e.target.closest("input, textarea, select, [contenteditable]");
      if (nav && !typing && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat && /^[jk]$/i.test(e.key)) { const step = e.key.toLowerCase() === "j" ? 1 : -1; if (nav.at + step >= 1 && nav.at + step <= nav.of) { e.preventDefault(); nav.go(step); } return; }
      if (e.key !== "Escape") return;
      // While you type, Escape only leaves the field, or your edit would be gone.
      const at = e.target instanceof Element ? e.target.closest<HTMLElement>("aside input, aside textarea, aside select") : null;
      if (at) at.blur(); else onClose();
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose, nav]);
  const step = "rounded-lg p-1.5 text-mute hover:bg-ink-3 hover:text-zinc-100 disabled:opacity-30 disabled:hover:bg-transparent", still = !!nav?.moved;
  // On the body: inside the page, a phone's top bar covers the close button.
  return createPortal(
    <>
      <motion.div className="fixed inset-0 z-40 bg-seed/20" custom={still} variants={FADE} initial="from" animate="in" exit="out" onClick={onClose} aria-hidden />
      <motion.aside role="dialog" aria-modal aria-label={a.name}
        custom={still} variants={SLIDE} initial="from" animate="in" exit="out" transition={{ duration: 0.15 }}
        className="pop fixed inset-y-0 right-0 z-40 w-full max-w-md overflow-y-auto px-6 pb-6 outline-none">
        <div className="band -mx-6 mb-5 flex items-start justify-between gap-3 px-6 py-6">
          <CompanyIcon name={a.name} domain={a.domain} type={typeOf(a)} on={CAN_APOLLO && icons} className="mt-0.5 h-12 w-12 rounded-xl" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2"><TierBadge tier={groupOf(s)} />{s.grade && <TierBadge tier={s.tier} />}<span className="font-display text-xl font-bold tabular-nums">{score}</span><span className="text-sm text-mute tabular-nums">{s.score} pts</span></div>
            <h2 className="mt-2 line-clamp-2 font-display text-2xl leading-tight font-bold break-words" title={a.name}>{a.name}</h2>
            {a.domain && <a href={`https://${a.domain}`} target="_blank" rel="noreferrer noopener" className="text-sm text-mute hover:text-rind hover:underline">{a.domain}</a>}
          </div>
          <div className="-mr-2 flex shrink-0 items-center">
            {nav && nav.of > 1 && <>
              <span className="mr-1 text-xs text-mute tabular-nums" aria-label={`Company ${nav.at} of ${nav.of}`}>{nav.at}/{nav.of}</span>
              <button type="button" className={step} disabled={nav.at <= 1} onClick={() => nav.go(-1)} aria-label="Previous company" title="Previous (K)"><ChevronUp size={18} /></button>
              <button type="button" className={step} disabled={nav.at >= nav.of} onClick={() => nav.go(1)} aria-label="Next company" title="Next (J)"><ChevronDown size={18} /></button>
            </>}
            <button onClick={onClose} className={step} aria-label="Close"><X size={18} /></button>
          </div>
        </div>
        {top}
        <H3>Why</H3>
        <ul className="mb-6 divide-y divide-line border-y border-line text-sm">{s.why.length ? s.why.map((w, i) => { const m = w.match(/^([+-]\d[\d.]*) (.*)$/), tone = w.startsWith("-") ? "text-flesh-2" : w.startsWith("+") ? "text-rind" : "text-peach"; return <li key={`${i}-${w}`} className={cn("flex items-baseline justify-between gap-6 py-2.5", !m && tone)}>{m ? <><span className="min-w-0">{m[2]}</span><b className={cn("shrink-0 font-semibold tabular-nums", tone)}>{m[1]}</b></> : w}</li>; }) : <li className="py-2.5 text-mute">No rules matched.</li>}</ul>
        {children}
      </motion.aside>
    </>,
    document.body,
  );
}
