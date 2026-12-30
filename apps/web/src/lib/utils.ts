import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export const cn = (...c: ClassValue[]) => twMerge(clsx(c));

/** The same number for the same text, spread well enough to pick a color or a drawing. */
export function hashOf(text: string): number {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.codePointAt(0)!, 16777619) >>> 0;
  return (h ^ (h >>> 15)) >>> 0;
}

export function download(name: string, data: string, type = "text/plain") {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Local calendar date (YYYY-MM-DD) for a Date or ISO timestamp. Never the UTC date. */
export function localDay(d: Date | string = new Date()): string {
  const x = typeof d === "string" ? new Date(d) : d;
  if (Number.isNaN(x.getTime())) return typeof d === "string" ? d.slice(0, 10) : "";
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
}

export const today = () => localDay();
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** "2026-12-30" as Dec 30. */
export const sayDay = (day: string) => { const [y, m, d] = day.split("-").map(Number); return new Date(y!, m! - 1, d!).toLocaleDateString("en-US", { month: "short", day: "numeric" }); };

export function readFile(f: File): Promise<string> {
  return f.text();
}
