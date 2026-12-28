import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useReducedMotion } from "motion/react";
import type { PotCoin, PotHandle } from "./CoinPotScene";
import { cn } from "@/lib/utils";

/**
 * A 3D pot where every coin is one thing in the list. three.js loads on its own after the page is up;
 * until then, and where there is no hardware WebGL, `fallback` shows instead.
 * Mouse only: everything it opens must also be reachable from a normal control on the screen.
 */
export function CoinPot({ coins, label, onPick, rainbow, quiet, close, logos, onOpen, fallback, className }: {
  coins: PotCoin[]; label?: (id: string) => ReactNode; onPick?: (id: string) => void; rainbow?: boolean; /** Already full: no coins falling in. */ quiet?: boolean; /** Nearer, to read the coins. */ close?: boolean; /** A company's logo, for coins that have a name. Its letters are struck when there is none. */ logos?: (id: string) => string | null; /** A click beside the coins. */ onOpen?: () => void; fallback: ReactNode; className?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null), pot = useRef<PotHandle | null>(null);
  const [state, setState] = useState<"wait" | "on" | "off">("wait");
  const [tip, setTip] = useState<{ id: string; x: number; y: number } | null>(null);
  const still = !!useReducedMotion() || !!quiet;
  // Same coins, same pot: don't drop them all again because the list was rebuilt.
  const sig = useMemo(() => coins.map((c) => c.id + c.metal + (c.grade ?? "")).join("|"), [coins]);
  const latest = useRef(coins); latest.current = coins;

  useEffect(() => {
    let gone = false, ro: ResizeObserver | undefined;
    setTip(null);
    import("./CoinPotScene").then(({ mountPot }) => {
      const el = canvas.current; if (gone || !el) return;
      pot.current = mountPot(el, latest.current, { still, rainbow, close });
      ro = new ResizeObserver(() => pot.current?.resize()); ro.observe(el);
      setState("on"); paint.current();
    }).catch(() => { if (!gone) setState("off"); });
    return () => { gone = true; ro?.disconnect(); pot.current?.dispose(); pot.current = null; };
  }, [sig, still, rainbow, close]);

  // Logos arrive one by one; each is struck on its coin when it does.
  const paint = useRef(() => {});
  paint.current = () => { if (logos) for (const c of latest.current) pot.current?.strike(c.id, logos(c.id)); };
  useEffect(() => { paint.current(); });

  const move = (e: { clientX: number; clientY: number }) => {
    const id = pot.current?.hover(e.clientX, e.clientY) ?? null;
    if (!label || !id) { setTip(null); return; }
    const b = canvas.current!.getBoundingClientRect();
    setTip({ id, x: Math.max(90, Math.min(b.width - 90, e.clientX - b.left)), y: e.clientY - b.top });
  };
  return (
    <div className={cn("relative", className)} aria-hidden>
      <div className="pointer-events-none absolute -inset-y-6 inset-x-0 bg-[radial-gradient(closest-side,rgb(226_166_60/0.13),transparent)]" />
      {state !== "on" && <div className={cn("absolute inset-0 grid place-items-center transition-opacity", state === "wait" && "opacity-0")}>{fallback}</div>}
      {state !== "off" && <canvas key={sig} ref={canvas} className={cn("absolute inset-0 h-full w-full", ((tip && onPick) || onOpen) && "cursor-pointer")}
        onPointerMove={move} onPointerLeave={() => { pot.current?.leave(); setTip(null); }} onClick={() => (tip && onPick ? onPick(tip.id) : onOpen?.())} />}
      {tip && label && <div className="pop pointer-events-none absolute z-10 w-max max-w-56 -translate-x-1/2 -translate-y-[calc(100%+14px)] rounded-lg px-3 py-2 text-left text-sm" style={{ left: tip.x, top: tip.y }}>{label(tip.id)}</div>}
    </div>
  );
}
