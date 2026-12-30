import { cn } from "@/lib/utils";
import a from "@/art/seam-a.webp";
import b from "@/art/seam-b.webp";
import c from "@/art/seam-c.webp";
import other from "@/art/seam-other.webp";

export type Seam = "A" | "B" | "C" | "other";

const SEAMS: { id: Seam; label: string; src: string; at: string }[] = [
  { id: "A", label: "High potential targets", src: a, at: "50% 50%" }, { id: "B", label: "Contact next", src: b, at: "50% 85%" },
  { id: "C", label: "Not a fit yet", src: c, at: "50% 70%" }, { id: "other", label: "Other", src: other, at: "50% 30%" },
];

/** The Prospects header: one picture per group, from shining gold to fog. Press one to see who is in it, press again for everyone. */
export function Mine({ counts, tab, onTab }: { counts: Record<Seam, number>; tab: string; onTab: (t: string) => void }) {
  return (
    <div className="mb-6 grid grid-cols-4 gap-2 sm:mb-8 sm:gap-4" role="group" aria-label="Groups">
      {SEAMS.map((s) => {
        const on = tab === s.id;
        return (
          <button key={s.id} type="button" aria-pressed={on} aria-label={`${s.label}, ${s.id === "other" ? "no group" : `group ${s.id}`}: ${counts[s.id]}`} onClick={() => onTab(on ? "all" : s.id)}
            className={cn("group panel flex min-w-0 flex-col justify-start overflow-hidden rounded-xl text-left transition-[border-color,opacity]", on ? "border-rind ring-2 ring-rind" : "hover:border-zinc-600", tab !== "all" && !on && "opacity-65 hover:opacity-100")}>
            <span className="block h-12 w-full overflow-hidden sm:h-28"><img src={s.src} alt="" style={{ objectPosition: s.at }} className="size-full object-cover transition-transform duration-500 group-hover:scale-105" /></span>
            <span className="block px-2.5 py-3 sm:px-5 sm:py-4"><span className="block font-display text-2xl leading-none font-bold tabular-nums sm:text-3xl">{counts[s.id]}</span><span className="mt-1.5 block text-xs leading-tight text-mute sm:mt-2 sm:text-sm">{s.label}</span></span>
          </button>
        );
      })}
    </div>
  );
}
