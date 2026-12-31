import { ExternalLink, Mail, Phone } from "lucide-react";
import type { Account } from "@potluck/core";
import { useRun } from "@/lib/contact-run";
import { wasChecked } from "@/lib/contacts";
import { openReach } from "@/lib/motion-out";
import { emailWays, phoneWay, type Way } from "@/lib/reach";
import { Face } from "./Face";
import { LinkedInLink } from "./LinkedInLink";

const text = (v: unknown) => String(v ?? "").trim();

/** Nobody known yet. A click here opens the company, like the rest of the row; the button above the list looks everyone up. */
function Missing() {
  return <span className="text-xs text-mute">{useRun() ? "Looking" : <><span aria-hidden>–</span><span className="sr-only">No contact yet</span></>}</span>;
}

/** Who to reach at a company, in a list: the person, then each number and address with whose it is. */
export function ContactCell({ a, buttons, brief }: { a: Account; /** The row has its own LinkedIn button. */ buttons?: boolean; /** Just the person, when there is one. */ brief?: boolean }) {
  const who = text(a.fields.contact), title = text(a.fields.contact_title);
  const phone = phoneWay(a), email = emailWays(a, "")[0];
  const line = (w: Way, Icon: typeof Phone, whose: string) => (
    <a href={w.href} onClick={(e) => { e.stopPropagation(); e.preventDefault(); openReach(a.id, Icon === Phone ? "call" : "email"); }} title={`${w.text}${whose ? `, ${whose}` : ""}`} className="group mt-1 flex min-w-0 items-start gap-1.5 text-xs">
      <Icon size={13} className="mt-px shrink-0 text-mute group-hover:text-rind" aria-hidden />
      {whose === who && who ? <span className="flex min-w-0 gap-1.5"><span className="truncate text-zinc-200 group-hover:text-rind group-hover:underline">{w.text}</span><span className="shrink-0 text-mute">Direct</span></span>
        : <span className="min-w-0"><span className="block truncate text-zinc-200 group-hover:text-rind group-hover:underline">{w.text}</span><span className="block truncate text-mute">{whose}</span></span>}
    </a>
  );
  if (!who && !phone.known && !email) return wasChecked(a) ? <span className="text-xs text-mute">No contact found</span> : <Missing />;
  return (
    <div className="min-w-0">
      {who && <div className="flex min-w-0 items-center gap-2.5"><Face a={a} /><div className="min-w-0"><div className="flex min-w-0 items-baseline gap-1.5"><span className="truncate font-medium text-zinc-100" title={who}>{who}</span>{!buttons && <LinkedInLink a={a} label={`${who} on LinkedIn`} className="shrink-0 text-xs font-medium text-linkedin hover:underline">LinkedIn</LinkedInLink>}</div>{title && <div className="truncate text-xs text-mute" title={title}>{title}</div>}</div></div>}
      {!(brief && who) && phone.known && line(phone, Phone, phone.whose ?? "")}
      {!(brief && who) && email && line(email, /^http/.test(email.href) ? ExternalLink : Mail, /likely address$/.test(email.whose ?? "") ? "Likely address, not confirmed" : email.whose ?? "")}
    </div>
  );
}

/** The same in one line, for phones and narrow lists. */
export function contactLine(a: Account): string {
  const who = text(a.fields.contact), title = text(a.fields.contact_title), phone = phoneWay(a), email = emailWays(a, "")[0];
  if (who) return [who, title].filter(Boolean).join(", ");
  if (phone.known) return `${phone.whose}: ${phone.text}`;
  if (email) return /^http/.test(email.href) ? "Contact form on their website" : `${email.whose}: ${email.text}`;
  return wasChecked(a) ? "No contact found" : "";
}
