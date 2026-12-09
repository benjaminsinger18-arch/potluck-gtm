import { motion } from "motion/react";
import { useState } from "react";
import { Lock, ShieldCheck, Cpu, Radar, Gift, KeyRound, Trash2, Eye, EyeOff } from "lucide-react";
import { FaGithub as Github } from "react-icons/fa";
import { strength } from "@potluck/core";
import * as vault from "@/lib/vault";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";
import { Input, Modal } from "@/components/ui";
import { toast } from "@/components/watermelon/toast";
import { cn } from "@/lib/utils";
import { PotOfGold } from "./PotOfGold";
import { REPO_URL } from "@/lib/meta";

const SEATS = [
  { label: "Startups", c: "border-flesh text-flesh", r: -2 },
  { label: "Engineering teams", c: "border-rind text-rind", r: 1.5 },
  { label: "Small businesses", c: "border-peach text-peach", r: -1 },
  { label: "Public sector", c: "border-sky text-sky", r: 2 },
  { label: "College clubs", c: "border-grape text-grape", r: -1.5 },
  { label: "Nonprofits", c: "border-zinc-300 text-zinc-300", r: 1 },
];

const FEATURES = [
  { icon: Gift, title: "100% free. Forever.", text: "No plan, no trial, no card. Open source (MIT).", c: "text-peach" },
  { icon: ShieldCheck, title: "Your data stays home", text: "Encrypted on your device. No server, no tracking, no account.", c: "text-rind" },
  { icon: Cpu, title: "Any AI or none", text: "Claude, GPT, Gemini, local Ollama, copy-paste, or pure rules.", c: "text-grape" },
  { icon: Radar, title: "Free buying signals", text: "Hiring, tech stack, launches, network growth. From public data.", c: "text-flesh" },
];

export function Gate({ mode, onOpen, onNuked }: { mode: "new" | "locked"; onOpen: () => void; onNuked: () => void }) {
  const [pass, setPass] = useState("");
  const [pass2, setPass2] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(0);
  const [nukeOpen, setNukeOpen] = useState(false);
  const s = strength(pass);

  const submit = async () => {
    setBusy(true);
    try {
      if (mode === "new") {
        if (pass.length < 8) { toast("Use at least 8 characters", "err"); setShake((x) => x + 1); return; }
        if (pass !== pass2) { toast("Passphrases don't match", "err"); setShake((x) => x + 1); return; }
        await vault.createVault(pass);
        toast("Vault created. Encrypted on this device.");
        onOpen();
      } else {
        if (await vault.unlock(pass)) onOpen();
        else { toast("Wrong passphrase", "err"); setShake((x) => x + 1); }
      }
    } finally { setBusy(false); }
  };

  return (
    <div className="relative min-h-full overflow-hidden">
      <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-6 py-12 md:py-20 lg:grid-cols-[1.15fr_1fr]">
        <div>
          <motion.h1 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 120, damping: 18 }}
            className="font-display text-5xl leading-[0.92] font-extrabold tracking-[-0.035em] md:text-7xl">
            Go-to-market for everyone at the table.
          </motion.h1>
          <motion.p initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="mt-6 max-w-xl text-lg text-zinc-400">
            Find who to reach, spot when they're ready, and write the first email. Free, open source, and your data never leaves this device.
          </motion.p>
          <ul className="mt-6 flex max-w-xl flex-wrap gap-2" aria-label="Who it's for">
            {SEATS.map((t, i) => (
              <motion.li key={t.label} initial={{ opacity: 0, y: -14, rotate: 0 }} animate={{ opacity: 1, y: 0, rotate: t.r }} transition={{ delay: 0.25 + i * 0.06, type: "spring", stiffness: 300, damping: 14 }}
                className={cn("rounded-lg border-2 bg-ink-2 px-3 py-1.5 font-display text-sm font-bold", t.c)}>
                {t.label}
              </motion.li>
            ))}
          </ul>
          <div className="mt-10 grid gap-3 sm:grid-cols-2">
            {FEATURES.map((f, i) => (
              <motion.div key={f.title} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 + i * 0.07 }}
                className="glass rounded-2xl p-4">
                <f.icon className={cn("mb-2", f.c)} size={20} />
                <div className="font-display font-bold">{f.title}</div>
                <div className="text-sm text-mute">{f.text}</div>
              </motion.div>
            ))}
          </div>
        </div>

        <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.2, type: "spring" }} className="relative">
          <PotOfGold className="relative z-10 mx-auto -mb-6 h-36 w-40" />
          <motion.div key={shake} animate={shake ? { x: [0, -10, 10, -6, 6, 0] } : {}} transition={{ duration: 0.4 }}
            className="glass relative rounded-3xl p-7">
            <div className="mb-1 flex items-center gap-2 font-display text-2xl font-bold">
              {mode === "new" ? <><KeyRound className="text-rind" /> Create your vault</> : <><Lock className="text-flesh" /> Welcome back</>}
            </div>
            <p className="mb-5 text-sm text-mute">
              {mode === "new" ? "Everything you add is encrypted with this passphrase (AES-256). We never see it, and it can't be recovered, so write it down." : "Unlock your encrypted workspace."}
            </p>
            <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="space-y-3">
              <div className="relative">
                <Input type={show ? "text" : "password"} autoFocus autoComplete={mode === "new" ? "new-password" : "current-password"} placeholder="Passphrase" value={pass} onChange={(e) => setPass(e.target.value)} aria-label="Passphrase" />
                <button type="button" onClick={() => setShow(!show)} className="absolute top-1/2 right-3 -translate-y-1/2 text-mute hover:text-zinc-100" aria-label={show ? "Hide" : "Show"}>{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
              </div>
              {mode === "new" && (
                <>
                  <Input type={show ? "text" : "password"} autoComplete="new-password" placeholder="Repeat passphrase" value={pass2} onChange={(e) => setPass2(e.target.value)} aria-label="Repeat passphrase" />
                  <div className="flex gap-1.5" aria-label={`Strength ${s} of 4`}>
                    {[0, 1, 2, 3].map((i) => (
                      <motion.div key={i} animate={{ backgroundColor: i < s ? ["#e8264b", "#e08a12", "#8bc34a", "#12a866"][s - 1] : "#cfcad8" }} className="h-1.5 flex-1 rounded-full" />
                    ))}
                  </div>
                </>
              )}
              <ShimmerButton type="submit" size="lg" className="w-full" disabled={busy || !pass}>
                {busy ? "Deriving key…" : mode === "new" ? "Create encrypted vault" : "Unlock"}
              </ShimmerButton>
            </form>
            <div className="mt-5 flex items-center justify-between text-xs text-mute">
              <span className="inline-flex items-center gap-1.5"><ShieldCheck size={14} className="text-rind" /> 0 servers · 0 trackers</span>
              {mode === "locked" && <button onClick={() => setNukeOpen(true)} className="inline-flex items-center gap-1 hover:text-flesh"><Trash2 size={13} /> Forgot it? Start over</button>}
            </div>
          </motion.div>
          <a href={REPO_URL} target="_blank" rel="noreferrer noopener" className="mt-4 flex items-center justify-center gap-2 text-xs text-mute hover:text-zinc-100"><Github size={14} /> Read the code. Every line.</a>
        </motion.div>
      </div>

      <Modal open={nukeOpen} onClose={() => setNukeOpen(false)} title="Start over?">
        <p className="mb-5 text-sm text-zinc-400">Without the passphrase your data can't be decrypted. Starting over deletes the encrypted vault from this browser for good.</p>
        <div className="flex justify-end gap-2">
          <ShimmerButton variant="ghost" onClick={() => setNukeOpen(false)}>Cancel</ShimmerButton>
          <ShimmerButton variant="danger" onClick={async () => { await vault.nuke(); setNukeOpen(false); toast("Wiped. Fresh start."); onNuked(); }}>Delete everything</ShimmerButton>
        </div>
      </Modal>
    </div>
  );
}
