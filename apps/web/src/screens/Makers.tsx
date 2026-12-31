import { useMemo, useState, type CSSProperties } from "react";
import { Search } from "lucide-react";
import type { Account } from "@potluck/core";
import { FindContacts } from "@/components/FindContacts";
import { LinkedInLink } from "@/components/LinkedInLink";
import { LinkedInIcon } from "@/components/LinkedInIcon";
import { MakersTab } from "@/components/MakersTab";
import { Empty, Input, SectionTitle, TierBadge } from "@/components/ui";
import { FluidTabs } from "@/components/watermelon/fluid-tabs";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";
import { go } from "@/lib/router";
import { buyerOf } from "@/lib/reach";
import { useWs } from "@/lib/store";

const BOXES = [["contact", "Name"], ["contact_title", "Job title"], ["phone", "Phone"], ["email", "Email"], ["contact_linkedin", "LinkedIn link"]] as const;
type Box = (typeof BOXES)[number][0];
const COLS = { "--cols": "minmax(0,1.3fr) minmax(0,1fr) minmax(0,1.15fr) 8.75rem minmax(0,1.75fr) minmax(0,.8fr) 2.25rem" } as CSSProperties;
const text = (v: unknown) => String(v ?? "").trim();

/** What you type is about the person in this row, so the number and address are marked as theirs. */
export function withPerson(a: Account, k: Box, v: string): Account {
  const f = { ...a.fields }, val = v.trim();
  if (val) f[k] = val; else delete f[k];
  delete f[`_src_${k}`];
  const who = text(f.contact);
  // A new name is a new person: the old one's profile and title came with the old name.
  if (k === "contact") { if (a.fields.contact) { delete f.contact_linkedin; delete f.contact_title; } delete f.contact_source; }
  if (k === "phone" || k === "email") { if (val && who) f[`${k}_for`] = who; else delete f[`${k}_for`]; }
  return { ...a, fields: f };
}

/** The people: who decides at each company, and who Potluck should look for. */
export function Makers() {
  const { ws, scored, update } = useWs(), [part, setPart] = useState(ws.accounts.length ? "people" : "titles"), [q, setQ] = useState(""), [max, setMax] = useState(40);
  const rows = useMemo(() => {
    const some = scored.some((s) => s.account.prospect), need = q.trim().toLowerCase();
    return scored.filter((s) => (!some || s.account.prospect) && ["A", "B", "C"].includes(s.tier) && (!need || `${s.account.name} ${text(s.account.fields.contact)} ${text(s.account.fields.contact_title)}`.toLowerCase().includes(need)));
  }, [scored, q]);
  const save = (id: string, k: Box, v: string) => update((w) => ({ ...w, accounts: w.accounts.map((a) => (a.id === id && text(a.fields[k]) !== v.trim() ? withPerson(a, k, v) : a)) }));
  return (
    <div>
      <SectionTitle title="Decision makers" doc="makers" sub="Who says yes at each company, and how to reach them." />
      <FluidTabs active={part} onChange={setPart} className="mb-5" tabs={[{ id: "people", label: "People" }, { id: "titles", label: "Who to look for" }]} />
      {part === "titles" ? <MakersTab /> : !ws.accounts.length ? <Empty title="No companies yet" action={<ShimmerButton onClick={() => go("find")}>Find prospects</ShimmerButton>} /> : (
        <div className="panel overflow-hidden rounded-xl">
          <FindContacts />
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
            <p className="text-sm text-mute">Type in any box. It saves by itself.</p>
            <label className="relative w-full sm:w-64"><Search size={14} className="absolute top-1/2 left-3 -translate-y-1/2 text-mute" aria-hidden /><Input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search people" placeholder="Search" className="py-2 pl-9 text-sm" /></label>
          </div>
          <div className="hidden gap-x-1 border-b border-line px-4 py-2 text-xs text-mute xl:grid xl:grid-cols-(--cols)" style={COLS} aria-hidden><span>Company</span>{BOXES.map(([k, label]) => <span key={k} className="px-2.5">{label}</span>)}</div>
          <ul style={COLS}>
            {rows.slice(0, max).map(({ account: a, tier }) => (
              <li key={a.id} className="grid gap-x-3 gap-y-2 border-b border-line px-4 py-4 last:border-0 hover:bg-ink-3/40 sm:grid-cols-2 xl:grid-cols-(--cols) xl:items-center xl:gap-x-1 xl:py-2">
                <div className="flex min-w-0 items-center gap-3 sm:col-span-2 xl:col-span-1"><TierBadge static tier={tier} /><div className="min-w-0"><div className="truncate font-semibold" title={a.name}>{a.name}</div>{buyerOf(ws, a) && <div className="truncate text-xs text-mute" title={buyerOf(ws, a)}>Looks for: {buyerOf(ws, a)}</div>}</div></div>
                {BOXES.map(([k, label]) => (
                  <label key={k} className="min-w-0 text-xs text-mute"><span className="xl:hidden">{label}</span>
                    <Input key={text(a.fields[k])} defaultValue={text(a.fields[k])} aria-label={`${label}, ${a.name}`} maxLength={200} title={text(a.fields[k])} placeholder={k === "contact" ? "Add a name" : "Add"} type={k === "email" ? "email" : k === "phone" ? "tel" : "text"} onBlur={(e) => save(a.id, k, e.target.value)} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} className="mt-1 truncate py-2 text-sm xl:mt-0 xl:border-transparent xl:bg-transparent xl:px-2.5 xl:shadow-none xl:placeholder:text-zinc-500 xl:hover:border-line xl:focus:bg-ink" /></label>
                ))}
                <LinkedInLink a={a} icon label={`LinkedIn for ${a.name}`} className="grid h-9 w-9 place-items-center rounded-lg text-zinc-300 hover:bg-rind/10 hover:text-rind"><LinkedInIcon size={17} /></LinkedInLink>
              </li>
            ))}
          </ul>
          {!rows.length && <p className="px-4 py-10 text-center text-sm text-mute">No match</p>}
          {rows.length > max && <div className="border-t border-line p-3 text-center"><ShimmerButton size="sm" variant="ghost" onClick={() => setMax(max + 80)}>Show more</ShimmerButton></div>}
        </div>
      )}
    </div>
  );
}
