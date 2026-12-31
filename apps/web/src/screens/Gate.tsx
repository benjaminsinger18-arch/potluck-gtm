import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Eye, EyeOff, Gift, ShieldCheck, Cpu, Info } from "lucide-react";
import { FaGithub as Github } from "react-icons/fa";
import { passwordOk, strength } from "@potluck/core";
import * as vault from "@/lib/vault";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";
import { Input, Modal, field } from "@/components/ui";
import { toast } from "@/components/watermelon/toast";
import { cn } from "@/lib/utils";
import seeker from "@/art/seeker.webp";
import seekerSmall from "@/art/seeker-s.webp";
import { CAN_RESET, REPO_URL, docUrl } from "@/lib/meta";

const FACTS = [
  { icon: Gift, text: "Free" },
  { icon: ShieldCheck, text: "Stays on your device" },
  { icon: Cpu, text: "Any AI, or none" },
];
const STRENGTH = ["bg-flesh", "bg-[#f5933a]", "bg-[#f6c443]", "bg-rind"];

export function Gate({ mode, onOpen, onLook, onNuked, onExists }: { mode: "new" | "locked"; onOpen: () => Promise<void> | void; onLook: () => Promise<void> | void; onNuked: () => void; onExists?: () => void }) {
  const [pass, setPass] = useState("");
  const [pass2, setPass2] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [looking, setLooking] = useState(false);
  const [err, setErr] = useState("");
  const [shake, setShake] = useState(0);
  const [nukeOpen, setNukeOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const typedOk = typed.trim().toLowerCase() === "delete";
  const closeNuke = () => { setNukeOpen(false); setTyped(""); };
  const [nuking, setNuking] = useState(false);
  const isNew = mode === "new";
  const [email, setEmail] = useState("");
  const [hint, setHint] = useState<string | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  useEffect(() => { if (CAN_RESET && !isNew) void vault.resetHint().then(setHint, () => undefined); }, [isNew]);
  const s = strength(pass), box = useRef<HTMLInputElement>(null);

  // Keep a wrong password, selected, so one typo is quick to fix. After the shake: it rebuilds the box.
  useEffect(() => { if (shake && !isNew) box.current?.select(); }, [shake, isNew]);

  const fail = (msg: string) => { setErr(msg); setShake((x) => x + 1); };

  const submit = async () => {
    if (busy) return;
    setErr("");
    // A password the browser filled in can be in the box before React hears about it.
    const typedIn = box.current?.value || pass;
    if (!isNew && !typedIn) { box.current?.focus(); return fail("Type your password"); }
    if (isNew) {
      if (!passwordOk(pass)) return fail("8+ characters");
      if (pass !== pass2) return fail("Passwords don't match");
    }
    setBusy(true);
    try {
      if (isNew) {
        await vault.createVault(pass);
        if (email.trim()) await vault.setReset(pass, email).catch((e: Error) => toast(`Reset email not saved: ${e.message}`, "err"));
        await onOpen();
      }
      else if (await vault.unlock(typedIn)) await onOpen();
      else fail("Wrong password");
    } catch (e) {
      if (e instanceof vault.VaultExists) { setPass(""); setPass2(""); onExists?.(); return; }
      fail(/dynamically imported|module script|import/i.test((e as Error)?.message ?? "") ? "Potluck was updated. Reload the page." : "Couldn't open. Try again.");
    } finally { setBusy(false); }
  };

  const nuke = async () => {
    setNuking(true);
    try { await vault.nuke(); location.hash = ""; setNukeOpen(false); setTyped(""); setPass(""); setPass2(""); setErr(""); toast("Wiped"); onNuked(); }
    catch { toast("Couldn't wipe. Try again.", "err"); }
    finally { setNuking(false); }
  };

  return (
    <div className="band relative min-h-full lg:grid lg:grid-cols-[minmax(0,1fr)_auto]">
      <div className="scene absolute inset-x-0 top-0 h-[52svh] min-h-96 lg:h-full">
        <div className="scene-box" aria-hidden>
          <picture><source media="(max-width: 40rem)" srcSet={seekerSmall} /><img src={seeker} alt="" fetchPriority="high" /></picture>
          <span className="gleam" />
        </div>
      </div>
      <h1 className="relative h-[calc(max(52svh,24rem)-3.5rem)] px-6 pt-10 text-center font-brand text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em] text-white sm:text-6xl lg:h-auto lg:pt-[9vh] lg:pl-14 lg:pr-0 xl:text-7xl 2xl:text-8xl">Find your<br />pot of gold.</h1>
      <div className="relative flex flex-col justify-center px-4 pb-8 lg:py-8 lg:pr-[max(2rem,5vw)] lg:pl-8">
        <div className="gate-card mx-auto w-full max-w-md rounded-2xl p-7 text-center lg:w-[25rem] lg:p-8">
          <p className="font-display text-2xl font-bold tracking-tight whitespace-nowrap text-zinc-100">Prospecting that pans out.</p>
          <div className="mt-5 flex flex-col items-center gap-3"><ShimmerButton size="lg" type="button" variant={isNew ? "melon" : "ghost"} disabled={looking} onClick={() => { setLooking(true); void Promise.resolve(onLook()).finally(() => setLooking(false)); }}>{looking ? "Opening…" : "See the sample"}</ShimmerButton></div>
          <motion.div key={shake} animate={shake ? { x: [0, -8, 8, -5, 5, 0] } : {}} transition={{ duration: 0.35 }}
            className="relative mt-7 border-t border-line pt-6">
            <h2 className="font-display text-xl font-bold">{isNew ? "Set a password" : "Welcome back"}</h2>
            {isNew && !CAN_RESET && <p className="mt-1 text-sm text-mute">No reset. Write it down.</p>}
            <form onSubmit={(e) => { e.preventDefault(); void submit(); }} className="mt-5 space-y-3" noValidate>
              <div className="relative">
                <input ref={box} type={show ? "text" : "password"} autoFocus={!isNew || matchMedia("(min-width: 64rem)").matches /* on a phone, focus would scroll a first visit past what this is */} autoComplete={isNew ? "new-password" : "current-password"} placeholder="Password"
                  value={pass} onChange={(e) => { setPass(e.target.value); setErr(""); }} aria-label="Password" aria-invalid={!!err} aria-describedby={err ? "gate-err" : undefined} className={cn(field, "pr-10")} />
                <button type="button" onClick={() => setShow(!show)} className="absolute top-1/2 right-2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-md text-mute hover:text-zinc-100" aria-label={show ? "Hide password" : "Show password"} aria-pressed={show}>{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
              </div>
              {isNew && (
                <>
                  <Input type={show ? "text" : "password"} autoComplete="new-password" placeholder="Repeat password" value={pass2} onChange={(e) => { setPass2(e.target.value); setErr(""); }} aria-label="Repeat password" />
                  {CAN_RESET && <Input type="email" autoComplete="email" placeholder="Reset email (optional)" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Reset email" />}
                  <div className="flex gap-1.5" role="img" aria-label={`Strength ${s} of 4`}>
                    {[0, 1, 2, 3].map((i) => (
                      <div key={i} className={cn("h-1 flex-1 rounded-full transition-colors", i < s ? STRENGTH[s - 1] : "bg-ink-3")} />
                    ))}
                  </div>
                </>
              )}
              <p id="gate-err" role="alert" className={err ? "text-sm text-flesh" : "sr-only"}>{err}</p>
              <ShimmerButton type="submit" size="lg" className="w-full" disabled={busy || (isNew && (!pass || !pass2))}>
                {busy ? "Opening…" : isNew ? "Create" : "Unlock"}
              </ShimmerButton>
            </form>
            {!isNew && (
              <button type="button" onClick={() => (hint ? setResetOpen(true) : setNukeOpen(true))} className="tap mx-auto mt-4 block text-xs text-mute hover:text-flesh">Forgot it?</button>
            )}
          </motion.div>
          <ul className="mt-6 flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs text-mute" aria-label="About">
            {FACTS.map((f) => (
              <li key={f.text} className="inline-flex items-center gap-1.5"><f.icon size={15} className="text-rind" /> {f.text}</li>
            ))}
            <li><a href={docUrl("about")} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1.5 font-medium text-rind hover:underline"><Info size={15} /> About</a></li>
            <li><a href={REPO_URL} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1.5 hover:text-zinc-100"><Github size={14} /> Source</a></li>
          </ul>
        </div>
      </div>

      {hint && <ResetModal open={resetOpen} hint={hint} onClose={() => setResetOpen(false)} onDone={onOpen} onStartOver={() => { setResetOpen(false); setNukeOpen(true); }} />}
      <Modal open={nukeOpen} onClose={closeNuke} title="Start over?">
        <p className="mb-3 text-sm text-zinc-400">{!hint && "Your password can't be recovered: only you ever had it. "}Starting over deletes everything Potluck saved in this browser. If you have a backup file, you can restore it after. Type <b>delete</b> to confirm.</p>
        <form onSubmit={(e) => { e.preventDefault(); if (typedOk && !nuking) void nuke(); }}>
          <Input autoFocus aria-label="Type delete to confirm" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="delete" />
          <div className="mt-4 flex justify-end gap-2">
            <ShimmerButton type="button" variant="ghost" onClick={closeNuke}>Cancel</ShimmerButton>
            <ShimmerButton type="submit" variant="danger" disabled={!typedOk || nuking}>Delete everything</ShimmerButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}

/** Email a code, then set a new password with it. */
function ResetModal({ open, hint, onClose, onDone, onStartOver }: { open: boolean; hint: string; onClose: () => void; onDone: () => Promise<void> | void; onStartOver: () => void }) {
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [code, setCode] = useState("");
  const [pass, setPass] = useState("");
  const [pass2, setPass2] = useState("");
  const run = async (f: () => Promise<void>) => { if (busy) return; setBusy(true); setErr(""); try { await f(); } catch (e) { setErr((e as Error).message || "Try again"); } finally { setBusy(false); } };
  const send = () => run(async () => { await vault.sendReset(); setSent(true); toast("Code sent"); });
  const save = () => run(async () => {
    if (!passwordOk(pass)) throw new Error("8+ characters");
    if (pass !== pass2) throw new Error("Passwords don't match");
    if (!(await vault.resetPassword(code, pass))) throw new Error("Wrong code");
    toast("Password changed");
    await onDone();
  });
  return (
    <Modal open={open} onClose={onClose} title="Reset password">
      <form className="space-y-3" noValidate onSubmit={(e) => { e.preventDefault(); void (sent ? save() : send()); }}>
        <p className="text-sm text-mute">{sent ? `Sent to ${hint}` : hint}</p>
        {sent && <>
          <Input autoFocus autoComplete="one-time-code" spellCheck={false} aria-label="Code" placeholder="Code" value={code} onChange={(e) => setCode(e.target.value)} className="font-mono" />
          <Input type="password" autoComplete="new-password" aria-label="New password" placeholder="New password" value={pass} onChange={(e) => setPass(e.target.value)} />
          <Input type="password" autoComplete="new-password" aria-label="Repeat new password" placeholder="Repeat password" value={pass2} onChange={(e) => setPass2(e.target.value)} />
        </>}
        {err && <p role="alert" className="text-sm text-flesh">{err}</p>}
        <ShimmerButton type="submit" className="w-full" disabled={busy || (sent && (!code.trim() || !pass || !pass2))}>{sent ? "Change password" : "Email me a code"}</ShimmerButton>
        <div className="flex justify-between text-xs text-mute">
          {sent ? <button type="button" onClick={() => void send()} disabled={busy} className="hover:text-fg">Send again</button> : <span />}
          <button type="button" onClick={onStartOver} className="hover:text-flesh">Start over</button>
        </div>
      </form>
    </Modal>
  );
}
