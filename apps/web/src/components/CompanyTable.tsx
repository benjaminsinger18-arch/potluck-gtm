import { useState, type ReactNode } from "react";
import { CHANNELS, groupOf, sayName, typeOf, type ScoredAccount } from "@potluck/core";
import { CAN_APOLLO } from "@/lib/meta";
import { cn, sayDay } from "@/lib/utils";
import { CHANNEL_ICON } from "@/lib/draft";
import { buyerOf, linkedinWay } from "@/lib/reach";
import { useWs } from "@/lib/store";
import { CompanyIcon, TierBadge } from "@/components/ui";
import { ContactCell, contactLine } from "@/components/ContactCell";
import { ReachDialog } from "@/components/ReachDialog";

const METAL: Record<string, string> = { A: "metal-A", B: "metal-B", C: "metal-C" };
export const placeText = (s: ScoredAccount) => [s.account.fields.city, s.account.fields.state ?? s.account.fields.country].filter(Boolean).join(", ");
const cell = "px-3 py-2.5 align-middle";
// Columns come in by the width of the table, not the screen, so the name always keeps room.
const at = { md: "hidden @2xl:table-cell", lg: "hidden @3xl:table-cell", xl: "hidden @4xl:table-cell", "2xl": "hidden @5xl:table-cell", "3xl": "hidden @7xl:table-cell" };

type OnReach = (s: ScoredAccount, c: "call" | "email") => void;
/** Reach them straight from the row: the email to that person, their LinkedIn in a new tab, or the number to call. */
function Reach({ s, onReach, words }: { s: ScoredAccount; onReach: OnReach; words?: boolean }) {
  const { ws } = useWs();
  if (!["A", "B", "C"].includes(s.tier)) return null; // customers and excluded ones don't get cold messages
  return (
    <span className={cn("flex", words ? "gap-1" : "gap-0.5")}>
      {CHANNELS.map((c) => {
        const Icon = CHANNEL_ICON[c.id], look = cn("inline-flex h-9 items-center justify-center gap-1.5 rounded-lg text-rind hover:bg-rind/10", words ? "gap-1 border border-line px-2 text-xs font-semibold" : "w-9"), inside = <><Icon size={words ? 14 : 17} aria-hidden />{words && c.label}</>;
        if (c.id === "linkedin") { const w = linkedinWay(s.account, buyerOf(ws, s.account)); return <a key={c.id} href={w.href} target="_blank" rel="noreferrer noopener" title={w.text} aria-label={`LinkedIn for ${s.account.name}`} className={look}>{inside}</a>; }
        const id = c.id, say = id === "call" ? "Call" : "Email";
        return <button key={id} type="button" title={say} aria-label={`${say} ${s.account.name}`} onClick={() => onReach(s, id)} className={look}>{inside}</button>;
      })}
    </span>
  );
}

/** Companies as rows: group, name, type, place, contact, score. A row opens on click; the tick box and the website don't. */
export function CompanyTable({ rows, icons, picked, onPick, onAll, onOpen, open, head, touched, reach: canReach }: {
  /** Adds the message buttons to each row. */
  reach?: boolean;
  /** Who you already contacted, shown next to the name. */
  touched?: Map<string, { last: string; replied?: string }>;
  rows: ScoredAccount[]; icons: boolean; onOpen: (id: string) => void; open?: string | null;
  picked?: Set<string>; onPick?: (id: string) => void; onAll?: () => void;
  /** Sortable headings for group, company and score, when the screen has them. */
  head?: { group: ReactNode; name: ReactNode; score: ReactNode; sorted?: { key: "group" | "name" | "score"; dir: 1 | -1 } | null };
}) {
  const [to, setTo] = useState<{ s: ScoredAccount; c: "call" | "email" } | null>(null), onReach: OnReach | undefined = canReach ? (s, c) => setTo({ s, c }) : undefined;
  const all = !!picked && rows.length > 0 && rows.every((s) => picked.has(s.account.id));
  const aria = (k: "group" | "name" | "score") => (head ? (head.sorted?.key === k ? (head.sorted.dir === 1 ? "ascending" : "descending") : "none") : undefined);
  // A column nobody fills only squeezes the names.
  const typed = rows.filter((s) => typeOf(s.account)).length > rows.length / 3, placed = rows.some((s) => placeText(s));
  const reachable = !!onReach && rows.some((s) => ["A", "B", "C"].includes(s.tier)), reach = reachable || rows.some((s) => contactLine(s.account));
  const long = rows.some((s) => groupOf(s).length > 2);
  const reasons = (s: ScoredAccount) => s.why.filter((w) => w.startsWith("+")).sort((x, y) => parseFloat(y) - parseFloat(x)).map((w) => w.replace(/^\+[\d.]+ /, ""));
  const why = rows.some((s) => reasons(s).length > 0);
  // Reasons, type and contact together leave the name no room at any width, so the type stays under the name then.
  const typeCol = typed && !(reach && why);
  const whyAt = reach ? at["3xl"] : reachable ? at.xl : at.md, wide = reach || (reachable && why), typeAt = wide ? at["3xl"] : at.xl;
  const under = !typeCol ? "" : wide ? "@7xl:hidden" : "@4xl:hidden";
  return (
    <div className="@container">
    {to && <ReachDialog s={to.s} channel={to.c} onClose={() => setTo(null)} />}
    <table className="w-full table-fixed text-sm">
      <thead>
        <tr className="border-b border-line text-left text-xs text-zinc-400">
          {picked && <th scope="col" className="w-10 py-2 pl-4"><input type="checkbox" aria-label={`Top ${rows.length}`} className="block h-4 w-4 accent-rind" checked={all} onChange={onAll} /></th>}
          <th scope="col" aria-sort={aria("group")} className={cn(cell, "py-2 font-medium", long ? "w-28" : "w-14 @xl:w-18")}>{head?.group ?? "Group"}</th>
          <th scope="col" aria-sort={aria("name")} className={cn(cell, "py-2 font-medium")}>{head?.name ?? "Company"}</th>
          {why && <th scope="col" className={cn(cell, whyAt, "w-[24%] py-2 font-medium")}>Why</th>}
          {typeCol && <th scope="col" className={cn(cell, typeAt, "w-[15%] py-2 font-medium")}>Type</th>}
          {placed && <th scope="col" className={cn(cell, at.md, "w-[14%] py-2 font-medium")}>Place</th>}
          {reach && <th scope="col" className={cn(cell, at.lg, "w-[24%] py-2 font-medium @4xl:w-[30%]", why && "@7xl:w-[24%]")}>Who to reach</th>}
          {reachable && <th scope="col" className={cn(cell, "hidden w-32 py-2 font-medium @xl:table-cell")}>Write or call</th>}
          <th scope="col" aria-sort={aria("score")} className={cn(cell, "w-24 py-2 pr-4 text-right font-medium")}>{head?.score ?? "Score"}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((s) => {
          const a = s.account, type = typeOf(a), place = placeText(s), t = touched?.get(a.id);
          return (
            <tr key={a.id} tabIndex={0} aria-label={`${a.name}, group ${groupOf(s)}${s.grade ? `, ${s.tier.toLowerCase()}` : ""}, score ${s.fit}`}
              onClick={(e) => { if (!(e.target as Element).closest("input, a, button")) onOpen(a.id); }}
              onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onOpen(a.id); } }}
              className={cn("cursor-pointer border-b border-line last:border-b-0 hover:bg-ink-3/60 focus-visible:bg-ink-3", (open === a.id || picked?.has(a.id)) && "bg-ink-3")}>
              {picked && <td className="py-2.5 pl-4"><input type="checkbox" aria-label={a.name} className="block h-4 w-4 accent-rind" checked={picked.has(a.id)} onChange={() => onPick?.(a.id)} /></td>}
              <td className={cn(cell, "align-top @xl:align-middle")}><TierBadge static tier={groupOf(s) === "ENTERPRISE" ? "Huge" : groupOf(s)} />
                {/* Narrow lists have the picture under the badge, so the name keeps its room. */}
                <CompanyIcon name={a.name} domain={a.domain} type={type} on={CAN_APOLLO && icons} className="mt-2 h-7 w-7 @xl:hidden" />
              </td>
              <td className={cell}>
                <div className="flex items-center gap-3">
                  <CompanyIcon name={a.name} domain={a.domain} type={type} on={CAN_APOLLO && icons} className="hidden h-8 w-8 @xl:grid" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="line-clamp-2 font-medium text-zinc-100" title={a.name}>{sayName(a.name)}</span>{s.grade && <TierBadge static tier={s.tier} />}{t && <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap", t.replied ? "bg-rind/12 text-rind" : "bg-ink-3 text-mute")}>{t.replied ? "Replied" : <><span className="sr-only @2xl:not-sr-only">Contacted </span>{sayDay(t.last)}</>}</span>}</div>
                    {a.domain && <div className={cn("truncate text-xs text-mute", reachable && "hidden @xl:block")}><a href={`https://${a.domain}`} target="_blank" rel="noreferrer noopener" className="hover:text-rind hover:underline">{a.domain}</a></div>}
                    {(type || place) && <div className={cn("line-clamp-2 text-xs text-mute", type ? under : "@2xl:hidden")}>{type}{place && <span className="@2xl:hidden">{type ? ", " : ""}{place}</span>}</div>}
                    {contactLine(a) && <div className="truncate text-xs text-zinc-300 @3xl:hidden" title={contactLine(a)}>{contactLine(a)}</div>}
                    {reachable && <div className="mt-1.5 -mr-16 @xl:hidden"><Reach s={s} onReach={onReach} words /></div>}
                  </div>
                </div>
              </td>
              {why && <td className={cn(cell, whyAt, "text-[13px] leading-snug text-zinc-400")}><span className="line-clamp-2" title={reasons(s).join("\n")}>{reasons(s).join(", ")}</span></td>}
              {typeCol && <td className={cn(cell, typeAt, "truncate text-zinc-300")} title={type}>{type}</td>}
              {placed && <td className={cn(cell, at.md, "truncate text-zinc-300")} title={place}>{place}</td>}
              {reach && <td className={cn(cell, at.lg)}><ContactCell a={a} /></td>}
              {reachable && <td className={cn(cell, "hidden @xl:table-cell")}><Reach s={s} onReach={onReach} /></td>}
              <td className={cn(cell, "pr-4 text-right align-top @xl:align-middle")} title={`${s.score} pts`}>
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
