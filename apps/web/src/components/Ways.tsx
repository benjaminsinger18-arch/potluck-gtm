import { useEffect, useState } from "react";
import { Mail, MapPin, Phone, Radar, UserRound } from "lucide-react";
import type { Account, Draft } from "@potluck/core";
import { SOURCES } from "@potluck/sources";
import { bridgeAlive, bridgeToken } from "@/lib/bridge";
import { canRun, findInfo } from "@/lib/find-info";
import { buyerOf, emailWay, likelyWay, linkedinWay, phoneWay } from "@/lib/reach";
import { allowDuring } from "@/lib/egress";
import { useWs } from "@/lib/store";
import { cn } from "@/lib/utils";
import { toast } from "@/components/watermelon/toast";

const SITE = SOURCES.find((s) => s.id === "website")!, MAP = SOURCES.find((s) => s.id === "mapphone")!;
/** Looked up since the app opened, so opening the same company twice doesn't ask twice. */
const tried = new Set<string>();

/** Not the direct way, and it says so. */
const Backup = ({ children }: { children: string }) => <span className="mt-0.5 block text-xs font-normal text-mute"><span className="mr-1.5 rounded bg-ink-3 px-1.5 py-px font-semibold text-zinc-300">Backup</span>{children}</span>;

/** Who to reach and how: name, number, address and LinkedIn. Reads the company's own site for whoever holds the job you sell to. */
export function Ways({ a, letter }: { a: Account; letter?: Draft }) {
  const { ws, update, demo } = useWs(), buyer = buyerOf(ws), [busy, setBusy] = useState(false);
  const t = (k: string) => String(a.fields[k] ?? "").trim(), who = t("contact"), key = `${a.id}:${buyer}`;
  const [phone, email, linkedin] = [phoneWay(a, buyer), emailWay(a, buyer, letter), linkedinWay(a, buyer)], full = !!who && phone.known && email.known;
  const allowed = ws.sources.includes(SITE.id);

  const look = async (asked: boolean) => {
    if (!a.domain || demo) return;
    tried.add(key);
    if (!canRun(SITE, await bridgeAlive(bridgeToken()).catch(() => false))) { if (asked) toast("Reading websites needs the helper app. See the guide.", "info"); return; }
    if (asked && !allowed) update((w) => ({ ...w, sources: [...new Set([...w.sources, SITE.id])] }));
    setBusy(true);
    const stop = new AbortController().signal;
    let { accounts: [got], errors, failed } = await findInfo([a], [SITE], stop, undefined, buyer);
    // Their site gave no number: the public map often has one. Only when that source is on; else there is a button that says what it sends.
    if (got && !got.fields.phone && (ws.sources.includes(MAP.id))) { const r = await findInfo([got], [MAP], stop, undefined, buyer); got = r.accounts[0] ?? got; }
    setBusy(false);
    if (got && got !== a) update((w) => ({
      ...w, accounts: w.accounts.map((x) => (x.id === a.id ? got : x)),
      // Written before we knew who it was for.
      drafts: w.drafts.map((d) => { const first = String(got.fields.contact ?? "").replace(/^(?:Dr|Mr|Mrs|Ms)\.? /, "").split(" ")[0]; return d.accountId === a.id && !d.sent && first && !who ? { ...d, body: d.body.replace(/^(Hi|Hello|Hey) there\b/, `$1 ${first}`) } : d; }),
    }));
    if (asked) { const f = got?.fields ?? {}; toast(got && got !== a && (f.contact || f.phone || f.email) ? got.fields._src_phone === MAP.id ? "Found a number on the public map" : "Found on their website" : failed ?? (errors.length ? "Their website didn't answer" : "Their website doesn't say"), got !== a ? "ok" : "info"); }
  };
  /** One question to the public map, for this company only. Doesn't turn the source on. */
  const askMap = async () => {
    tried.add(`map:${a.id}`); setBusy(true);
    const { accounts: [got], errors } = await allowDuring(MAP.hosts, () => findInfo([a], [MAP], new AbortController().signal, undefined, buyer));
    setBusy(false);
    if (got?.fields.phone && got !== a) { update((w) => ({ ...w, accounts: w.accounts.map((x) => (x.id === a.id ? got : x)) })); toast("Found a number on the public map", "ok"); }
    else toast(errors.length ? "OpenStreetMap didn't answer" : "No number on the public map", "info");
  };
  useEffect(() => { if (allowed && !full && !tried.has(key)) void look(false); }, [key, allowed]); // eslint-disable-line react-hooks/exhaustive-deps

  const likely = likelyWay(a, letter), stand = t("contact_backup");
  const rows = [{ k: "call", Icon: Phone, w: phone }, { k: "email", Icon: Mail, w: email }, ...(likely ? [{ k: "likely", Icon: Mail, w: likely }] : []), { k: "linkedin", Icon: UserRound, w: linkedin }];
  return (
    <div aria-label="Who to reach" role="group" aria-busy={busy}>
      {who && <div className="font-semibold">{who}{t("contact_title") && <span className="block text-sm font-normal text-mute">{t("contact_title")}</span>}{stand && <Backup>{stand}</Backup>}</div>}
      <ul className={cn("flex text-sm", who && "mt-1.5", letter ? "flex-wrap gap-x-8 gap-y-2" : "flex-col items-start gap-1.5")}>
        {rows.map(({ k, Icon, w }) => (
          <li key={k} className="min-w-0"><a href={w.href} data-reach className={cn("tap inline-flex min-w-0 items-center gap-1.5 break-all hover:underline", w.known || k === "linkedin" ? "font-semibold text-rind" : "text-mute")} {...(/^http/.test(w.href) ? { target: "_blank", rel: "noreferrer noopener" } : {})}><Icon size={14} className="shrink-0" aria-hidden /> {w.text}</a>{w.backup ? <Backup>{w.backup}</Backup> : w.whose && w.whose !== who && <span className="ml-1.5 text-mute">{w.whose}</span>}</li>
        ))}
      </ul>
      {!demo && a.domain && !full && !(who && tried.has(key) && !busy) && <button type="button" disabled={busy} onClick={() => void look(true)} className="tap mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-mute hover:text-rind"><Radar size={14} className={cn(busy && "animate-spin")} aria-hidden /> {busy ? (tried.has(`map:${a.id}`) ? "Asking OpenStreetMap" : `Reading ${a.domain}`) : `Find the ${buyer || "right person"} on ${a.domain}`}</button>}
      {!demo && !busy && !phone.known && (!a.domain || tried.has(key)) && !tried.has(`map:${a.id}`) && !ws.sources.includes(MAP.id) && <button type="button" onClick={() => void askMap()} className="tap mt-2 flex items-center gap-1.5 text-left text-sm font-medium text-mute hover:text-rind"><MapPin size={14} className="shrink-0" aria-hidden /> Look for a number on OpenStreetMap (sends their name and town)</button>}
    </div>
  );
}
