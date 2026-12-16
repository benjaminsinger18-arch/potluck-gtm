import { motion } from "motion/react";
import { useState } from "react";
import { Eye, EyeOff, Gift, ShieldCheck, Cpu, ListOrdered, Radar, PenLine, Info } from "lucide-react";
import { FaGithub as Github } from "react-icons/fa";
import { passwordOk, strength } from "@potluck/core";
import * as vault from "@/lib/vault";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";
import { Input, Modal } from "@/components/ui";
import { toast } from "@/components/watermelon/toast";
import { cn } from "@/lib/utils";
import { PotOfGold } from "./PotOfGold";
import { REPO_URL, docUrl } from "@/lib/meta";

const USES = [
  { icon: ListOrdered, text: "Rank who to contact" },
  { icon: Radar, text: "Spot who's ready" },
  { icon: PenLine, text: "Draft the first email" },
];
const FACTS = [
  { icon: Gift, text: "Free" },
  { icon: ShieldCheck, text: "Stays on your device" },
  { icon: Cpu, text: "Any AI, or none" },
];
const STRENGTH = ["bg-flesh", "bg-[#f5933a]", "bg-[#f6c443]", "bg-rind"];

export function Gate({ mode, onOpen, onNuked, onExists }: { mode: "new" | "locked"; onOpen: () => Promise<void> | void; onNuked: () => void; onExists?: () => void }) {
  const [pass, setPass] = useState("");
  const [pass2, setPass2] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [shake, setShake] = useState(0);
  const [nukeOpen, setNukeOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const typedOk = typed.trim().toLowerCase() === "delete";
  const closeNuke = () => { setNukeOpen(false); setTyped(""); };
  const [nuking, setNuking] = useState(false);
  const isNew = mode === "new";
  const s = strength(pass);

  const fail = (msg: string) => { setErr(msg); setShake((x) => x + 1); };

  const submit = async () => {
    if (busy) return;
    setErr("");
    if (isNew) {
      if (!passwordOk(pass)) return fail("8+ characters");
      if (pass !== pass2) return fail("Passwords don't match");
    }
    setBusy(true);
    try {
      if (isNew) { await vault.createVault(pass); await onOpen(); }
      else if (await vault.unlock(pass)) await onOpen();
      else { fail("Wrong password"); setPass(""); }
    } catch (e) {
      if (e instanceof vault.VaultExists) { setPass(""); setPass2(""); onExists?.(); return; }
      fail("Couldn't open. Try again.");
    } finally { setBusy(false); }
  };

  const nuke = async () => {
    setNuking(true);
    try { await vault.nuke(); location.hash = ""; setNukeOpen(false); setTyped(""); setPass(""); setPass2(""); setErr(""); toast("Wiped"); onNuked(); }
    catch { toast("Couldn't wipe. Try again.", "err"); }
    finally { setNuking(false); }
  };

  return (
    <div className="relative min-h-full overflow-x-hidden">
      <div className="mx-auto grid min-h-full max-w-5xl items-center gap-10 px-5 py-10 md:py-16 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
        <div className="text-center lg:text-left">
          <motion.h1 initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 140, damping: 20 }}
            className="font-display text-5xl leading-[0.95] font-extrabold tracking-[-0.035em] md:text-7xl">
            Find your pot of gold.
          </motion.h1>
          <ul className="mt-7 flex flex-col items-center gap-2.5 text-lg font-semibold lg:items-start" aria-label="What it does">
            {USES.map((f) => (
              <li key={f.text} className="inline-flex items-center gap-2.5"><span className="grid h-8 w-8 place-items-center rounded-lg bg-rind/10"><f.icon size={17} className="text-rind" /></span> {f.text}</li>
            ))}
          </ul>
          <ul className="mt-6 flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm text-mute lg:justify-start" aria-label="About">
            {FACTS.map((f) => (
              <li key={f.text} className="inline-flex items-center gap-1.5"><f.icon size={15} className="text-rind" /> {f.text}</li>
            ))}
            <li><a href={docUrl("about")} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1.5 font-medium text-rind hover:underline"><Info size={15} /> About</a></li>
          </ul>
        </div>

        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1, type: "spring", stiffness: 160, damping: 22 }} className="mx-auto w-full max-w-sm">
          <PotOfGold rainbow className="relative z-10 mx-auto -mb-3 h-auto w-56 md:w-64" />
          <motion.div key={shake} animate={shake ? { x: [0, -8, 8, -5, 5, 0] } : {}} transition={{ duration: 0.35 }}
            className="glass relative rounded-3xl p-6 shadow-xl shadow-rind/5">
            <h2 className="font-display text-2xl font-bold">{isNew ? "Set a password" : "Welcome back"}</h2>
            {isNew && <p className="mt-1 text-sm text-mute">No reset. Write it down.</p>}
            <form onSubmit={(e) => { e.preventDefault(); void submit(); }} className="mt-5 space-y-3" noValidate>
              <div className="relative">
                <Input type={show ? "text" : "password"} autoFocus autoComplete={isNew ? "new-password" : "current-password"} placeholder="Password"
                  value={pass} onChange={(e) => { setPass(e.target.value); setErr(""); }} aria-label="Password" aria-invalid={!!err} aria-describedby={err ? "gate-err" : undefined} className="pr-10" />
                <button type="button" onClick={() => setShow(!show)} className="absolute top-1/2 right-2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-md text-mute hover:text-zinc-100" aria-label={show ? "Hide password" : "Show password"} aria-pressed={show}>{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
              </div>
              {isNew && (
                <>
                  <Input type={show ? "text" : "password"} autoComplete="new-password" placeholder="Repeat password" value={pass2} onChange={(e) => { setPass2(e.target.value); setErr(""); }} aria-label="Repeat password" />
                  <div className="flex gap-1.5" role="img" aria-label={`Strength ${s} of 4`}>
                    {[0, 1, 2, 3].map((i) => (
                      <div key={i} className={cn("h-1 flex-1 rounded-full transition-colors", i < s ? STRENGTH[s - 1] : "bg-ink-3")} />
                    ))}
                  </div>
                </>
              )}
              <p id="gate-err" role="alert" className={cn("min-h-5 text-sm text-flesh", !err && "invisible")}>{err || "."}</p>
              <ShimmerButton type="submit" size="lg" className="w-full" disabled={busy || !pass || (isNew && !pass2)}>
                {busy ? "Opening…" : isNew ? "Create" : "Unlock"}
              </ShimmerButton>
            </form>
            {!isNew && (
              <button type="button" onClick={() => setNukeOpen(true)} className="mx-auto mt-4 block text-xs text-mute hover:text-flesh">Forgot it?</button>
            )}
          </motion.div>
          <a href={REPO_URL} target="_blank" rel="noreferrer noopener" className="mx-auto mt-4 flex w-fit items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-100"><Github size={13} /> Source</a>
        </motion.div>
      </div>

      <Modal open={nukeOpen} onClose={closeNuke} title="Start over?">
        <p className="mb-3 text-sm text-zinc-400">No reset. Type <b>delete</b> to confirm.</p>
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
