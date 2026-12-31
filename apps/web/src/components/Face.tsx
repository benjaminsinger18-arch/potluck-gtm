import type { Account } from "@potluck/core";
import { useFace } from "@/lib/faces";
import { CAN_APOLLO } from "@/lib/meta";
import { useWs } from "@/lib/store";
import { cn } from "@/lib/utils";

/** The contact: their photo from the company's own team page, else their initials. */
export function Face({ a, className }: { a: Account; className?: string }) {
  const { ws, demo } = useWs(), src = useFace(a, CAN_APOLLO && !!ws.icons && !demo), w = String(a.fields.contact ?? "").replace(/,.*$/, "").replace(/^(?:Dr|Mr|Mrs|Ms)\.? /, "").trim().split(/\s+/);
  const look = cn("grid size-9 shrink-0 place-items-center overflow-hidden rounded-full", className);
  return src ? <span aria-hidden className={look}><img src={src} alt="" className="size-full object-cover" /></span>
    : <span aria-hidden className={cn("bg-rind/12 font-display text-xs font-bold text-rind", look)}>{`${w[0]?.[0] ?? ""}${w.length > 1 ? w.at(-1)![0] : ""}`.toUpperCase()}</span>;
}
