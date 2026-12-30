import { useMemo, useState } from "react";
import { Image as ImageIcon } from "lucide-react";
import { GRADE_NAME, type Coin, type Grade, type Metal } from "@/lib/coins";
import { useIcons } from "@/lib/icons";
import { cn } from "@/lib/utils";
import { PotOfGold } from "@/screens/PotOfGold";
import { CoinPot } from "./CoinPot";
import { Modal, Picture } from "./ui";
import { ShimmerButton } from "./watermelon/shimmer-button";

const GROUPS: { metal: Metal; label: string }[] = [
  { metal: "gold", label: "High potential targets" }, { metal: "silver", label: "Contact next" }, { metal: "copper", label: "Not a fit yet" },
];
import cavern from "@/art/cavern.webp";
const SIZE: Record<Grade, string> = { 1: "size-16", 2: "size-14", 3: "size-12" }, MORE = 48;

/** The pot, opened up: every company is a coin with its logo, sorted by what it's worth. */
export function PotDialog({ open, onClose, coins, icons, onIcons, onPick }: { open: boolean; onClose: () => void; coins: Coin[]; icons: boolean; /** Turns logos on. */ onIcons?: () => void; onPick: (id: string) => void }) {
  const [only, setOnly] = useState<Metal | null>(null), [shown, setShown] = useState<Record<string, number>>({});
  const iconOf = useIcons(coins, icons && open), byId = useMemo(() => new Map(coins.map((c) => [c.id, c])), [coins]);
  // The best ones only: more than this and no coin in the heap can be read. The shelf below has them all.
  const some = useMemo(() => { const x = only ? coins.filter((c) => c.metal === only) : coins; return [...x.filter((c) => c.metal !== "copper").slice(0, 36), ...x.filter((c) => c.metal === "copper").slice(0, matchMedia("(min-width: 640px)").matches ? 24 : 6)]; }, [coins, only]);
  return (
    <Modal open={open} onClose={onClose} title="Your pot" wide="full">
      <div className="band relative -mx-6 overflow-hidden">
        <img src={cavern} alt="" className="absolute inset-0 size-full object-cover object-[50%_88%] brightness-75" />
        <CoinPot quiet close logos={(id) => iconOf(byId.get(id)?.domain)} coins={some} className="relative h-[42dvh] min-h-64" fallback={<PotOfGold coins={some.length} className="h-52 w-auto" />} onPick={onPick}
          label={(id) => { const c = byId.get(id); return c && <span><span className="line-clamp-2 font-semibold">{c.name}</span><span className="text-mute">{GRADE_NAME[c.metal][c.grade]}, score {c.score}</span></span>; }} />
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label="Show">
        {[{ metal: null, label: "All" }, ...GROUPS].map((g) => {
          const n = g.metal ? coins.filter((c) => c.metal === g.metal).length : coins.length;
          return n > 0 && <button key={g.label} type="button" aria-pressed={only === g.metal} onClick={() => setOnly(g.metal)} className={cn("inline-flex h-10 items-center gap-2 rounded-lg border px-3 text-sm font-medium", only === g.metal ? "border-rind bg-rind/10" : "border-line hover:bg-ink-3")}>{g.metal && <span aria-hidden className={cn("struck size-5", `struck-${g.metal}-1`)} />}{g.label} <span className="text-mute tabular-nums">{n.toLocaleString()}</span></button>;
        })}
        {onIcons && !icons && <ShimmerButton size="sm" variant="ghost" className="ml-auto" onClick={onIcons}><ImageIcon size={14} /> Show logos</ShimmerButton>}
      </div>
      {GROUPS.filter((g) => !only || only === g.metal).flatMap((g) => ([1, 2, 3] as const).map((grade) => {
        const here = coins.filter((c) => c.metal === g.metal && c.grade === grade), key = g.metal + grade, max = shown[key] ?? MORE;
        if (!here.length) return null;
        const hi = here[0]!.score, lo = here.at(-1)!.score;
        return (
          <section key={key} className="mt-6">
            <h3 className="flex items-baseline gap-2 border-b border-line pb-2 font-semibold">{GRADE_NAME[g.metal][grade]} <span className="text-sm font-normal text-mute">{hi === lo ? `Score ${hi}` : `Scores ${lo} to ${hi}`}</span><span className="ml-auto text-sm font-normal text-mute tabular-nums">{here.length.toLocaleString()}</span></h3>
            <ul className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-x-2 gap-y-4">
              {here.slice(0, max).map((c) => {
                const icon = iconOf(c.domain);
                return (
                  <li key={c.id}>
                    <button type="button" onClick={() => onPick(c.id)} className="group flex w-full flex-col items-center gap-1.5 rounded-lg p-1.5 text-center hover:bg-ink-3">
                      <span className="grid h-16 place-items-center"><span aria-hidden className={cn("struck", `struck-${c.metal}-${c.grade}`, SIZE[c.grade])}>{icon ? <span className="grid size-[68%] place-items-center overflow-hidden rounded-full bg-white p-[12%]"><img src={icon} alt="" className="size-full object-contain" /></span> : <Picture name={c.name} type={c.type} className="size-[52%]" />}</span></span>
                      <span className="line-clamp-2 min-h-[2lh] text-xs leading-tight font-medium" title={c.name}>{c.name}</span>
                      <span className="text-xs text-mute tabular-nums"><span className="sr-only">Score </span>{c.score}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {here.length > max && <button type="button" onClick={() => setShown((s) => ({ ...s, [key]: max + MORE * 2 }))} className="tap mt-3 text-sm font-semibold text-rind hover:underline">Show {Math.min(MORE * 2, here.length - max)} more</button>}
          </section>
        );
      }))}
    </Modal>
  );
}
