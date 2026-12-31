import { Check, Mail, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { keyOf } from "@/lib/draft";
import { openReach, settleOne, useOut } from "@/lib/motion-out";
import { useWs } from "@/lib/store";
import { today } from "@/lib/utils";
import { LinkedInIcon } from "./LinkedInIcon";

/** After you open an email or a profile: one press says it went out, and follow-ups count from there. Potluck can't see your mail, so it asks. */
export function SentAsk() {
  const { ws, update, note } = useWs(), list = useOut().filter((o) => ws.drafts.some((d) => keyOf(d) === o.key && !d.sent));
  const sent = (key: string, id: string) => {
    update((w) => ({ ...w, drafts: w.drafts.map((d) => (keyOf(d) === key ? { ...d, sent: today() } : d)) }));
    note(`Wrote to ${ws.accounts.find((a) => a.id === id)?.name ?? "them"}`, "decision"); settleOne(key);
  };
  return (
    <AnimatePresence>
      {list.length > 0 && <motion.section key="sent" aria-label="Did you send it?" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }} transition={{ duration: 0.18 }}
        className="fixed right-4 bottom-20 z-40 w-[min(22rem,calc(100vw-2rem))] rounded-xl border border-line bg-ink-2 p-3 shadow-xl lg:bottom-4">
        <h2 className="px-1 text-sm font-semibold">Sent?</h2>
        <ul className="mt-1 max-h-60 overflow-y-auto">
          {list.map((o) => (
            <li key={o.key} className="flex items-center gap-2 py-1 pl-1">
              {o.channel === "email" ? <Mail size={15} className="shrink-0 text-mute" aria-hidden /> : <LinkedInIcon size={15} className="shrink-0 text-linkedin" aria-hidden />}
              {o.channel === "email" ? <button type="button" title="Open it again" onClick={() => openReach(o.id, "email")} className="min-w-0 flex-1 truncate text-left text-sm hover:underline">{o.name}</button> : <span className="min-w-0 flex-1 truncate text-sm">{o.name}</span>}
              <button type="button" aria-label={`Sent to ${o.name}`} onClick={() => sent(o.key, o.id)} className="inline-flex min-h-8 items-center gap-1.5 rounded-lg bg-(--btn) px-3 text-xs font-semibold text-(--on-btn)"><Check size={14} aria-hidden /> Yes</button>
              <button type="button" aria-label={`Not sent to ${o.name}`} onClick={() => settleOne(o.key)} className="grid size-8 place-items-center rounded-lg text-mute hover:bg-ink-3 hover:text-fg"><X size={15} aria-hidden /></button>
            </li>
          ))}
        </ul>
      </motion.section>}
    </AnimatePresence>
  );
}
