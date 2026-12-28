import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { go, type Route } from "@/lib/router";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";
import { GUIDE_URL } from "@/lib/meta";

/** Short, surface-level walkthrough. One stop per menu item. The full guide lives in docs/guide.md. */
const STEPS: { route: Route; title: string; text: string }[] = [
  { route: "dashboard", title: "Dashboard", text: "This is your home page. It shows how many companies are worth a call right now, with the best ones at the top of the list. The numbers show what is waiting for you, like messages to send or people who haven't replied yet." },
  { route: "find", title: "Find", text: "This is where you find new companies to sell to. Type the kind of company you want and where they are, and Potluck builds you a list. Market tells you how many companies or people like that exist, and Similar finds the ones most like the customers you already have." },
  { route: "prospects", title: "Prospects", text: "These are all of your potential customers, the companies that would be good to reach out to. Gold ones are your high potential targets, silver ones are who to contact next, and copper ones are not a fit yet. Click any company to see why it got its score. Companies holds the list you already had, and Changes tells you when something new happens at one of them." },
  { route: "drafts", title: "Drafts", text: "This is where your emails, LinkedIn messages and call scripts get written. Each one opens with something true about that company. Read it, fix anything that is highlighted, then copy it and send it yourself, because Potluck never sends anything for you. When you're done, mark it as sent so you get reminded to follow up." },
  { route: "settings", title: "Settings", text: "This is where you tell Potluck about you and what you sell, so your messages sound like you. You can also connect an AI and choose where company data comes from. Playbook keeps your sales plan, and Ranking lets you decide what makes a company gold, silver or copper." },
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

  useEffect(() => { if (step >= 0 && STEPS[step]) go(STEPS[step].route); }, [step]);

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
