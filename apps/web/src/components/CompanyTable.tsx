import type { ReactNode } from "react";
import { groupOf, sayName, typeOf, type ScoredAccount } from "@potluck/core";
import { CAN_APOLLO } from "@/lib/meta";
import { cn, sayDay } from "@/lib/utils";
import { CompanyIcon, TierBadge } from "@/components/ui";

const METAL: Record<string, string> = { A: "metal-A", B: "metal-B", C: "metal-C" };
export const placeText = (s: ScoredAccount) => [s.account.fields.city, s.account.fields.state ?? s.account.fields.country].filter(Boolean).join(", ");
const cell = "px-3 py-2.5 align-middle";
// Columns come in by the width of the table, not the screen, so the name always keeps room.
const at = { md: "hidden @2xl:table-cell", lg: "hidden @3xl:table-cell", xl: "hidden @4xl:table-cell", "2xl": "hidden @5xl:table-cell", "3xl": "hidden @7xl:table-cell" };

/** Companies as rows: group, name, type, place, contact, score. A row opens on click; the tick box and the website don't. */
export function CompanyTable({ rows, icons, picked, onPick, onAll, onOpen, open, head, touched }: {
  /** Who you already contacted, shown next to the name. */
  touched?: Map<string, { last: string; replied?: string }>;
  rows: ScoredAccount[]; icons: boolean; onOpen: (id: string) => void; open?: string | null;
  picked?: Set<string>; onPick?: (id: string) => void; onAll?: () => void;
  /** Sortable headings for group, company and score, when the screen has them. */
  head?: { group: ReactNode; name: ReactNode; score: ReactNode; sorted?: { key: "group" | "name" | "score"; dir: 1 | -1 } | null };
}) {
  const all = !!picked && rows.length > 0 && rows.every((s) => picked.has(s.account.id));
  const aria = (k: "group" | "name" | "score") => (head ? (head.sorted?.key === k ? (head.sorted.dir === 1 ? "ascending" : "descending") : "none") : undefined);
  // A column nobody fills only squeezes the names.
  const typed = rows.filter((s) => typeOf(s.account)).length > rows.length / 3, reach = rows.some((s) => s.account.fields.contact), placed = rows.some((s) => placeText(s));
  const long = rows.some((s) => groupOf(s).length > 2);
  const reasons = (s: ScoredAccount) => s.why.filter((w) => w.startsWith("+")).sort((x, y) => parseFloat(y) - parseFloat(x)).map((w) => w.replace(/^\+[\d.]+ /, ""));
  const why = rows.some((s) => reasons(s).length > 0);
  const whyAt = reach ? at["2xl"] : at.md, typeAt = reach ? at["3xl"] : at.xl;
  const under = !typed ? "@2xl:hidden" : reach ? "@7xl:hidden" : "@4xl:hidden";
  return (
    <div className="@container">
    <table className="w-full table-fixed text-sm">
      <thead>
        <tr className="border-b border-line text-left text-xs text-zinc-400">
          {picked && <th scope="col" className="w-10 py-2 pl-4"><input type="checkbox" aria-label={`Top ${rows.length}`} className="block h-4 w-4 accent-rind" checked={all} onChange={onAll} /></th>}
          <th scope="col" aria-sort={aria("group")} className={cn(cell, "py-2 font-medium", long ? "w-28" : "w-18")}>{head?.group ?? "Group"}</th>
          <th scope="col" aria-sort={aria("name")} className={cn(cell, "py-2 font-medium")}>{head?.name ?? "Company"}</th>
          {why && <th scope="col" className={cn(cell, whyAt, "w-[24%] py-2 font-medium")}>Why</th>}
          {typed && <th scope="col" className={cn(cell, typeAt, "w-[15%] py-2 font-medium")}>Type</th>}
          {placed && <th scope="col" className={cn(cell, at.md, "w-[16%] py-2 font-medium")}>Place</th>}
          {reach && <th scope="col" className={cn(cell, at.lg, "w-[18%] py-2 font-medium")}>Contact</th>}
          <th scope="col" aria-sort={aria("score")} className={cn(cell, "w-24 py-2 pr-4 text-right font-medium")}>{head?.score ?? "Score"}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((s) => {
          const a = s.account, f = a.fields, type = typeOf(a), place = placeText(s), t = touched?.get(a.id);
          return (
            <tr key={a.id} tabIndex={0} aria-label={`${a.name}, group ${groupOf(s)}${s.grade ? `, ${s.tier.toLowerCase()}` : ""}, score ${s.fit}`}
              onClick={(e) => { if (!(e.target as Element).closest("input, a")) onOpen(a.id); }}
              onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onOpen(a.id); } }}
              className={cn("cursor-pointer border-b border-line last:border-b-0 hover:bg-ink-3/60 focus-visible:bg-ink-3", (open === a.id || picked?.has(a.id)) && "bg-ink-3")}>
              {picked && <td className="py-2.5 pl-4"><input type="checkbox" aria-label={a.name} className="block h-4 w-4 accent-rind" checked={picked.has(a.id)} onChange={() => onPick?.(a.id)} /></td>}
              <td className={cell}><TierBadge static tier={groupOf(s) === "ENTERPRISE" ? "Huge" : groupOf(s)} /></td>
              <td className={cell}>
                <div className="flex items-center gap-3">
                  <CompanyIcon name={a.name} domain={a.domain} on={CAN_APOLLO && icons} className="hidden h-8 w-8 sm:grid" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2"><span className="line-clamp-2 font-medium text-zinc-100" title={a.name}>{sayName(a.name)}</span>{s.grade && <TierBadge static tier={s.tier} />}{t && <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap", t.replied ? "bg-lime text-seed" : "bg-ink-3 text-mute")}>{t.replied ? "Replied" : <><span className="sr-only @2xl:not-sr-only">Contacted </span>{sayDay(t.last)}</>}</span>}</div>
                    {a.domain && <div className="truncate text-xs text-mute"><a href={`https://${a.domain}`} target="_blank" rel="noreferrer noopener" className="hover:text-rind hover:underline">{a.domain}</a></div>}
                    {(type || place) && <div className={cn("truncate text-xs text-mute", type ? under : "@2xl:hidden")}>{type}{place && <span className="@2xl:hidden">{type ? ", " : ""}{place}</span>}</div>}
                  </div>
                </div>
              </td>
              {why && <td className={cn(cell, whyAt, "text-[13px] leading-snug text-zinc-400")}><span className="line-clamp-2" title={reasons(s).join("\n")}>{reasons(s).join(", ")}</span></td>}
              {typed && <td className={cn(cell, typeAt, "truncate text-zinc-300")} title={type}>{type}</td>}
              {placed && <td className={cn(cell, at.md, "truncate text-zinc-300")} title={place}>{place}</td>}
              {reach && <td className={cn(cell, at.lg)}>{f.contact ? <><div className="truncate text-zinc-300" title={String(f.contact)}>{String(f.contact)}</div>{f.contact_title && <div className="truncate text-xs text-mute" title={String(f.contact_title)}>{String(f.contact_title)}</div>}</> : null}</td>}
              <td className={cn(cell, "pr-4 text-right")} title={`${s.score} pts`}>
                <span className="font-display text-base font-bold tabular-nums">{s.fit}</span>
                <span className="mt-0.5 ml-auto block h-1 w-12 overflow-hidden rounded-full bg-ink-3" aria-hidden><span className={cn("fill block h-full rounded-full", METAL[groupOf(s)] ?? "bg-rind")} style={{ width: `${Math.max(0, Math.min(100, s.fit))}%` }} /></span>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
    </div>
  );
}
