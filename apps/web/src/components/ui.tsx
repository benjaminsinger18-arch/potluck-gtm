import { animate, AnimatePresence, motion, useInView, useMotionValue, useTransform } from "motion/react";
import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode, type InputHTMLAttributes, type TextareaHTMLAttributes, type SelectHTMLAttributes, type ButtonHTMLAttributes, type RefObject } from "react";
import { createPortal } from "react-dom";
import { useIcon } from "@/lib/icons";
import { Info, X } from "lucide-react";
import { docUrl, type DocId } from "@/lib/meta";
import { cn } from "@/lib/utils";
import { GlassLens } from "@/components/liquid-glass/glass-lens";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 300, damping: 30 }}
      className={cn("glass min-w-0 rounded-2xl p-5", className)}>
      {children}
    </motion.div>
  );
}

/** Small ⓘ that opens the guide section for this feature. */
export function InfoLink({ doc, label, className }: { doc: DocId; label?: string; className?: string }) {
  return (
    <a href={docUrl(doc)} target="_blank" rel="noreferrer noopener" aria-label={`Help${label ? `: ${label}` : ""}`} title="Help"
      className={cn("inline-grid h-6 w-6 shrink-0 place-items-center rounded-full align-middle text-zinc-500 transition-colors hover:bg-ink-3 hover:text-rind", className)}>
      <Info size={15} />
    </a>
  );
}

export function SectionTitle({ title, sub, right, doc }: { title: ReactNode; sub?: ReactNode; right?: ReactNode; doc?: DocId }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
      <div className="min-w-0">
        <h1 className="flex items-center gap-1.5 font-display text-2xl font-bold tracking-tight text-balance md:text-3xl">{title}{doc && <InfoLink doc={doc} label={typeof title === "string" ? title : undefined} className="mt-1" />}</h1>
        {sub && <p className="mt-1 max-w-2xl text-sm text-mute">{sub}</p>}
      </div>
      {right && <div className="flex flex-wrap items-center gap-2">{right}</div>}
    </div>
  );
}

const TIER: Record<string, string> = {
  A: "bg-rind/12 text-rind border-rind/30",
  B: "bg-peach/12 text-peach border-peach/30",
  C: "bg-ink-3 text-mute border-transparent",
  CUSTOMER: "bg-sky/12 text-sky border-sky/30",
  CHECK: "bg-peach/12 text-peach border-peach/30",
  EXCLUDED: "bg-ink-3 text-zinc-500 border-transparent line-through",
  ENTERPRISE: "bg-grape/12 text-grape border-grape/30",
  OFFSHORE: "bg-ink-3 text-zinc-300 border-transparent",
};

/** Animates only when the tier changes after mount, so long tables stay still. `static` turns animation off entirely. */
export function TierBadge({ tier, static: still }: { tier: string; static?: boolean }) {
  const first = useRef(tier);
  const animateIn = !still && tier !== first.current;
  return (
    <motion.span key={tier} initial={animateIn ? { scale: 0.7, opacity: 0 } : false} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 500, damping: 26 }}
      className={cn("inline-flex min-w-7 max-w-full shrink-0 items-center justify-center truncate rounded-md border px-1.5 py-0.5 font-bold", tier.length > 2 ? "text-[10px]" : "text-[11px] tracking-wide", TIER[tier] ?? TIER.C)}>
      {tier}
    </motion.span>
  );
}

export function Chip({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn("inline-flex items-center gap-1 rounded-full bg-ink-3 px-2 py-0.5 text-[11px] text-zinc-300", className)}>{children}</span>;
}

export function CountUp({ value, className, suffix = "" }: { value: number; className?: string; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const mv = useMotionValue(0);
  const rounded = useTransform(mv, (v) => `${Math.round(v).toLocaleString()}${suffix}`);
  useEffect(() => {
    if (!inView) return;
    const c = animate(mv, value, { duration: 0.9, ease: [0.16, 1, 0.3, 1] });
    return () => c.stop();
  }, [value, inView, mv]);
  return <motion.span ref={ref} className={className}>{rounded}</motion.span>;
}

/** `groups`: colors follow the A, B, C ranges. */
export function ScoreBar({ score, max = 100, groups }: { score: number; max?: number; groups?: boolean }) {
  const [good, ok] = groups ? [80, 50] : [60, 40];
  const pct = max > 0 ? Math.max(0, Math.min(100, (score / max) * 100)) : 0;
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-ink-3" role="meter" aria-valuenow={Math.round(score)} aria-valuemin={0} aria-valuemax={max}>
      <motion.div initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ type: "spring", stiffness: 120, damping: 20 }}
        className={cn("h-full rounded-full", score >= good ? "bg-linear-to-r from-rind to-rind-2" : score >= ok ? "bg-linear-to-r from-peach to-[#f6c443]" : "bg-zinc-600")} />
    </div>
  );
}

const field = "w-full min-w-0 rounded-xl border border-line bg-ink-2/85 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 transition focus:border-rind/60 focus:outline-none focus:ring-2 focus:ring-rind/20 disabled:opacity-50";
export const Input = ({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) => <input className={cn(field, className)} {...p} />;
export const Textarea = ({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea className={cn(field, "min-h-24 text-sm leading-relaxed", className)} {...p} />;
export const Select = ({ className, ...p }: SelectHTMLAttributes<HTMLSelectElement>) => <select className={cn(field, "select-chevron appearance-none pr-9", className)} {...p} />;

/** Field label. Pass `htmlFor` (or use `Field`) so clicking the label focuses the control. */
export function Label({ children, hint, htmlFor }: { children: ReactNode; hint?: ReactNode; htmlFor?: string }) {
  return <label htmlFor={htmlFor} className="mb-1.5 flex items-baseline justify-between gap-2 text-sm font-semibold text-zinc-200">{children}{hint && <span className="text-xs font-normal text-mute">{hint}</span>}</label>;
}

/** Label + control, wired together. `children` gets the generated id. */
/**
 * For API keys. Hidden like a password, but not a password box: browsers fill those with the saved Potluck password
 * (which would then be sent to the AI provider) and offer to save the key over it.
 */
export function KeyInput(props: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  return <Input type="text" name="potluck-api-key" autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} data-1p-ignore="" data-lpignore="true" data-bwignore="" {...props} className={cn("[-webkit-text-security:disc]", props.className)} />;
}

export function Field({ label, hint, className, children }: { label: ReactNode; hint?: ReactNode; className?: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return <div className={cn("min-w-0", className)}><Label htmlFor={id} hint={hint}>{label}</Label>{children(id)}</div>;
}

export function Switch({ on, onChange, label, disabled }: { on: boolean; onChange: (v: boolean) => void; label?: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)}
      className={cn("relative h-6 w-11 shrink-0 rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rind focus-visible:ring-4 focus-visible:ring-rind/20 disabled:opacity-40", on ? "border-rind bg-rind" : "border-line bg-ink-3")}>
      <motion.span layout transition={{ type: "spring", stiffness: 600, damping: 32 }}
        className={cn("absolute top-0.5 h-4.5 w-4.5 rounded-full shadow-sm", on ? "right-0.5 bg-white" : "left-0.5 bg-zinc-500")} />
    </button>
  );
}

/** Settings row: label and a one-line hint on the left, the control on the right. */
export function Row({ label, hint, children, className }: { label: ReactNode; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-center justify-between gap-4 py-3", className)}>
      <div className="min-w-0">
        <div className="text-sm font-medium text-zinc-100">{label}</div>
        {hint && <div className="mt-0.5 truncate text-xs text-mute">{hint}</div>}
      </div>
      <div className="flex shrink-0 items-center gap-2">{children}</div>
    </div>
  );
}

/** Two-press confirm: first press arms it (shows `confirmLabel`), second press runs `onConfirm`. Disarms after `timeout` ms. */
export function ConfirmButton({ children, onConfirm, confirmLabel = "Sure?", timeout = 3000, variant = "danger", size = "md", className, disabled }: {
  children: ReactNode; onConfirm: () => void; confirmLabel?: ReactNode; timeout?: number; variant?: "melon" | "ghost" | "rind" | "danger"; size?: "sm" | "md" | "lg"; className?: string; disabled?: boolean;
}) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), timeout);
    return () => clearTimeout(t);
  }, [armed, timeout]);
  return (
    <ShimmerButton variant={variant} size={size} disabled={disabled} className={className} aria-live="polite"
      onClick={() => { if (armed) { setArmed(false); onConfirm(); } else setArmed(true); }}>
      {armed ? confirmLabel : children}
    </ShimmerButton>
  );
}

/** Segmented control: 2–5 short options, one active. The selection slides as a liquid glass lens. */
export function Segmented<T extends string>({ options, value, onChange, label, className, size = "md" }: {
  options: { id: T; label: ReactNode; icon?: ReactNode }[]; value: T; onChange: (v: T) => void; label?: string; className?: string; size?: "sm" | "md";
}) {
  return (
    <div role="radiogroup" aria-label={label} data-glass-host="" className={cn("relative isolate inline-flex w-fit max-w-full items-center gap-0.5 rounded-full bg-seed/6 p-1 dark:bg-white/8", className)}>
      <GlassLens value={value} orientation="horizontal" />
      {options.map((o) => {
        const on = o.id === value;
        return (
          <button key={o.id} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.id)}
            className={cn("relative inline-flex shrink-0 items-center rounded-full font-semibold whitespace-nowrap transition-colors",
              size === "sm" ? "px-2.5 py-1 text-xs" : "px-3.5 py-1.5 text-sm", on ? "text-zinc-100" : "text-mute hover:text-zinc-200")}>
            {on && <span aria-hidden data-glass-highlight="" className="absolute inset-0 rounded-full bg-ink-2 shadow-sm [[data-glass-moving]_&]:opacity-0" />}
            <span className="relative z-20 inline-flex items-center gap-1.5">{o.icon}{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

const TILES = ["from-[#0b7d47] to-[#3f9e3a]", "from-[#c98a06] to-[#e0701f]", "from-[#0a6aa8] to-[#2f8fd0]", "from-[#6b3fd0] to-[#9a5be0]", "from-[#0d7f86] to-[#0b7d47]", "from-[#b93a63] to-[#d65f4a]"];
/** Coloured tile with a company's first letters. The same name always gets the same colour. */
export function Monogram({ name, className }: { name: string; className?: string }) {
  let h = 2166136261;
  for (const c of name) h = Math.imul(h ^ c.codePointAt(0)!, 16777619) >>> 0;
  h = (h ^ (h >>> 15)) >>> 0;
  const letters = name.trim().split(/\s+/).slice(0, 2).map((w) => [...w][0] ?? "").join("").toUpperCase();
  return <span aria-hidden className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-linear-to-br text-xs font-bold text-white shadow-sm ring-1 ring-white/30 ring-inset", TILES[h % TILES.length], className)}>{letters}</span>;
}

/** A company's own icon, or its letters. */
export function CompanyIcon({ name, domain, on, className }: { name: string; domain?: string; on: boolean; className?: string }) {
  const icon = useIcon(domain, on);
  return icon
    ? <span aria-hidden className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white p-1 shadow-sm ring-1 ring-black/10 ring-inset", className)}><img src={icon} alt="" className="size-full rounded-md object-contain" /></span>
    : <Monogram name={name} className={className} />;
}

/**
 * Arrow keys for a role="radiogroup": Left/Up and Right/Down move focus between its radios, Home/End jump to the ends.
 * Selection stays on Space/Enter, so browsing never re-applies a choice. Pair with `radioTabIndex` for one tab stop.
 */
export function onRadioKeys(e: ReactKeyboardEvent<HTMLElement>) {
  const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
  if (!step && e.key !== "Home" && e.key !== "End") return;
  const radios = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]:not([disabled])')];
  if (!radios.length) return;
  const at = radios.indexOf(document.activeElement as HTMLElement);
  const to = e.key === "Home" ? 0 : e.key === "End" ? radios.length - 1 : (Math.max(at, 0) + step + radios.length) % radios.length;
  e.preventDefault();
  for (const [i, r] of radios.entries()) r.tabIndex = i === to ? 0 : -1;
  radios[to]!.focus();
}

/** Roving tabindex: the checked radio (or the first, when none is) is the group's one tab stop. */
export const radioTabIndex = (on: boolean, index: number, anyOn: boolean) => (on || (!anyOn && index === 0) ? 0 : -1);

/** Square icon-only button. `label` is required for screen readers and the tooltip. */
export function IconButton({ label, className, children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button type="button" aria-label={label} title={label} {...p}
      className={cn("inline-grid h-8 w-8 shrink-0 place-items-center rounded-lg text-mute transition-colors hover:bg-ink-3 hover:text-zinc-100 disabled:opacity-40", className)}>
      {children}
    </button>
  );
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Keeps Tab inside `box` while it's mounted, focuses it on open, and returns focus on close. */
export function useFocusTrap(open: boolean, box: RefObject<HTMLElement | null>, onEscape?: () => void) {
  const esc = useRef(onEscape);
  esc.current = onEscape;
  // Remember the opener during render: by the time effects run, an autoFocus field inside may already hold focus.
  const opener = useRef<HTMLElement | null>(null);
  const wasOpen = useRef(false);
  if (open && !wasOpen.current && typeof document !== "undefined") opener.current = document.activeElement as HTMLElement | null;
  wasOpen.current = open;
  useEffect(() => {
    if (!open) return;
    const prev = opener.current;
    const t = setTimeout(() => {
      const el = box.current;
      if (el && !el.contains(document.activeElement)) (el.querySelector<HTMLElement>("[autofocus]") ?? el.querySelector<HTMLElement>(FOCUSABLE) ?? el).focus();
    }, 30);
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape" && esc.current) { e.stopPropagation(); esc.current(); return; }
      if (e.key !== "Tab" || !box.current) return;
      const f = [...box.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => x.offsetParent !== null);
      if (!f.length) return;
      const first = f[0]!, last = f[f.length - 1]!;
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", k);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { clearTimeout(t); window.removeEventListener("keydown", k); document.body.style.overflow = overflow; if (prev?.isConnected) prev.focus(); };
  }, [open, box]);
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; wide?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useFocusTrap(open, box, onClose);
  // On the body: inside a glass card, "fixed" would mean fixed to the card.
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-seed/35 backdrop-blur-[2px]" onClick={onClose} />
          <motion.div ref={box} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}
            initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 16, opacity: 0 }}
            transition={{ type: "spring", stiffness: 340, damping: 30 }}
            className={cn("glass-pop relative max-h-[90dvh] w-full overflow-y-auto rounded-t-3xl p-6 shadow-2xl outline-none sm:rounded-3xl", wide ? "sm:max-w-3xl" : "sm:max-w-lg")}>
            <div className="mb-4 flex items-center justify-between gap-4">
              <h2 id={titleId} className="font-display text-xl font-bold">{title}</h2>
              <IconButton label="Close" onClick={onClose}><X size={18} /></IconButton>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/** Empty state. `action` is the one thing to do next. */
export function Empty({ icon, title, children, action }: { icon: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line px-6 py-12 text-center">
      <div className="mb-1 grid h-12 w-12 place-items-center rounded-2xl bg-ink-3 text-2xl text-rind">{icon}</div>
      <h3 className="font-display text-lg font-bold">{title}</h3>
      {children && <div className="max-w-sm text-sm text-mute">{children}</div>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded-md border border-line bg-ink-2 px-1.5 py-0.5 font-sans text-[10px] font-medium text-mute">{children}</kbd>;
}

/** "⌘" on Mac, "Ctrl" elsewhere. */
export const modKey = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? "⌘" : "Ctrl ";

/** The one command that starts the helper app, with a copy button. */
export function HelperCommand({ className }: { className?: string }) {
  const [done, setDone] = useState<"" | "ok" | "err">("");
  const cmd = "npx potluck-gtm serve";
  const flash = (v: "ok" | "err") => { setDone(v); setTimeout(() => setDone(""), 1500); };
  return (
    <button type="button" onClick={() => { navigator.clipboard?.writeText(cmd).then(() => flash("ok"), () => flash("err")) ?? flash("err"); }}
      className={cn("inline-flex max-w-full items-center gap-2 rounded-lg border border-line bg-ink-3 px-2.5 py-1 font-mono text-xs text-zinc-200 hover:border-rind", className)} title="Copy">
      <span className="truncate">{cmd}</span> <span className="font-sans font-semibold text-rind" aria-live="polite">{done === "ok" ? "Copied" : done === "err" ? "Select & copy" : "Copy"}</span>
    </button>
  );
}
