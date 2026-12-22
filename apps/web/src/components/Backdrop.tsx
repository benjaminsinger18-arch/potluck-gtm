import { useEffect } from "react";

/**
 * Slow emerald, gold and sky light behind every screen: glass needs colour behind it.
 * Also tells the panel under the pointer where the pointer is, so its light can follow (index.css).
 */
export function Backdrop() {
  useEffect(() => {
    let frame = 0;
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const el = e.target instanceof Element ? e.target.closest<HTMLElement>(".glass") : null;
        if (!el) return;
        const r = el.getBoundingClientRect();
        el.style.setProperty("--mx", `${e.clientX - r.left}px`);
        el.style.setProperty("--my", `${e.clientY - r.top}px`);
      });
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => { window.removeEventListener("pointermove", move); cancelAnimationFrame(frame); };
  }, []);
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden dark:opacity-45">
      <div className="blob -top-[42vh] -left-[25vw] h-[110vh] w-[85vw] bg-[radial-gradient(closest-side,rgb(47_168_106/0.42),rgb(47_168_106/0.30)_25%,rgb(47_168_106/0.13)_52%,rgb(47_168_106/0.03)_78%,transparent)] [--dx:10vw] [--dy:8vh] [--t:26s]" />
      <div className="blob -top-[38vh] -right-[28vw] h-[115vh] w-[80vw] bg-[radial-gradient(closest-side,rgb(255_205_70/0.50),rgb(255_205_70/0.36)_25%,rgb(255_205_70/0.16)_52%,rgb(255_205_70/0.04)_78%,transparent)] [--dx:-9vw] [--dy:12vh] [--t:32s]" />
      <div className="blob -right-[22vw] -bottom-[50vh] h-[120vh] w-[85vw] bg-[radial-gradient(closest-side,rgb(59_150_214/0.30),rgb(59_150_214/0.22)_25%,rgb(59_150_214/0.10)_52%,rgb(59_150_214/0.02)_78%,transparent)] [--dx:-12vw] [--dy:-8vh] [--t:38s]" />
      <div className="blob -bottom-[48vh] -left-[4vw] h-[105vh] w-[75vw] bg-[radial-gradient(closest-side,rgb(124_92_214/0.20),rgb(124_92_214/0.14)_25%,rgb(124_92_214/0.06)_52%,rgb(124_92_214/0.02)_78%,transparent)] [--dx:9vw] [--dy:-10vh] [--t:34s]" />
    </div>
  );
}
