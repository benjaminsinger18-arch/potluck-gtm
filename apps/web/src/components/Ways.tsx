import { useEffect, useState } from "react";
import { Mail, Phone, Radar, UserRound } from "lucide-react";
import type { Account, Draft } from "@potluck/core";
import { bridgeAlive, bridgeToken } from "@/lib/bridge";
import { buyerOf, emailWay, likelyWay, linkedinWay, phoneWay } from "@/lib/reach";
import { CONTACT_SOURCES, contactHosts, findContacts, reachable, wasChecked } from "@/lib/contacts";
import { allowDuring } from "@/lib/egress";
import { useWs } from "@/lib/store";
import { cn } from "@/lib/utils";
import { toast } from "@/components/watermelon/toast";

/** Looked up since the app opened, so opening the same company twice doesn't ask twice. */
const tried = new Set<string>();

/** Not the direct way, and it says so. */
const Backup = ({ children }: { children: string }) => <span className="mt-0.5 block text-xs font-normal text-mute"><span className="mr-1.5 rounded bg-ink-3 px-1.5 py-px font-semibold text-zinc-300">Backup</span>{children}</span>;

/** Who to reach and how: name, number, address and LinkedIn. Reads the company's own site for whoever holds the job you sell to. */
export function Ways({ a, letter }: { a: Account; letter?: Draft }) {
  const { ws, update, demo } = useWs(), buyer = buyerOf(ws), [busy, setBusy] = useState(false);
  const t = (k: string) => String(a.fields[k] ?? "").trim(), who = t("contact"), key = `${a.id}:${buyer}`;
  const [phone, email, linkedin] = [phoneWay(a, buyer), emailWay(a, buyer, letter), linkedinWay(a, buyer)], full = !!who && phone.known && email.known;
  const allowed = CONTACT_SOURCES.every((id) => ws.sources.includes(id));

  const look = async (asked: boolean) => {
    if (demo) return;
    tried.add(key); setBusy(true);
    // Pressing the button is a yes to every place it names, from then on.
    if (asked && !allowed) update((w) => ({ ...w, sources: [...new Set([...w.sources, ...CONTACT_SOURCES])] }));
    const bridge = await bridgeAlive(bridgeToken()).catch(() => false);
    let was = a;
    const put = (got?: Account) => { if (!got || got === was) return; const old = was; was = got; update((w) => ({
      ...w, accounts: w.accounts.map((x) => (x.id !== a.id ? x : x === old ? got : { ...got, ...x, fields: { ...got.fields, ...x.fields }, lists: { ...got.lists, ...x.lists } })), // what you changed meanwhile wins
      // Written before we knew who it was for.
      drafts: w.drafts.map((d) => { const first = String(got.fields.contact ?? "").replace(/^(?:Dr|Mr|Mrs|Ms)\.? /, "").split(" ")[0]; return d.accountId === a.id && !d.sent && first && !who ? { ...d, body: d.body.replace(/^(Hi|Hello|Hey) there\b/, `$1 ${first}`) } : d; }),
    })); };
    const { accounts: [got], failed } = await allowDuring(contactHosts(bridge), () => findContacts([a], new AbortController().signal, bridge, buyer, ([x]) => put(x))).catch((e: unknown) => ({ accounts: [a], failed: (e as Error).message }));
    setBusy(false);
    put(got);
    if (asked) toast(failed ?? (got && reachable(got) ? "Found someone to reach" : got && wasChecked(got) ? "No contact found" : "Some places didn't answer. Try again later."), !failed && got && reachable(got) ? "ok" : "info");
  };
  useEffect(() => { if (allowed && !full && !tried.has(key)) void look(false); }, [key, allowed]); // eslint-disable-line react-hooks/exhaustive-deps

  const likely = likelyWay(a, letter), stand = t("contact_backup"), // Not again what is already above.
    others = (a.lists?.other_contacts ?? []).filter((o) => !o.split(/: (?=[^:]*$)/)[1]?.split(", ").every((h) => h === t("phone") || h === t("email")));
  const rows = [{ k: "call", Icon: Phone, w: phone }, { k: "email", Icon: Mail, w: email }, ...(likely ? [{ k: "likely", Icon: Mail, w: likely }] : []), { k: "linkedin", Icon: UserRound, w: linkedin }];
  return (
    <div aria-label="Who to reach" role="group" aria-busy={busy}>
      {who && <div className="font-semibold">{who}{t("contact_title") && <span className="block text-sm font-normal text-mute">{t("contact_title")}</span>}{stand && <Backup>{stand}</Backup>}</div>}
      <ul className={cn("flex text-sm", who && "mt-1.5", letter ? "flex-wrap gap-x-8 gap-y-2" : "flex-col items-start gap-1.5")}>
        {rows.map(({ k, Icon, w }) => (
          <li key={k} className="min-w-0"><a href={w.href} data-reach className={cn("tap inline-flex min-w-0 items-center gap-1.5 break-all hover:underline", w.known || k === "linkedin" ? "font-semibold text-rind" : "text-mute")} {...(/^http/.test(w.href) ? { target: "_blank", rel: "noreferrer noopener" } : {})}><Icon size={14} className="shrink-0" aria-hidden /> {w.text}</a>{w.backup ? <Backup>{w.backup}</Backup> : w.whose && <span className="ml-1.5 text-mute">{w.whose === who ? "Direct" : w.whose}</span>}</li>
        ))}
      </ul>
      {!busy && !reachable(a) && wasChecked(a) && <p className="mt-2 text-sm font-medium">No contact found. <span className="font-normal text-mute">Their website, the registers and the map name nobody, so the links above search for you.</span></p>}
      {others.length > 0 && <div className="mt-3"><p className="text-xs font-semibold text-mute">Others you can try</p><ul className="mt-1 space-y-1.5 text-sm">{others.map((o) => { const [name = "", how = ""] = o.split(/: (?=[^:]*$)/); return <li key={o}><span className="block">{name}</span><span className="flex flex-wrap gap-x-3">{how.split(", ").map((h) => <a key={h} data-reach href={h.includes("@") ? `mailto:${h}` : `tel:${h.replace(/ ext.*$/, "").replace(/[^\d+]/g, "")}`} className="tap break-all text-xs font-medium text-rind hover:underline">{h}</a>)}</span></li>; })}</ul></div>}
      {!demo && !full && !(tried.has(key) && !busy && wasChecked(a)) && <><button type="button" disabled={busy} onClick={() => void look(true)} className="tap mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-mute hover:text-rind"><Radar size={14} className={cn(busy && "animate-spin")} aria-hidden /> {busy ? "Looking everywhere" : `Find the ${buyer || "right person"}`}</button>{!allowed && !busy && <span className="mt-0.5 block text-xs text-mute">Reads {a.domain ?? "their website"}, then public registers, Wikidata and the map. They see the company's name, town or web address.</span>}</>}
    </div>
  );
}
