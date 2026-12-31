import { Mail, Phone, Radar } from "lucide-react";
import { LinkedInIcon } from "./LinkedInIcon";
import type { Account, Draft } from "@potluck/core";
import { reachable, wasChecked } from "@/lib/contacts";
import { useLookup } from "@/lib/lookup";
import { openReach } from "@/lib/motion-out";
import { buyerOf, emailWays, linkedinWay, othersAt, phoneWay, phoneWays } from "@/lib/reach";
import { useWs } from "@/lib/store";
import { cn } from "@/lib/utils";
import { Face } from "./Face";
import { LinkedInLink } from "./LinkedInLink";

/** Starts a lookup, and says what it sends the first time. */
export function LookButton({ busy, allowed, buyer, look }: { busy: boolean; allowed: boolean; buyer: string; look: () => void }) {
  return <><button type="button" disabled={busy} onClick={look} className="tap mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-mute hover:text-rind"><Radar size={14} className={cn(busy && "animate-spin")} aria-hidden /> {busy ? "Looking everywhere" : `Find the ${buyer || "right person"}`}</button>
    {!allowed && !busy && <span className="mt-0.5 block text-xs text-mute">Sends only the name, town and web address.</span>}</>;
}

/** Who to reach and how: name, number, address and LinkedIn, each with whose it is. */
export function Ways({ a, letter }: { a: Account; letter?: Draft }) {
  const { ws } = useWs(), buyer = buyerOf(ws, a), t = (k: string) => String(a.fields[k] ?? "").trim(), who = t("contact");
  const phones = phoneWays(a), emails = emailWays(a, buyer, letter), full = !!who && phones[0]?.whose === who && emails[0]?.whose === who, find = useLookup(a, full);
  // Nothing after looking everywhere: a search is still better than a dead end.
  const none = wasChecked(a) && !find.busy, rows = [
    ...(phones.length ? phones : none ? [phoneWay(a)] : []).map((w) => ({ Icon: Phone, w })),
    ...(emails.length ? emails : none ? emailWays(a, buyer, letter, true) : []).map((w) => ({ Icon: Mail, w })), { Icon: LinkedInIcon, w: linkedinWay(a, buyer) }];
  const others = othersAt(a);
  return (
    <div aria-label="Who to reach" role="group" aria-busy={find.busy}>
      {who && <div className="flex items-center gap-3 font-semibold"><Face a={a} className="size-12 text-sm" /><span className="min-w-0">{who}{t("contact_title") && <span className="block text-sm font-normal text-mute">{t("contact_title")}</span>}</span></div>}
      <ul className={cn("flex text-sm", who && "mt-3", letter ? "flex-wrap gap-x-8 gap-y-2" : "flex-col items-start gap-1.5")}>
        {rows.map(({ Icon, w }) => (
          <li key={w.href} className="flex min-w-0 flex-wrap items-center">{Icon === LinkedInIcon ? <LinkedInLink a={a} className="tap inline-flex min-w-0 items-center gap-1.5 break-all font-semibold text-linkedin hover:underline"><Icon size={14} className="shrink-0" aria-hidden /> {w.text}</LinkedInLink>
            : /^(?:tel|mailto):/.test(w.href) ? <a href={w.href} onClick={(e) => { e.preventDefault(); openReach(a.id, Icon === Phone ? "call" : "email", w); }} className={cn("tap inline-flex min-w-0 items-center gap-1.5 break-all hover:underline", w.known || Icon === LinkedInIcon ? "font-semibold text-rind" : "text-mute")}><Icon size={14} className="shrink-0" aria-hidden /> {w.text}</a>
            : <a href={w.href} data-reach target="_blank" rel="noreferrer noopener" className={cn("tap inline-flex min-w-0 items-center gap-1.5 break-all hover:underline", w.known || Icon === LinkedInIcon ? "font-semibold text-rind" : "text-mute")}><Icon size={14} className="shrink-0" aria-hidden /> {w.text}</a>}{w.whose && <span className="ml-1.5 text-mute">{w.whose === who ? "Direct" : w.whose}</span>}</li>
        ))}
      </ul>
      {!find.busy && !reachable(a) && wasChecked(a) && <p className="mt-2 text-sm font-medium">No contact found. <span className="font-normal text-mute">Try the links above.</span></p>}
      {others.length > 0 && <div className="mt-3"><p className="text-xs font-semibold text-mute">Others you can try</p><ul className="mt-1 space-y-1.5 text-sm">{others.map((o) => <li key={o.who}><span className="block">{o.who}</span><span className="flex flex-wrap gap-x-3">{o.ways.map((w) => <a key={w.text} href={w.href} onClick={(e) => { e.preventDefault(); openReach(a.id, w.href.startsWith("tel:") ? "call" : "email", w); }} className="tap break-all text-xs font-medium text-rind hover:underline">{w.text}</a>)}</span></li>)}</ul></div>}
      {find.canLook && <LookButton {...find} />}
    </div>
  );
}
