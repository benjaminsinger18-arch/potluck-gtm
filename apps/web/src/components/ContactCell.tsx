import { ExternalLink, Mail, Phone, UserRound } from "lucide-react";
import type { Account } from "@potluck/core";
import { wasChecked } from "@/lib/contacts";
import { emailWay, likelyWay, linkedinWay, phoneWay, type Way } from "@/lib/reach";

const text = (v: unknown) => String(v ?? "").trim();

/** Who to reach at a company, in a list: the person, then each number and address with whose it is. */
export function ContactCell({ a }: { a: Account }) {
  const who = text(a.fields.contact), title = text(a.fields.contact_title), stand = text(a.fields.contact_backup);
  const phone = phoneWay(a), email = emailWay(a, ""), likely = email.known ? null : likelyWay(a), form = !email.known && !likely && /^https:/.test(text(a.fields.contact_page)) ? email : null;
  const line = (w: Way, Icon: typeof Phone, whose: string) => (
    <a href={w.href} data-reach onClick={(e) => e.stopPropagation()} title={`${w.text}${whose ? `, ${whose}` : ""}`} {...(/^http/.test(w.href) ? { target: "_blank", rel: "noreferrer noopener" } : {})} className="group mt-1 flex min-w-0 items-start gap-1.5 text-xs">
      <Icon size={13} className="mt-px shrink-0 text-rind" aria-hidden />
      {whose === who && who ? <span className="flex min-w-0 gap-1.5"><span className="truncate font-medium text-rind group-hover:underline">{w.text}</span><span className="shrink-0 text-mute">Direct</span></span>
        : <span className="min-w-0"><span className="block truncate font-medium text-rind group-hover:underline">{w.text}</span><span className="block truncate text-mute">{whose}</span></span>}
    </a>
  );
  if (!who && !phone.known && !email.known && !likely && !form) return <span className="text-xs text-mute">{wasChecked(a) ? "No contact found" : "Not looked up yet"}</span>;
  return (
    <div className="min-w-0">
      {who && <div className="flex min-w-0 items-start gap-1.5"><UserRound size={13} className="mt-1 shrink-0 text-mute" aria-hidden /><div className="min-w-0"><div className="flex min-w-0 items-baseline gap-1.5"><span className="truncate font-medium text-zinc-100" title={who}>{who}</span><a href={linkedinWay({ ...a, fields: { ...a.fields, contact_backup: "" } }, "").href} data-reach target="_blank" rel="noreferrer noopener" aria-label={`${who} on LinkedIn`} onClick={(e) => e.stopPropagation()} className="shrink-0 text-xs font-medium text-rind hover:underline">LinkedIn</a></div>{(title || stand) && <div className="truncate text-xs text-mute" title={stand || title}>{stand ? "Backup, " : ""}{title}</div>}</div></div>}
      {phone.known && line(phone, Phone, phone.whose ?? "")}
      {email.known && line(email, Mail, email.whose ?? "")}
      {likely && line(likely, Mail, "Likely address, not confirmed")}
      {form && line(form, ExternalLink, "On their website")}
    </div>
  );
}

/** The same in one line, for phones and narrow lists. */
export function contactLine(a: Account): string {
  const who = text(a.fields.contact), title = text(a.fields.contact_title), phone = phoneWay(a), email = emailWay(a, "");
  if (who) return [text(a.fields.contact_backup) && "Backup", who, title].filter(Boolean).join(", ");
  if (phone.known) return `${phone.whose}: ${phone.text}`;
  if (email.known) return `${email.whose}: ${email.text}`;
  return text(a.fields.contact_page) ? "Contact form on their website" : wasChecked(a) ? "No contact found" : "";
}
