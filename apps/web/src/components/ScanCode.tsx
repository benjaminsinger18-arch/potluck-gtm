import { useMemo } from "react";
import qrcode from "qrcode-generator";

/** A code for your phone's camera, drawn on this page. Nothing is sent anywhere. */
export default function ScanCode({ value, label }: { value: string; label: string }) {
  const [n, path] = useMemo(() => {
    const q = qrcode(0, "M"); q.addData(value); q.make();
    const size = q.getModuleCount(); let d = "";
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (q.isDark(y, x)) d += `M${x + 3} ${y + 3}h1v1h-1z`;
    return [size + 6, d] as const;
  }, [value]);
  return <svg viewBox={`0 0 ${n} ${n}`} role="img" aria-label={label} shapeRendering="crispEdges" className="size-32 shrink-0 rounded-xl bg-white"><path d={path} fill="#1f2739" /></svg>;
}
