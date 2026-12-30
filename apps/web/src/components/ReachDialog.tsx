import { useState } from "react";
import { Check, Copy, ExternalLink, FileText, Mail, Phone } from "lucide-react";
import type { ScoredAccount } from "@potluck/core";
import { ensureDraft, openDraft, keyOf } from "@/lib/draft";
import { useLookup } from "@/lib/lookup";
import { buyerOf, emailWays, othersAt, phoneWay, phoneWays, type Way } from "@/lib/reach";
import { useWs } from "@/lib/store";
import { today } from "@/lib/utils";
import { copyText } from "./AskAi";
import { Modal } from "./ui";
import { LookButton } from "./Ways";
import { ShimmerButton } from "./watermelon/shimmer-button";

const BIG = "inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-rind px-5 py-2.5 text-center font-semibold break-all text-on-rind hover:brightness-110";

/** One press from a row to the person: the number to call and whose it is, or the email to them, ready to send. */
export function ReachDialog({ s, channel, onClose }: { s: ScoredAccount; channel: "call" | "email"; onClose: () => void }) {
  const { ws, scored, update, note } = useWs(), now = scored.find((x) => x.account.id === s.account.id) ?? s, a = now.account, buyer = buyerOf(ws, a), call = channel === "call";
  const [made] = useState(() => ensureDraft(update, ws, s, channel)), d = ws.drafts.find((x) => keyOf(x) === keyOf(made)) ?? made, [used, setUsed] = useState(false);
  const who = String(a.fields.contact ?? "").trim(), title = String(a.fields.contact_title ?? "").trim();
  const ways = call ? phoneWays(a) : emailWays(a, buyer, d), main = ways[0], find = useLookup(a, main?.whose === who && !!who);
  const other: { who: string; w: Way }[] = [...ways.slice(1).map((w) => ({ who: w.whose ?? "", w })), ...othersAt(a, call ? undefined : d).flatMap((o) => o.ways.filter((w) => w.href.startsWith(call ? "tel:" : "mailto:")).map((w) => ({ who: o.who, w })))].filter((o, i, l) => o.w.text !== main?.text && l.findIndex((x) => x.w.text === o.w.text) === i);
  const mine = !!main && main.whose === who, search = call ? phoneWay(a) : emailWays(a, buyer, d, true)[0]!;
  const mark = () => { update((w) => ({ ...w, drafts: w.drafts.map((x) => (keyOf(x) === keyOf(d) ? { ...x, sent: today() } : x)) })); note(`${call ? "Called" : "Wrote to"} ${a.name}`, "decision"); onClose(); };
  return (
    <Modal open onClose={onClose} title={`${call ? "Call" : "Email"} ${a.name}`}>
      {main ? <>
        <p className="text-lg font-semibold">{mine ? who : main.whose}</p>
        <p className="text-sm text-mute">{mine ? title : who ? `Ask for ${who}${title ? `, ${title}` : ""}` : buyer ? `Ask for the ${buyer}` : ""}</p>
        {!call && <div className="mt-4 max-h-[38dvh] overflow-y-auto rounded-xl border border-line bg-ink-2 p-4 text-sm"><p className="font-semibold">{d.subject}</p><p className="mt-2 leading-6 whitespace-pre-wrap text-zinc-300">{d.body}</p></div>}
        <a href={main.href} data-reach onClick={() => setUsed(true)} className={`${BIG} mt-4`}>{call ? <Phone size={18} className="shrink-0" aria-hidden /> : <Mail size={18} className="shrink-0" aria-hidden />} {call ? "Call" : "Email"} {main.text}</a>
        <div className="mt-3 flex flex-wrap gap-2">
          <ShimmerButton size="sm" variant="ghost" onClick={() => copyText(main.text)}><Copy size={14} /> Copy {call ? "number" : "address"}</ShimmerButton>
          <ShimmerButton size="sm" variant="ghost" onClick={() => openDraft(d)}><FileText size={14} /> {call ? "Open the script" : "Edit the email"}</ShimmerButton>
          {used && !d.sent && <ShimmerButton size="sm" onClick={mark}><Check size={14} /> Mark {call ? "called" : "sent"}</ShimmerButton>}
        </div>
      </> : find.busy ? <p className="py-6 text-center font-medium" role="status">Finding the right {call ? "number" : "address"}</p>
        : <><p className="font-semibold">{find.canLook ? `No ${call ? "number" : "address"} yet.` : `No ${call ? "number" : "address"} found.`}</p>
          {!find.canLook && <a href={search.href} target="_blank" rel="noreferrer noopener" className={`${BIG} mt-4`}><ExternalLink size={18} aria-hidden /> {search.text}</a>}</>}
      {other.length > 0 && <div className="mt-5 border-t border-line pt-4"><p className="text-sm font-semibold">Others there</p><ul className="mt-2 space-y-2 text-sm">{other.slice(0, 6).map((o) => <li key={o.w.text} className="flex flex-wrap items-baseline justify-between gap-x-4"><span className="min-w-0 text-mute">{o.who}</span><a href={o.w.href} data-reach onClick={() => setUsed(true)} className="tap font-semibold break-all text-rind hover:underline">{o.w.text}</a></li>)}</ul></div>}
      {find.canLook && !(find.busy && !main) && <LookButton {...find} />}
    </Modal>
  );
}
