import type { ReactNode } from "react";
import { groupOf, typeOf, type ScoredAccount } from "@potluck/core";
import { CAN_APOLLO } from "@/lib/meta";
import { cn } from "@/lib/utils";
import { CompanyIcon, TierBadge } from "@/components/ui";

export const placeText = (s: ScoredAccount) => [s.account.fields.city, s.account.fields.state ?? s.account.fields.country].filter(Boolean).join(", ");
const cell = "px-3 py-2.5 align-middle";
const wide = "hidden lg:table-cell";

/** Companies as rows: group, name, type, place, contact, score. A row opens on click; the tick box and the website don't. */
export function CompanyTable({ rows, icons, picked, onPick, onAll, onOpen, open, head }: {
  rows: ScoredAccount[]; icons: boolean; onOpen: (id: string) => void; open?: string | null;
  picked?: Set<string>; onPick?: (id: string) => void; onAll?: () => void;
  /** Sortable headings for group, company and score, when the screen has them. */
  head?: { group: ReactNode; name: ReactNode; score: ReactNode; sorted?: { key: "group" | "name" | "score"; dir: 1 | -1 } | null };
}) {
  const all = !!picked && rows.length > 0 && rows.every((s) => picked.has(s.account.id));
  const aria = (k: "group" | "name" | "score") => (head ? (head.sorted?.key === k ? (head.sorted.dir === 1 ? "ascending" : "descending") : "none") : undefined);
  // A column nobody fills only squeezes the names.
  const typed = rows.some((s) => typeOf(s.account)), reach = rows.some((s) => s.account.fields.contact);
  const long = rows.some((s) => groupOf(s).length > 2);
  return (
    <table className="w-full table-fixed text-sm">
      <thead>
        <tr className="border-b border-line text-left text-xs text-mute">
          {picked && <th scope="col" className="w-10 py-2 pl-4"><input type="checkbox" aria-label={`Top ${rows.length}`} className="block h-4 w-4 accent-rind" checked={all} onChange={onAll} /></th>}
          <th scope="col" aria-sort={aria("group")} className={cn(cell, "py-2 font-medium", long ? "w-28" : "w-18")}>{head?.group ?? "Group"}</th>
          <th scope="col" aria-sort={aria("name")} className={cn(cell, "py-2 font-medium")}>{head?.name ?? "Company"}</th>
          {typed && <th scope="col" className={cn(cell, wide, "w-[19%] py-2 font-medium")}>Type</th>}
          <th scope="col" className={cn(cell, wide, "w-[16%] py-2 font-medium")}>Place</th>
          {reach && <th scope="col" className={cn(cell, wide, "w-[20%] py-2 font-medium")}>Contact</th>}
          <th scope="col" aria-sort={aria("score")} className={cn(cell, "w-20 py-2 text-right font-medium")}>{head?.score ?? "Score"}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((s) => {
          const a = s.account, f = a.fields, type = typeOf(a), place = placeText(s);
          return (
            <tr key={a.id} tabIndex={0} aria-label={`${a.name}, group ${groupOf(s)}${s.grade ? `, ${s.tier.toLowerCase()}` : ""}, score ${s.fit}`}
              onClick={(e) => { if (!(e.target as Element).closest("input, a")) onOpen(a.id); }}
              onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onOpen(a.id); } }}
              className={cn("cursor-pointer border-b border-line last:border-b-0 hover:bg-ink-3/60 focus-visible:bg-ink-3 focus-visible:outline-none", (open === a.id || picked?.has(a.id)) && "bg-ink-3")}>
              {picked && <td className="py-2.5 pl-4"><input type="checkbox" aria-label={a.name} className="block h-4 w-4 accent-rind" checked={picked.has(a.id)} onChange={() => onPick?.(a.id)} /></td>}
              <td className={cell}><TierBadge static tier={groupOf(s) === "ENTERPRISE" ? "Huge" : groupOf(s)} /></td>
              <td className={cell}>
                <div className="flex items-center gap-3">
                  <CompanyIcon name={a.name} domain={a.domain} on={CAN_APOLLO && icons} className="hidden h-8 w-8 sm:grid" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2"><span className="truncate font-medium text-zinc-100" title={a.name}>{a.name}</span>{s.grade && <TierBadge static tier={s.tier} />}</div>
                    {a.domain && <div className="truncate text-xs text-mute"><a href={`https://${a.domain}`} target="_blank" rel="noreferrer noopener" className="hover:text-rind hover:underline">{a.domain}</a></div>}
                    {(type || place) && <div className="truncate text-xs text-mute lg:hidden">{[type, place].filter(Boolean).join(", ")}</div>}
                  </div>
                </div>
              </td>
              {typed && <td className={cn(cell, wide, "truncate text-zinc-300")} title={type}>{type}</td>}
              <td className={cn(cell, wide, "truncate text-zinc-300")} title={place}>{place}</td>
              {reach && <td className={cn(cell, wide)}>{f.contact ? <><div className="truncate text-zinc-300" title={String(f.contact)}>{String(f.contact)}</div>{f.contact_title && <div className="truncate text-xs text-mute" title={String(f.contact_title)}>{String(f.contact_title)}</div>}</> : null}</td>}
              <td className={cn(cell, "text-right font-medium tabular-nums")} title={`${s.score} pts`}>{s.fit}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
