import type { MouseEvent, ReactNode } from "react";
import type { Account } from "@potluck/core";
import { ensureDraft, keyOf } from "@/lib/draft";
import { askWho, openedOne, sawProfile } from "@/lib/motion-out";
import { buyerOf, linkedinWay } from "@/lib/reach";
import { useWs } from "@/lib/store";
import { copyText } from "./AskAi";

/** Opens the person on LinkedIn in a new tab, with your message to them already copied. */
export function LinkedInLink({ a, children, className, label, icon }: { a: Account; children: ReactNode; className?: string; label?: string; /** The button in a list. It always opens, sample or not. */ icon?: boolean }) {
  const { ws, update, scored } = useWs(), w = linkedinWay(a, buyerOf(ws, a));
  const copy = (e: MouseEvent) => {
    e.stopPropagation();
    const named = !!String(a.fields.contact ?? "").trim();
    askWho(named ? null : a.id); sawProfile(named ? a.id : null);
    const s = scored.find((x) => x.account.id === a.id);
    if (!s || !["A", "B", "C"].includes(s.tier)) return; // customers and excluded ones don't get cold messages
    const d = ensureDraft(update, ws, s, "linkedin");
    if (!d.sent && a.fields.contact) openedOne({ key: keyOf(d), id: a.id, name: String(a.fields.contact ?? "").trim() || a.name, channel: "linkedin" });
    void copyText(d.body, "Message copied. Paste it on LinkedIn.");
  };
  return <a href={w.href} {...(icon ? {} : { "data-reach": true })} target="_blank" rel="noreferrer noopener" title={w.text} aria-label={label} onClick={copy} className={className}>{children}</a>;
}
