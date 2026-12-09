import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { go, type Route } from "@/lib/router";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";
import { GUIDE_URL } from "@/lib/meta";

/** Short, surface-level walkthrough. The full guide lives in docs/guide.md. */
const STEPS: { route: Route; title: string; text: string }[] = [
  { route: "dashboard", title: "Dashboard", text: "Your best companies and what changed." },
  { route: "accounts", title: "Companies", text: "Add companies from a spreadsheet. Find info for free." },
  { route: "scoring", title: "Ranking", text: "Drag the sliders. Your list re-sorts live." },
  { route: "lookalike", title: "Similar", text: "Paste your customers. See who looks like them." },
  { route: "signals", title: "Changes", text: "Save today. Check back later for what changed." },
  { route: "drafts", title: "Drafts", text: "Write emails, fix the highlights, copy them out. Nothing is sent." },
  { route: "playbook", title: "Playbook", text: "How deals happen in your field, plus your log." },
  { route: "settings", title: "Settings", text: "AI, free data, privacy. Press ⌘K to search." },
];

const SEEN = "potluck-toured";
export const startTour = () => window.dispatchEvent(new Event("potluck:tour"));

export function Tour({ ready }: { ready: boolean }) {
  const [step, setStep] = useState(-1);

  useEffect(() => {
    const on = () => setStep(0);
    window.addEventListener("potluck:tour", on);
    return () => window.removeEventListener("potluck:tour", on);
  }, []);

  // First visit after setup: start once.
  useEffect(() => {
    if (ready && !localStorage.getItem(SEEN)) { localStorage.setItem(SEEN, "1"); setStep(0); }
  }, [ready]);

  useEffect(() => { if (step >= 0) go(STEPS[step]!.route); }, [step]);

  const close = () => setStep(-1);
  const s = STEPS[step];

  return (
    <AnimatePresence>
      {s && (
        <motion.div role="dialog" aria-label="Tour" key="tour"
          initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }}
          className="fixed right-4 bottom-4 z-50 w-[min(22rem,calc(100vw-2rem))] rounded-2xl border-2 border-rind bg-ink-2 p-5 shadow-xl">
          <div className="mb-3 flex items-center gap-1.5">
            {STEPS.map((_, i) => (
              <button key={i} aria-label={`Step ${i + 1}`} onClick={() => setStep(i)}
                className={`h-1.5 flex-1 rounded-full transition-colors ${i <= step ? "bg-rind" : "bg-ink-3"}`} />
            ))}
            <button onClick={close} aria-label="Close" className="ml-2 rounded-md p-1 text-mute hover:text-zinc-100"><X size={16} /></button>
          </div>
          <AnimatePresence mode="wait">
            <motion.div key={step} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.15 }}>
              <h2 className="font-display text-xl font-bold">{s.title}</h2>
              <p className="mt-1 text-sm text-zinc-300">{s.text}</p>
            </motion.div>
          </AnimatePresence>
          <div className="mt-4 flex items-center gap-2">
            <span className="text-xs text-mute">{step + 1} / {STEPS.length}</span>
            <a href={GUIDE_URL} target="_blank" rel="noreferrer noopener" className="text-xs text-rind hover:underline">Full guide</a>
            <div className="ml-auto flex gap-2">
              {step > 0 && <ShimmerButton variant="ghost" size="sm" onClick={() => setStep(step - 1)}>Back</ShimmerButton>}
              <ShimmerButton size="sm" onClick={() => (step === STEPS.length - 1 ? close() : setStep(step + 1))}>{step === STEPS.length - 1 ? "Done" : "Next"}</ShimmerButton>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
