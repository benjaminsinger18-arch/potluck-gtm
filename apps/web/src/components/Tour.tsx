import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { go, type Route } from "@/lib/router";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";
import { GUIDE_URL } from "@/lib/meta";

/** One stop per menu item, plus Decision makers. One line each: the full guide lives in docs/guide.md. */
const STEPS: { route: Route; title: string; text: string }[] = [
  { route: "dashboard", title: "Dashboard", text: "Who's worth a call right now." },
  { route: "find", title: "Find", text: "Type who you sell to. Get a list." },
  { route: "prospects", title: "Prospects", text: "Best ones on top. Click one to see why." },
  { route: "makers", title: "Decision makers", text: "These titles decide which contact comes up." },
  { route: "drafts", title: "Drafts", text: "Your messages, written. You press send." },
  { route: "settings", title: "Settings", text: "Say what you sell. Connect an AI." },
];

const SEEN = "potluck-toured";
export const startTour = () => window.dispatchEvent(new Event("potluck:tour"));

export function Tour({ ready, quiet }: { ready: boolean; /** Never start by itself. */ quiet?: boolean }) {
  const [step, setStep] = useState(-1);
  const readyRef = useRef(ready);
  readyRef.current = ready;

  useEffect(() => {
    // Only start once setup is done; before that the shell pins the setup screen.
    const on = () => { if (readyRef.current) setStep(0); };
    window.addEventListener("potluck:tour", on);
    return () => window.removeEventListener("potluck:tour", on);
  }, []);

  // First visit after setup: start once.
  useEffect(() => {
    if (ready && !quiet && !localStorage.getItem(SEEN)) { localStorage.setItem(SEEN, "1"); setStep(0); }
    if (!ready) setStep(-1);
  }, [ready, quiet]);

  // The page reads this to show the part the tour is about, and index.css rings it.
  useEffect(() => {
    const at = STEPS[step], root = document.documentElement.dataset;
    if (!at) { delete root.tour; return; }
    root.tour = at.route; go(at.route);
  }, [step]);
  useEffect(() => () => { delete document.documentElement.dataset.tour; }, []);

  const close = () => setStep(-1);
  const s = STEPS[step];
  const last = step === STEPS.length - 1;

  useEffect(() => {
    if (step < 0) return;
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && /INPUT|TEXTAREA|SELECT/.test(t.tagName)) return;
      if (e.key === "Escape") setStep(-1);
      else if (e.key === "ArrowRight") setStep((v) => (v >= STEPS.length - 1 ? -1 : v + 1));
      else if (e.key === "ArrowLeft") setStep((v) => Math.max(0, v - 1));
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [step]);

  return (
    <AnimatePresence>
      {s && (
        <motion.div role="dialog" aria-label="Tour" aria-live="polite" key="tour"
          initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }}
          className="fixed right-4 bottom-20 z-50 lg:bottom-4 w-[min(24rem,calc(100vw-2rem))] pop rounded-3xl p-5">
          <div className="mb-3 flex items-center gap-1">
            {STEPS.map((x, i) => (
              <button key={x.route} type="button" aria-label={x.title} aria-current={i === step ? "step" : undefined} onClick={() => setStep(i)}
                className="flex-1 py-1.5">
                <span className={`block h-1 rounded-full transition-colors ${i <= step ? "bg-rind" : "bg-ink-3"}`} />
              </button>
            ))}
            <button type="button" onClick={close} aria-label="Close tour" className="ml-1 rounded-md p-1 text-mute hover:text-zinc-100"><X size={16} /></button>
          </div>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={step} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -8 }} transition={{ duration: 0.14 }}>
              <h2 className="font-display text-lg font-bold">{s.title}</h2>
              <p className="mt-1 text-sm leading-relaxed text-zinc-400">{s.text}</p>
            </motion.div>
          </AnimatePresence>
          <div className="mt-4 flex items-center gap-3">
            <span className="text-xs text-mute tabular-nums">{step + 1}/{STEPS.length}</span>
            <a href={GUIDE_URL} target="_blank" rel="noreferrer noopener" className="text-xs text-mute hover:text-rind">Guide</a>
            <div className="ml-auto flex gap-2">
              {step > 0 && <ShimmerButton variant="ghost" size="sm" onClick={() => setStep(step - 1)}>Back</ShimmerButton>}
              <ShimmerButton size="sm" onClick={() => (last ? close() : setStep(step + 1))}>{last ? "Done" : "Next"}</ShimmerButton>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
