import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { Check, Copy, ExternalLink, FileText, Mail, Phone } from "lucide-react";
import { CALL_SAY, logCall, type CallResult, type ScoredAccount } from "@potluck/core";
import { ensureDraft, openDraft, keyOf } from "@/lib/draft";
import { useLookup } from "@/lib/lookup";
import { MAIL_APPS, composeTo, mailApp, mailAppPicked, onReach, openedOne, setMailApp, telFor, voiceFor, type ReachAsk } from "@/lib/motion-out";
import { buyerOf, emailWays, othersAt, phoneWay, phoneWays, type Way } from "@/lib/reach";
import { useWs } from "@/lib/store";
import { cn, today } from "@/lib/utils";
import { copyText } from "./AskAi";
import { Modal } from "./ui";
import { CallLog } from "./CallLog";
import { Face } from "./Face";
import { Logo } from "./Logo";
import { LookButton } from "./Ways";
import { toast } from "./watermelon/toast";
import { ShimmerButton } from "./watermelon/shimmer-button";

const ScanCode = lazy(() => import("./ScanCode"));
const BIG = "inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-rind px-5 py-2.5 text-center font-semibold break-words text-on-rind hover:brightness-110";
/** A phone or tablet: it can call by itself. */
const canDial = () => matchMedia("(pointer: coarse)").matches;

/** One press from a row to the person: the number to call and whose it is, or the email to them, ready to send. */
function ReachDialog({ s, channel, pick, onClose }: { s: ScoredAccount; channel: "call" | "email"; pick?: ReachAsk["way"]; onClose: () => void }) {
  const { ws, scored, update, note } = useWs(), now = scored.find((x) => x.account.id === s.account.id) ?? s, a = now.account, buyer = buyerOf(ws, a), call = channel === "call";
  const [made] = useState(() => ensureDraft(update, ws, s, channel)), d = ws.drafts.find((x) => keyOf(x) === keyOf(made)) ?? made, [used, setUsed] = useState(false);
  const who = String(a.fields.contact ?? "").trim(), title = String(a.fields.contact_title ?? "").trim(), [app, setApp] = useState(mailApp), [chosen, choose] = useState(pick?.text);
  const ways = call ? phoneWays(a) : emailWays(a, buyer, d), best = ways[0], find = useLookup(a, best?.whose === who && !!who, true);
  const all: Way[] = [...ways, ...othersAt(a, call ? undefined : d).flatMap((o) => o.ways.filter((w) => w.href.startsWith(call ? "tel:" : "mailto:")).map((w) => ({ ...w, whose: o.who })))].filter((w, i, l) => l.findIndex((x) => x.text === w.text) === i);
  const main = all.find((w) => w.text === chosen) ?? best, other = all.filter((w) => w !== main);
  const mine = !!main && main.whose === who, search = call ? phoneWay(a) : emailWays(a, buyer, d, true)[0]!, form = !!main && /^https?:/.test(main.href);
  const said = !main ? "" : mine ? title : main.whose?.includes(", ") ? "" : who ? `Ask for ${who}${title ? `, ${title}` : ""}` : buyer ? `Ask for the ${buyer}` : "";
  const mark = () => { update((w) => ({ ...w, drafts: w.drafts.map((x) => (keyOf(x) === keyOf(d) ? { ...x, sent: today() } : x)) })); note(`Wrote to ${a.name}`, "decision"); onClose(); };
  const log = (got: CallResult) => { update((w) => ({ ...w, drafts: w.drafts.map((x) => (keyOf(x) === keyOf(d) ? logCall(x, got, today()) : x)) })); note(`Called ${a.name}: ${CALL_SAY[got].toLowerCase()}`, "decision"); toast(got === "answered" ? "Saved. No more follow-ups for them." : "Saved. It comes back in 2 days."); onClose(); };
  const did = () => setUsed(true), left = () => { openedOne({ key: keyOf(d), id: a.id, name: who || a.name, channel: "email" }); setTimeout(onClose, 0); }, away = { target: "_blank", rel: "noreferrer noopener" }, phone = canDial();
  // A colleague's email shouldn't start with somebody else's name.
  const first = main && !mine && main.whose?.includes(", ") ? main.whose.split(" ")[0]! : "", letter = first ? { subject: d.subject, body: d.body.replace(/^(Hi|Hello|Hey) [^\n,]+/, `$1 ${first}`) } : d;
  return (
    <Modal open onClose={onClose} title={`${call ? "Call" : "Email"} ${a.name}`}>
      {main ? <>
        <div className="flex items-center gap-3">{mine && <Face a={a} className="size-12 text-sm" />}<div className="min-w-0"><p className="text-lg leading-tight font-semibold">{mine ? who : main.whose}</p>
        {said && <p className="text-sm text-mute">{said}</p>}</div></div>
        {call ? <div className="mt-4 flex flex-wrap items-center gap-5">
          <div className="min-w-0 flex-1 basis-56">
            <p className="font-display text-3xl font-bold tracking-tight whitespace-nowrap tabular-nums">{main.text}</p>
            {phone ? <a href={telFor(main.text)} data-reach onClick={did} className={`${BIG} mt-4`}><Phone size={18} className="shrink-0" aria-hidden /> Call now</a>
              : <a href={voiceFor(main.text)} data-reach onClick={did} {...away} className={`${BIG} mt-4`}><Phone size={18} className="shrink-0" aria-hidden /> Call with Google Voice</a>}
          </div>
          {!phone && <figure className="mx-auto shrink-0 text-center"><Suspense fallback={<div className="size-32 rounded-xl bg-white" />}><ScanCode value={telFor(main.text)} label={`Scan to call ${main.text}`} /></Suspense><figcaption className="mt-1.5 text-xs text-mute">Scan to call from your phone</figcaption></figure>}
        </div> : form ? <a href={main.href} data-reach onClick={() => { left(); void copyText(d.body, "Message copied. Paste it in their form."); }} {...away} className={`${BIG} mt-4`}><ExternalLink size={18} className="shrink-0" aria-hidden /> Open their contact form</a> : <>
          <p className="mt-1 font-semibold break-all">{main.text}</p>
          <a href={composeTo(app, main.text, letter)} data-reach onClick={() => { setMailApp(app); left(); }} {...(app === "app" ? {} : away)} className={`${BIG} mt-4`}><Mail size={18} className="shrink-0" aria-hidden /> Open in {MAIL_APPS.find((m) => m.id === app)!.label}</a>
          <div role="group" aria-label="Where to write it" className="mt-2 flex justify-center gap-1 text-xs">{MAIL_APPS.map((m) => <button key={m.id} type="button" aria-pressed={m.id === app} onClick={() => { setApp(m.id); setMailApp(m.id); }} className={cn("tap rounded-lg px-2.5 py-1 font-medium", "inline-flex items-center gap-1.5", m.id === app ? "bg-ink-3 text-fg" : "text-mute hover:text-fg")}><Logo id={m.id} size={14} /> {m.label}</button>)}</div>
        </>}
        <div className="mt-4 max-h-[34dvh] overflow-y-auto rounded-xl border border-line bg-ink-2 p-4 text-sm">{!call && <p className="mb-2 font-semibold">{d.subject}</p>}<p className="leading-6 whitespace-pre-wrap text-zinc-300">{letter.body}</p></div>
        <div className="mt-3 flex flex-wrap gap-2">
          {!form && <ShimmerButton size="sm" variant="ghost" onClick={() => { did(); void copyText(main.text); }}><Copy size={14} /> Copy {call ? "number" : "address"}</ShimmerButton>}
          <ShimmerButton size="sm" variant="ghost" onClick={() => { onClose(); openDraft(d); }}><FileText size={14} /> Edit the {call ? "script" : "email"}</ShimmerButton>
          {!call && used && !d.sent && <ShimmerButton size="sm" onClick={mark}><Check size={14} /> Mark sent</ShimmerButton>}
        </div>
        {call && <div className="mt-4 border-t border-line pt-4"><p className="mb-2 text-sm font-semibold">How did it go?</p><CallLog name={a.name} onPick={log} /></div>}
      </> : find.busy ? <div className="py-6 text-center" role="status"><p className="font-medium">Finding the {buyer || "right person"}</p><p className="mx-auto mt-1 max-w-sm text-sm text-mute">Sends only the name, town and web address.</p></div>
        : <><p className="font-semibold">No {call ? "number" : "address"} found.</p>
          <a href={search.href} data-reach {...away} className={`${BIG} mt-4`}><ExternalLink size={18} aria-hidden /> {search.text}</a></>}
      {main && find.busy && <p className="mt-4 text-sm text-mute" role="status">Still looking for somebody's own {call ? "number" : "address"}</p>}
      {other.length > 0 && <div className="mt-5 border-t border-line pt-4"><p className="text-sm font-semibold">Others there</p><ul className="mt-2 space-y-2 text-sm">{other.slice(0, 6).map((w) => <li key={w.text} className="flex flex-wrap items-baseline justify-between gap-x-4"><span className="min-w-0 text-mute">{w.whose}</span><button type="button" onClick={() => choose(w.text)} className="tap text-left font-semibold break-all text-rind hover:underline">{w.text}</button></li>)}</ul></div>}
      {find.canLook && !find.busy && <LookButton {...find} />}
    </Modal>
  );
}

/** Listens for a press on any call or email icon, wherever it is. */
export function ReachHost() {
  const { ws, scored, update, demo } = useWs(), [ask, setAsk] = useState<ReachAsk | null>(null), s = ask && scored.find((x) => x.account.id === ask.id);
  // Their own address is known and you've picked your mail: the icon opens the finished email, with no box in between.
  const straight = (x: ReachAsk) => {
    const s = scored.find((y) => y.account.id === x.id), who = String(s?.account.fields.contact ?? "").trim();
    if (!s || demo || x.channel !== "email" || !who || !mailAppPicked()) return false;
    const best = emailWays(s.account, buyerOf(ws, s.account))[0];
    if (!best?.known || best.whose !== who || (x.way && x.way.text !== best.text)) return false;
    const d = ensureDraft(update, ws, s, "email"), app = mailApp();
    if (d.sent) return false;
    const url = composeTo(app, best.text, d);
    if (app === "app") location.href = url; else window.open(url, "_blank", "noopener");
    openedOne({ key: keyOf(d), id: s.account.id, name: who, channel: "email" });
    return true;
  };
  const go = useRef(straight); go.current = straight;
  useEffect(() => onReach((x) => { if (!go.current(x)) setAsk(x); }), []);
  return ask && s ? <ReachDialog key={`${ask.id} ${ask.channel}`} s={s} channel={ask.channel} pick={ask.way} onClose={() => setAsk(null)} /> : null;
}
