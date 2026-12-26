/** The lamp: light on the green header and in the mine follows the pointer. Only sets two CSS variables, once a frame. */
export function followPointer(): () => void {
  if (!matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)").matches) return () => {};
  let frame = 0, last: PointerEvent | null = null;
  const draw = () => {
    frame = 0;
    const el = (last?.target as Element | null)?.closest?.<HTMLElement>(".lamp");
    if (!el || !last) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${Math.round(last.clientX - r.left)}px`);
    el.style.setProperty("--my", `${Math.round(last.clientY - r.top)}px`);
  };
  const move = (e: PointerEvent) => { last = e; frame ||= requestAnimationFrame(draw); };
  addEventListener("pointermove", move, { passive: true });
  return () => { removeEventListener("pointermove", move); cancelAnimationFrame(frame); };
}
