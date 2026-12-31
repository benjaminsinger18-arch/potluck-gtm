import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, Check, Copy, Download, Eye, Mail, Pencil, PenLine, Reply, RotateCcw, Send, Trash2 } from "lucide-react";
import { CALL, CALL_SAY, CHANNELS, LINKEDIN, channelOf, contextFrom, draftFor, emailsFor, factsOf, followUpsOf, footer, logCall, markFigures, undoCall, nextBatch, outbox, sayName, sequenceFor, templateFrom, toCsv, toEml, toPlain, type Draft, type OutreachChannel, type ScoredAccount, type SenderProfile, voiceText, wordsToAvoid, type Brand } from "@potluck/core";
import { personalPrompt, templatePrompt, withVoice } from "@potluck/ai";
import { useWs } from "@/lib/store";
import { runPrompt, previewPrompt, splitSubject } from "@/lib/ai";
import { download, sayDay, today, cn, plural } from "@/lib/utils";
import { go } from "@/lib/router";
import { CallLog } from "@/components/CallLog";
import { Ways } from "@/components/Ways";
import { CHANNEL_ICON, CHANNEL_SAY, clearOpen, keyOf, takeOpen, templatesFor } from "@/lib/draft";
import { AskAi, copyText } from "@/components/AskAi";
import { Card, Chip, Empty, Modal, SectionTitle, Switch, Textarea, TierBadge } from "@/components/ui";
import { TemplateBox } from "@/components/TemplateBox";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";
import { FluidTabs } from "@/components/watermelon/fluid-tabs";
import { toast } from "@/components/watermelon/toast";
import { SETTINGS_SECTION } from "@/lib/openOn";

/** Blanks still to fill: ours, one left open, and any you typed, like [first name]. */
const MARK = /\[(?:verify|hypothesis)[^\]\n]*\]?|\[[a-z][a-z _]{1,40}\](?!\()/gi;
const FLAG_TEXT: Record<string, string> = {
  "missing-postal-address": "Postal address missing",
  "eu-check-lawful-basis": "EU/UK: check lawful basis",
  "only-technical-or-role-contacts": "Only role inboxes",
  "ai-rewritten": "AI rewritten",
  "missing-subject": "No subject",
};
const LIST_MAX = 200;

const LABELS: Record<string, string> = { product: "your product", valueProp: "what it does", company: "your company", sender: "your name", first_name: "their first name" };
const label = (k: string) => LABELS[k] ?? k.replace(/_/g, " ");
const countMarks = (d: Draft) => (`${d.subject}\n${d.body}`.match(MARK) ?? []).length + (d.subject.trim() || channelOf(d) !== "email" ? 0 : 1);

function marked(text: string) {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(MARK)) {
    out.push(text.slice(last, m.index));
    out.push(<mark key={m.index} className="mark">{label(m[0].replace(/^\[|\]$/g, "").replace(/^(verify|hypothesis):\s*/, ""))}</mark>);
    last = m.index! + m[0].length;
  }
  out.push(text.slice(last));
  return out;
}

const openProfile = () => { sessionStorage.setItem(SETTINGS_SECTION, "profile"); go("settings"); };
const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** The email without its last lines (name, address, opt-out), which no AI gets to touch. */
const bare = (d: Draft, p: SenderProfile) => { const f = footer(p); if (channelOf(d) !== "email") return d.body;
  // Written before the profile changed: the older lines go too, or the email would be signed twice.
  return d.body.endsWith(f) ? d.body.slice(0, -f.length) : d.body.replace(/\n\n[^\n]+\n(?:\[verify: postal address\]\n[^\n]+|[^\n]+\nNot relevant\?[^\n]*)\s*$/, ""); };
/** What an AI answered, back as a draft. */
function answered(d: Draft, answer: string, p: SenderProfile, given: string[]): Partial<Draft> {
  const sure = (t: string) => markFigures(t, [...given, d.subject, d.body, today()]), raw = splitSubject(answer), o = { subject: raw.subject && sure(raw.subject), body: sure(raw.body) }, email = channelOf(d) === "email", foot = footer(p), addr = p.postalAddress?.trim();
  if (!o.body.trim()) throw new Error("The AI's answer was empty."); // keep the message that is there
  return { ...(email && o.subject ? { subject: o.subject } : {}), body: o.body + (email && !(addr && o.body.includes(addr)) ? foot : ""), flags: [...d.flags.filter((f) => f !== "ai-rewritten"), "ai-rewritten"] };
}
function personal(d: Draft, s: ScoredAccount | undefined, ask: string, p: SenderProfile, brand: Brand) {
  const a = s?.account, who = [text(a?.fields.contact), text(a?.fields.contact_title)].filter(Boolean).join(", "), channel = channelOf(d);
  return {
    given: [d.accountName, p.company ?? "", text(a?.fields.phone), ask, p.product, p.valueProp, voiceText(brand), p.postalAddress ?? "", ...(a ? factsOf(a).map((f) => f.fact) : [])],
    pack: withVoice(personalPrompt({ channel, ask, sell: `${p.product} ${p.valueProp}`.trim(), to: `${d.accountName}${who ? `, ${who}` : ""}`, facts: a ? factsOf(a).map((f) => f.fact) : [], draft: `${channel === "email" ? `Subject: ${d.subject}\n\n` : ""}${bare(d, p)}` }), voiceText(brand)),
    ctx: { companies: [d.accountName], names: [p.senderName, text(a?.fields.contact), text(a?.fields.contact).split(" ")[0]!].filter((n) => n.length > 1) },
  };
}

function DraftLetter({ d, onSent }: { d: Draft; onSent: () => void }) {
  const { ws, scored, update, note } = useWs();
  const [live, setLive] = useState<string | null>(null);
  const [ask, setAsk] = useState("");
  const [preview, setPreview] = useState(false);
  const [editing, setEditing] = useState(false);
  const [armDelete, setArmDelete] = useState(false);
  useEffect(() => { if (!armDelete) return; const t = setTimeout(() => setArmDelete(false), 3000); return () => clearTimeout(t); }, [armDelete]);

  const s = scored.find((x) => x.account.id === d.accountId), channel = channelOf(d), email = channel === "email", a = s?.account, f = a?.fields ?? {};
  const set = (patch: Partial<Draft>) => update((w) => ({ ...w, drafts: w.drafts.map((x) => (keyOf(x) === keyOf(d) ? { ...x, ...patch } : x)) }));
  const swap = (f: (x: Draft) => Draft) => update((w) => ({ ...w, drafts: w.drafts.map((x) => (keyOf(x) === keyOf(d) ? f(x) : x)) }));
  const { pack, ctx, given } = personal(d, s, ask, ws.profile, ws.brand);

  const checks = countMarks(d);
  const banned = useMemo(() => wordsToAvoid(`${d.subject}\n${d.body}`, ws.brand), [d.subject, d.body, ws.brand]);
  const flags = d.flags.filter((x) => !x.startsWith("verify:") && !(x === "missing-subject" && d.subject.trim()));
  const icon = "inline-flex h-9 w-9 items-center justify-center rounded-lg text-mute transition hover:bg-ink-3 hover:text-zinc-100 disabled:opacity-40";

  return (
    <motion.article initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ type: "spring", stiffness: 320, damping: 30 }}
      className="panel min-w-0 rounded-2xl">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-5 py-3 md:px-8">
        <div className="flex min-w-0 basis-full items-center gap-3 sm:flex-1 sm:basis-0">
        {s && <TierBadge tier={s.tier} />}
        <div className="min-w-0 flex-1">
          <div className="truncate font-display text-lg font-bold">{d.accountName}</div>
          <div className="truncate text-xs text-mute">{(email ? `Email ${d.step}` : channel === "call" ? "Call script" : `Message ${d.step}`)}</div>
        </div>
        </div>
        <div className="flex items-center gap-0.5">
          {email && <button onClick={() => download(`${d.accountId}-step${d.step}.eml`, toEml(d, text(f.email)), "message/rfc822")} title="Download for your mail app" aria-label="Download email file" className={icon}><Mail size={16} /></button>}
          <button onClick={() => setPreview(true)} title="What the AI sees" aria-label="What the AI sees" className={icon}><Eye size={16} /></button>
          {!d.sent && <button onClick={() => { if (!armDelete) { setArmDelete(true); return; } const at = ws.drafts.findIndex((x) => keyOf(x) === keyOf(d)); update((w) => ({ ...w, drafts: w.drafts.filter((x) => keyOf(x) !== keyOf(d)) })); toast("Draft deleted", "ok", () => update((w) => (w.drafts.some((x) => keyOf(x) === keyOf(d)) ? w : { ...w, drafts: [...w.drafts.slice(0, at), d, ...w.drafts.slice(at)] }))); }}
            title={armDelete ? "Press again to delete" : "Delete"} aria-label={armDelete ? "Confirm delete draft" : "Delete draft"}
            className={cn(icon, armDelete ? "w-auto bg-flesh/10 px-2.5 text-xs font-semibold text-flesh hover:bg-flesh/15 hover:text-flesh" : "hover:text-flesh")}>
            {armDelete ? "Delete?" : <Trash2 size={16} />}
          </button>}
          <ShimmerButton size="sm" className="ml-1.5" onClick={() => copyText(email ? `Subject: ${d.subject}\n\n${d.body}` : d.body)}><Copy size={14} /> Copy</ShimmerButton>
          {!d.sent && channel !== "call" && <ShimmerButton size="sm" variant="ghost" className="ml-1.5" title="Potluck keeps the date and tells you when a follow-up is due"
            onClick={() => { set({ sent: today() }); note(`Wrote to ${d.accountName}`, "decision"); onSent(); }}><Send size={14} /> Mark sent</ShimmerButton>}
        </div>
      </header>
      {a && <div className="border-b border-line px-5 py-3 md:px-10"><Ways a={a} letter={email ? d : undefined} /></div>}

      {channel === "call" && !d.replied && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-5 py-4 md:px-10"><span className="text-sm font-semibold">How did it go?</span><div className="min-w-0 flex-1 basis-64"><CallLog name={d.accountName} onPick={(got) => { swap((x) => logCall(x, got, today())); note(`Called ${d.accountName}: ${CALL_SAY[got].toLowerCase()}`, "decision"); onSent(); }} /></div></div>
      )}
      <div className="px-5 py-6 md:px-10 md:py-8">
        {email && <textarea rows={1} readOnly={!!d.sent} value={d.subject} onChange={(e) => set({ subject: e.target.value.replace(/\n/g, " ") })} aria-label="Subject"
          className="field-sizing-content mb-5 w-full resize-none bg-transparent font-display text-xl leading-tight font-bold tracking-tight text-zinc-100 outline-none placeholder:text-zinc-500 md:text-2xl" placeholder="Subject" />}
        {live !== null ? <div aria-live="polite" className="min-h-40 max-w-[68ch] text-[15px] leading-7 whitespace-pre-wrap break-words text-zinc-200">{live}<span className="animate-pulse text-rind">▍</span></div>
          : editing ? <textarea autoFocus value={d.body} onChange={(e) => set({ body: e.target.value })} onBlur={() => setEditing(false)} onKeyDown={(e) => e.key === "Escape" && setEditing(false)} aria-label="Body"
              className="field-sizing-content -m-3 min-h-60 w-[calc(100%+1.5rem)] max-w-[calc(68ch+1.5rem)] resize-none rounded-lg bg-ink-3/60 p-3 text-[15px] leading-7 text-zinc-200 outline-none" />
          : d.sent ? <div className="max-w-[68ch] text-[15px] leading-7 whitespace-pre-wrap break-words text-zinc-200">{channel === "call" ? script(d.body) : marked(d.body)}</div>
          : <div role="button" tabIndex={0} aria-label="Edit body" onClick={() => setEditing(true)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setEditing(true); } }}
              className="group relative -m-3 max-w-[calc(68ch+1.5rem)] cursor-text rounded-lg p-3 text-[15px] leading-7 whitespace-pre-wrap break-words text-zinc-200 transition hover:bg-ink-3/40 focus-visible:ring-2 focus-visible:ring-rind/40 focus-visible:outline-none">
              {channel === "call" ? script(d.body) : marked(d.body)}
              <Pencil size={13} className="absolute top-3 right-3 text-mute opacity-0 transition group-hover:opacity-100" aria-hidden />
            </div>}
      </div>

      {d.sent && d.calls?.length ? (
        <footer className="flex flex-wrap items-end justify-between gap-3 border-t border-line px-5 py-4 text-sm md:px-10">
          <ul aria-label="Calls" className="min-w-40 divide-y divide-line">{d.calls.map((c, i) => <li key={i} className="flex justify-between gap-6 py-1.5"><span className={cn("font-semibold", c.got === "answered" && "text-rind")}>{CALL_SAY[c.got]}</span><span className="text-mute">{sayDay(c.on)}</span></li>)}</ul>
          <button type="button" className="tap text-xs font-semibold text-mute hover:text-fg" onClick={() => swap(undoCall)}>Undo last call</button>
        </footer>
      ) : d.sent ? (
        <footer className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line px-5 py-4 text-sm md:px-10">
          <span className="inline-flex items-center gap-1.5 font-semibold text-rind"><Check size={15} /> {channel === "call" ? "Called" : "Sent"} {sayDay(d.sent)}{d.replied && `, replied ${sayDay(d.replied)}`}</span>
          {!d.replied && <ShimmerButton size="sm" onClick={() => { set({ replied: today() }); note(`${d.accountName} replied`, "decision"); toast("Nice. No more follow-ups for them."); }}><Reply size={14} /> They replied</ShimmerButton>}
          <button type="button" className="tap ml-auto text-xs font-semibold text-mute hover:text-fg" onClick={() => { if (d.replied) set({ replied: undefined }); else { set({ sent: undefined }); toast("Back in Drafts", "info"); } }}>{d.replied ? "Undo reply" : channel === "call" ? "Not called" : "Not sent"}</button>
        </footer>
      ) : <footer className="space-y-3 border-t border-line px-5 py-4 text-sm md:px-10">
        <AskAi value={ask} onChange={setAsk} label="Tell AI what to change" placeholder="Shorter. Mention their new branch." button="Rewrite" pack={pack} ctx={ctx} onLive={setLive}
          onAnswer={(t) => { set(answered(d, t, ws.profile, given)); setAsk(""); toast("Rewritten. Give it a quick read."); }} />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          {checks > 0
            ? <span className="mark font-semibold">{checks} to check</span>
            : <span className="inline-flex items-center gap-1.5 font-semibold text-rind"><Check size={15} /> Ready to {channel === "call" ? "call" : "copy"}</span>}
          <span className="text-xs text-mute tabular-nums">{plural(d.body.split(/\s+/).filter(Boolean).length, "word")}</span>
          {banned.length > 0 && <span className="inline-flex items-center gap-1.5 text-xs text-mute"><AlertTriangle size={13} className="shrink-0 text-peach" /> Words you avoid: {banned.slice(0, 4).join(", ")}</span>}
          {flags.map((x) => <span key={x} className="inline-flex items-center gap-1.5 text-xs text-mute"><AlertTriangle size={13} className="shrink-0 text-peach" /> {FLAG_TEXT[x.split(":")[0]!] ?? x}</span>)}
        </div>
      </footer>}

      <Modal open={preview} onClose={() => setPreview(false)} title="What the AI sees" wide>
        <p className="mb-3 text-sm text-mute">Privacy shield {ws.piiShield ? "on" : "off"}</p>
        <Textarea readOnly value={previewPrompt(ws, pack, ctx)} aria-label="AI prompt preview" className="min-h-72 text-xs" />
      </Modal>
    </motion.article>
  );
}

/** A call script: a short line on its own above the words to say is a heading. */
function script(body: string) {
  return body.split("\n").map((line, i, all) => {
    const head = !!line.trim() && line.length < 30 && !/[.?!:"-]/.test(line) && (i === 0 || !all[i - 1]!.trim()) && !!all[i + 1]?.trim();
    return <span key={i} className={cn("block min-h-4", head && "pt-1 font-display text-base font-bold text-rind")}>{head ? line : marked(line)}</span>;
  });
}

const ASK_HINT: Record<OutreachChannel, string> = { email: "Short and friendly. Ask one question.", linkedin: "Casual, like a text to a friend.", call: "Relaxed. Get to the point fast." };
const TAB_KEY = "potluck:draft-channel";

export function Drafts() {
  const { ws, scored, update, note } = useWs();
  const [first] = useState(takeOpen);
  useEffect(clearOpen, []);
  const [channel, setChannelState] = useState<OutreachChannel>(() => { const c = first.channel ?? sessionStorage.getItem(TAB_KEY); return CHANNELS.find((x) => x.id === c)?.id ?? "email"; });
  const setChannel = (c: string) => { setChannelState(c as OutreachChannel); setSel(null); setTab((t) => (t === "sent" ? "drafts" : t)); try { sessionStorage.setItem(TAB_KEY, c); } catch { /* storage off */ } };
  const [tab, setTab] = useState(first.sent ? "sent" : "drafts");
  const [seq, setSeq] = useState(false);
  const [sel, setSel] = useState<string | null>(first.key ?? null);
  const [writing, setWriting] = useState<{ done: number; total: number } | null>(null);
  const stop = useRef(false), halt = useRef<() => void>(() => {});
  useEffect(() => () => { stop.current = true; }, []);
  const live = useRef(ws.drafts);
  live.current = ws.drafts;
  const mine = ws.drafts.filter((d) => channelOf(d) === channel), email = channel === "email", hasAi = ws.ai.kind !== "none" && ws.ai.kind !== "copy";
  const [each, setEach] = useState(true);
  // After a delete, stay where you were in the list instead of jumping to the top.
  const spot = useRef(0), all = outbox(ws.drafts, today()), of = (id: string) => ({ todo: all.todo.filter((t) => channelOf(t.draft) === id), sent: all.sent.filter((d) => channelOf(d) === id) }), box = of(channel), when = new Map(box.todo.map((t) => [keyOf(t.draft), t]));
  const list = tab === "sent" ? box.sent : box.todo.map((t) => t.draft), found = list.findIndex((d) => keyOf(d) === sel), now = box.todo.filter((t) => t.state !== "later").length;
  // What the Dashboard calls "To send", split by kind. Counted together: a reply by email also ends the calls.
  const ready = new Map(CHANNELS.map((c) => [c.id, of(c.id).todo.filter((t) => t.state !== "later").length]));
  const current = list[found >= 0 ? found : Math.min(sel ? spot.current : 0, Math.max(0, list.length - 1))];
  if (found >= 0) spot.current = found;
  // Emails written before you added your name or address get them now.
  useEffect(() => {
    const p = ws.profile, addr = p.postalAddress?.trim(), who = [p.senderName, p.company].map((x) => x?.trim()).filter(Boolean).join(", ");
    const late = (d: Draft) => !d.sent && channelOf(d) === "email" && ((!!addr && (d.body.includes("[verify: postal address]") || d.flags.includes("missing-postal-address"))) || (!!who && d.body.includes("[verify: your name]")));
    if (!ws.drafts.some(late)) return;
    update((w) => ({ ...w, drafts: w.drafts.map((d) => (!late(d) ? d : {
      ...d, body: d.body.replace("[verify: postal address]", () => addr || "[verify: postal address]").replace("[verify: your name]", () => who || "[verify: your name]"),
      flags: addr ? d.flags.filter((f) => f !== "missing-postal-address") : d.flags,
    })) }));
  }, [ws.drafts, ws.profile, update]);
  const batch = nextBatch(scored, new Set(mine.map((d) => d.accountId)), ws.batchCap);
  const missing = [!ws.profile.product?.trim() && "product", email ? !ws.profile.postalAddress?.trim() && "postal address" : !ws.profile.senderName?.trim() && channel === "call" && "your name"].filter(Boolean) as string[];
  const toCheck = list.filter((d) => countMarks(d) > 0).length;
  const ask = ws.ask[channel] ?? "", templates = templatesFor(ws, channel), more = email ? 1 + followUpsOf(ws.sequence).length : channel === "linkedin" ? 2 : 0;
  const sell = `${ws.profile.product} ${ws.profile.valueProp}`.trim();

  const [showing, setShowing] = useState(LIST_MAX);

  const make = async () => {
    const ctx = contextFrom(ws.icp);
    const out = batch.flatMap((s) => (seq && more ? (email ? emailsFor(s, templates, ws.sequence, ws.profile, ctx) : sequenceFor(s, ws.linkedin, ws.profile, ctx, channel)) : [draftFor(s, email ? templates : templates.slice(0, 1), ws.profile, 1, ctx, channel)]));
    if (!out.length) return;
    update((w) => ({ ...w, drafts: [...out, ...w.drafts] }));
    setSel(keyOf(out[0]!)); setTab("drafts");
    note(`Drafted ${plural(batch.length, "account")}, ${CHANNELS.find((c) => c.id === channel)!.label}${seq && more ? ` (${more}-step sequences)` : ""}`);
    if (!hasAi || !each) { toast(`${plural(out.length, "draft")}. Nothing sent.`); return; }
    // The drafts are already there, filled from the template. AI then rewrites them one by one, so a stop or a busy AI loses nothing.
    stop.current = false;
    let next = 0, done = 0, kept = 0, bad = "";
    // Stop means now: an answer still on its way is dropped.
    const stopped = new Promise<null>((ok) => { halt.current = () => { stop.current = true; ok(null); }; });
    setWriting({ done, total: out.length });
    const worker = async () => {
      while (next < out.length && !stop.current && !bad) {
        const d = out[next++]!, { pack, ctx: hide, given } = personal(d, batch.find((s) => s.account.id === d.accountId), ask, ws.profile, ws.brand);
        try {
          const said = await Promise.race([runPrompt(ws, pack, hide), stopped]);
          if (said === null || stop.current) return;
          const patch = answered(d, said, ws.profile, given);
          // Leaves it alone if you edited it meanwhile.
          const same = (x: Draft) => keyOf(x) === keyOf(d) && x.body === d.body && x.subject === d.subject;
          if (!live.current.some(same)) { kept++; continue; }
          update((w) => ({ ...w, drafts: w.drafts.map((x) => (same(x) ? { ...x, ...patch } : x)) }));
          setWriting({ done: ++done, total: out.length });
        } catch (e) { bad = (e as Error).message; }
      }
    };
    await Promise.all([worker(), worker()]);
    setWriting(null);
    toast(bad || stop.current ? `AI wrote ${done}. The rest use your template.${bad ? ` ${bad}` : ""}` : `${plural(done, "draft")}. ${kept ? `${kept} kept your edit.` : "Nothing sent."}`, bad || stop.current ? "info" : "ok");
  };
  const exportCsv = () => download(`potluck-drafts-${today()}.csv`, "\uFEFF" + toCsv([["account", "step", "template", "subject", "body", "flags", "channel", "sent", "replied", "calls"], ...ws.drafts.map((d) => [d.accountName, d.step, d.templateId, d.subject, d.body, d.flags.join(" "), channelOf(d), d.sent ?? "", d.replied ?? "", (d.calls ?? []).map((c) => `${c.on} ${CALL_SAY[c.got]}`).join("; ")])]), "text/csv");

  /** One template of your own, used for everyone until you remove it. */
  const useTemplate = (answer: string) => {
    const t = templateFrom(answer);
    if (!t.body) { toast("That answer was empty.", "err"); return; }
    update((w) => (email
      ? { ...w, templates: [{ id: "mine", label: "Yours", when: { field: "name" }, subject: t.subject || "Question for {{name}}", body: t.body }, ...w.templates.filter((x) => x.id !== "mine")] }
      : { ...w, [channel]: w[channel].map((x, i) => (i ? x : { ...x, body: t.body })) }));
    setTab("templates");
    toast("Template ready");
  };
  const own = templates.find((t) => t.id === "mine"), start = channel === "call" ? CALL : LINKEDIN;
  const changed = email ? !!own : JSON.stringify(templates) !== JSON.stringify(start);
  const reset = () => { update((w) => (email ? { ...w, templates: w.templates.filter((t) => t.id !== "mine") } : { ...w, [channel]: structuredClone(start) })); toast("Back to the standard template"); };
  const groups: { key: "templates" | "sequence" | "linkedin" | "call"; title: string }[] = email ? [{ key: "templates", title: "First email" }, { key: "sequence", title: "Follow-ups" }] : [{ key: channel, title: channel === "call" ? "Script" : "Messages" }];

  // There are drafts: they are what you came for, so this card shrinks and the wording box waits under Templates.
  const slim = mine.length > 0 && !writing;
  const sound = (
        <div>
          <div className="mb-1.5 text-sm font-semibold">How should it sound?</div>
          <AskAi value={ask} onChange={(v) => update((w) => ({ ...w, ask: { ...w.ask, [channel]: v } }))} label="How should it sound?" placeholder={ASK_HINT[channel]} button="Make template"
            pack={withVoice(templatePrompt({ channel, ask, sell, now: changed ? toPlain(`${email ? `Subject: ${own!.subject}\n\n` : ""}${(own ?? templates[0]!).body}`) : undefined }), voiceText(ws.brand))} onAnswer={useTemplate} />
        </div>
  );
  // Wrote only the first message, and no reply yet: follow-ups can still be added.
  const late = more ? mine.filter((d) => d.step === 1 && !mine.some((x) => x.accountId === d.accountId && x.step > 1) && !ws.drafts.some((x) => x.accountId === d.accountId && x.replied) && scored.some((x) => x.account.id === d.accountId)) : [];
  const addFollowUps = () => {
    const ctx = contextFrom(ws.icp);
    const out = late.flatMap((d) => {
      const s = scored.find((x) => x.account.id === d.accountId)!;
      return (email ? emailsFor(s, templates, ws.sequence, ws.profile, ctx) : sequenceFor(s, ws.linkedin, ws.profile, ctx, channel)).slice(1)
        .map((x) => (email && d.subject.trim() && /^re:/i.test(x.subject) ? { ...x, subject: `Re: ${d.subject}` } : x));
    });
    const by = new Map<string, Draft[]>();
    for (const x of out) by.set(x.accountId, [...(by.get(x.accountId) ?? []), x]);
    update((w) => ({ ...w, drafts: w.drafts.flatMap((d) => (channelOf(d) === channel && d.step === 1 ? [d, ...(by.get(d.accountId) ?? [])] : [d])) }));
    note(`Added ${plural(out.length, "follow-up")}`);
    toast(`${plural(out.length, "follow-up")} added`);
    setTab("drafts");
  };

  return (
    <div>
      <SectionTitle title="Drafts" doc="drafts"
        right={<ShimmerButton variant="ghost" onClick={exportCsv} disabled={!ws.drafts.length}><Download size={16} /> Export CSV</ShimmerButton>} />

      <FluidTabs active={channel} onChange={setChannel} className="mb-5"
        tabs={CHANNELS.map((c) => { const Icon = CHANNEL_ICON[c.id]; return { id: c.id, label: ready.get(c.id) ? `${CHANNEL_SAY[c.id]} ${ready.get(c.id)}` : CHANNEL_SAY[c.id], icon: <Icon size={16} className="max-sm:hidden" aria-hidden /> }; })} />

      <Card className={cn("mb-5", slim ? "space-y-3 py-3" : "space-y-5")}>
        {!slim && sound}
        <div className={cn("flex flex-wrap items-center gap-x-6 gap-y-4", !slim && "border-t border-line pt-5")}>
          <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
            <div className="flex items-baseline gap-2">
              {batch.length ? <><span className={cn("font-display font-bold tabular-nums", slim ? "text-xl" : "text-3xl")}>{batch.length}</span><span className="text-sm text-mute">{batch.length === 1 ? "best one" : "best ones"} next{slim && <span className="max-sm:hidden">: {batch.slice(0, 2).map((s) => sayName(s.account.name)).join(", ")}{batch.length > 2 && ` +${batch.length - 2}`}</span>}</span></>
                : <span className="font-display text-xl font-bold">{mine.length ? "All drafted" : "No one to write to yet"}</span>}
            </div>
            {!slim && batch.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">{batch.slice(0, 4).map((s) => <Chip key={s.account.id}>{sayName(s.account.name)}</Chip>)}{batch.length > 4 && <Chip>+{batch.length - 4}</Chip>}</div>
            )}
          </div>
          {(!slim || batch.length > 0) && more > 0 && <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium"><Switch on={seq} onChange={setSeq} label={`${more}-step sequence`} /> Follow-ups</label>}
          {(!slim || batch.length > 0) && hasAi && <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium"><Switch on={each} onChange={setEach} label="AI writes each one" /> AI writes each</label>}
          {writing
            ? <ShimmerButton size="lg" variant="ghost" onClick={() => halt.current()}>Writing {writing.done}/{writing.total}. Stop</ShimmerButton>
            : slim ? <span className="flex flex-wrap gap-2">
                {late.length > 0 && <ShimmerButton size="sm" variant="ghost" onClick={addFollowUps}><Reply size={14} /> Add follow-ups for {late.length}</ShimmerButton>}
                {batch.length > 0 && <ShimmerButton size="sm" onClick={() => void make()}><PenLine size={14} /> Draft {batch.length}</ShimmerButton>}
              </span>
            : <ShimmerButton size="lg" onClick={() => void make()} disabled={!batch.length}><PenLine size={18} /> Draft {batch.length || ""}</ShimmerButton>}
        </div>
        {missing.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-ink-3 px-3 py-2 text-sm text-zinc-300">
            <AlertTriangle size={14} className="shrink-0 text-peach" /> Missing {missing.join(" and ")}
            <button className="-my-1 ml-auto px-2 py-1 font-semibold text-rind hover:underline" onClick={openProfile}>Add</button>
          </div>
        )}
      </Card>

      <FluidTabs active={tab} onChange={setTab} className="mb-4"
        tabs={[{ id: "drafts", label: `Drafts ${box.todo.length}` }, ...(box.sent.length || tab === "sent" ? [{ id: "sent", label: `${channel === "call" ? "Called" : "Sent"} ${box.sent.length}` }] : []), { id: "templates", label: "Templates" }]} />

      {tab !== "templates" ? (
        list.length === 0 ? <Empty title={tab === "sent" ? "Nothing sent yet" : box.sent.length ? "All sent" : "No drafts yet"} action={!batch.length && <ShimmerButton variant="ghost" onClick={() => go("scoring")}>Tune ranking</ShimmerButton>}>{batch.length ? "Press Draft above." : "Drafts go to Group A and B."}</Empty> : (
          <div className="grid items-start gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
            <div className="panel min-w-0 rounded-2xl p-1.5">
              <div className="flex items-center justify-between px-3 pt-1.5 pb-2 text-xs text-mute">
                <span>{tab !== "sent" && now < list.length ? `${now} to ${channel === "call" ? "call" : "send"}, ${list.length - now} later` : plural(list.length, tab !== "sent" ? "draft" : channel === "call" ? "call" : "message")}</span>
                <span>{tab === "sent" ? `${list.filter((d) => d.replied).length} ${channel === "call" ? "answered" : "replied"}` : toCheck ? <span className="mark">{toCheck} to check</span> : "All ready"}</span>
              </div>
              <ul className="max-h-[40vh] overflow-y-auto lg:max-h-[68vh]" aria-label="Drafts">
                {list.slice(0, showing).map((d) => {
                  const k = keyOf(d);
                  const on = current ? k === keyOf(current) : false;
                  const n = d.sent ? 0 : countMarks(d), t = when.get(k);
                  return (
                    <li key={k}>
                      <button onClick={() => setSel(k)} aria-current={on ? "true" : undefined} className={cn("relative w-full rounded-xl px-3 py-2.5 text-left", on ? "text-fg" : "hover:bg-ink-3")}>
                        {on && <motion.span layoutId="draft-sel" className="absolute inset-0 rounded-xl bg-rind/10 shadow-[inset_3px_0_0_var(--rind)]" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                        <span className="relative flex items-center justify-between gap-2">
                          <span className="truncate font-semibold" title={d.accountName}>{sayName(d.accountName)}</span>
                          {d.sent && (tab === "sent" || t?.state !== "due") ? <span className={cn("shrink-0 text-xs font-semibold", d.replied ? "text-rind" : "text-mute")}>{d.calls?.length ? `${CALL_SAY[d.calls.at(-1)!.got]} ${sayDay(d.sent)}` : d.replied ? "Replied" : sayDay(d.sent)}</span>
                            : t?.state === "due" ? <span className={cn("shrink-0 rounded-full px-1.5 text-[11px] font-semibold", "bg-rind/12 text-rind")}>Due</span>
                            : t?.on ? <span className="shrink-0 text-xs font-semibold text-mute">{sayDay(t.on)}</span>
                            : n ? <span className={cn("shrink-0 rounded-full px-1.5 text-[11px] font-semibold tabular-nums", "bg-ink-3 text-zinc-300")}>{n}</span>
                            : <Check size={14} className="shrink-0 text-rind" aria-label="Ready" />}
                        </span>
                        <span className={cn("relative block truncate text-sm", on ? "text-zinc-300" : "text-mute")}>{d.step > 1 ? `${d.step}. ` : ""}{email ? d.subject : channel === "call" ? listLine(scored, d) : d.body.replace(/\s+/g, " ").slice(0, 80)}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {list.length > showing && <button type="button" onClick={() => setShowing(showing + LIST_MAX)} className="w-full px-3 py-2 text-left text-xs font-semibold text-rind hover:underline">Show {Math.min(LIST_MAX, list.length - showing)} more</button>}
            </div>
            <AnimatePresence mode="wait">{current && <DraftLetter key={keyOf(current)} d={current} onSent={() => { const k = keyOf(current), next = Math.max(0, now - (when.get(k)?.state === "later" ? 0 : 1)); toast(`${channel === "call" ? "Call saved" : "Marked sent"}. ${next ? `${next} to go` : "That's everyone for now"}.`, "ok", () => { update((w) => ({ ...w, drafts: w.drafts.map((x) => (keyOf(x) === k ? (x.calls?.length ? undoCall(x) : { ...x, sent: undefined }) : x)) })); setSel(k); }); }} />}</AnimatePresence>
          </div>
        )
      ) : (
        <div className="space-y-8">
          {slim && <Card>{sound}</Card>}
          <p className="text-sm text-mute">Green parts fill themselves in, like [city]. {changed && <button className="inline-flex items-center gap-1 font-semibold text-rind hover:underline" onClick={reset}><RotateCcw size={13} aria-hidden /> Use the standard one</button>}</p>
          {groups.map(({ key: group, title }) => (
            <section key={group}>
              <h3 className="mb-3 font-display text-lg font-bold">{title}</h3>
              <div className={cn("grid gap-3", group !== "call" && "lg:grid-cols-2")}>
                {ws[group].map((t, idx) => (group === "sequence" && t.id === "s1" ? null :
                  <Card key={t.id}>
                    <div className="mb-2 flex flex-wrap items-center gap-2"><span className="font-semibold">{group === "sequence" ? `${followUpsOf(ws.sequence).indexOf(t) + 2}. ${t.label.replace(/^\d+\s*[·.]\s*/, "")}` : t.label}</span>{t.id === "mine" ? <Chip>used for everyone</Chip> : t.when && !t.when.hook && <Chip>if {t.when.list ? `${t.when.list} found` : t.when.field}</Chip>}</div>
                    {email && <div className="mb-2"><TemplateBox line value={t.subject} onChange={(v) => update((w) => ({ ...w, [group]: w[group].map((x, j) => (j === idx ? { ...x, subject: v } : x)) }))} label={`${t.label} subject`} /></div>}
                    <TemplateBox value={t.body} onChange={(v) => update((w) => ({ ...w, [group]: w[group].map((x, j) => (j === idx ? { ...x, body: v } : x)) }))} label={`${t.label} body`} />
                  </Card>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

/** Who to ask for and the number, for the call list. */
function listLine(scored: ScoredAccount[], d: Draft) {
  const f = scored.find((s) => s.account.id === d.accountId)?.account.fields ?? {};
  return [text(f.contact), text(f.phone)].filter(Boolean).join(", ") || "No number yet";
}
