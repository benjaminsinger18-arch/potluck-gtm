import { useState } from "react";
import { X } from "lucide-react";
import { isName } from "@potluck/sources";
import { useWs } from "@/lib/store";
import { askWho, useWho } from "@/lib/motion-out";
import { withPerson } from "@/lib/person";
import { Input } from "./ui";
import { ShimmerButton } from "./watermelon/shimmer-button";
import { toast } from "./watermelon/toast";

/** What you paste after looking someone up: their name, or the address of their profile, which often spells the name. */
export function personIn(t: string): { name: string; link: string } {
  const slug = t.match(/linkedin\.com\/in\/([^/?#\s]+)/i)?.[1], rest = t.replace(/(?:https?:\/\/)?\S*linkedin\.com\S*/i, "").replace(/\s+/g, " ").trim();
  let s = slug ?? ""; try { s = decodeURIComponent(s); } catch { /* as written */ }
  const parts = s.split("-").filter((w) => w && !/\d/.test(w)), spelled = parts.length > 1 ? parts.map((w) => w.replace(/^./, (c) => c.toUpperCase())).join(" ") : "";
  return { name: rest || (isName(spelled) ? spelled : ""), link: slug ? `https://www.linkedin.com/in/${slug}` : "" };
}

/** You went to LinkedIn for a company with nobody named: whoever you found there goes straight in. */
export function WhoAsk() {
  const id = useWho(), { ws, update } = useWs(), a = ws.accounts.find((x) => x.id === id), [t, setT] = useState(""), [link, setLink] = useState("");
  if (!a || a.fields.contact) return null;
  const close = () => { askWho(null); setT(""); setLink(""); };
  const save = () => {
    const p = personIn(t), profile = p.link || link;
    if (!p.name) { if (p.link) { setLink(p.link); setT(""); } return; }
    update((w) => ({ ...w, accounts: w.accounts.map((x) => { if (x.id !== a.id) return x; const y = withPerson(x, "contact", p.name); return profile ? withPerson(y, "contact_linkedin", profile) : y; }) }));
    toast(`${p.name} added`); close();
  };
  return (
    <form aria-label="Who did you find?" onSubmit={(e) => { e.preventDefault(); save(); }} className="fixed right-4 bottom-20 z-40 w-[min(22rem,calc(100vw-2rem))] rounded-xl border border-line bg-ink-2 p-3 shadow-xl lg:bottom-4">
      <div className="flex items-center justify-between gap-2 pl-1"><p className="truncate text-sm font-semibold">{link ? "And their name?" : `Who did you find at ${a.name}?`}</p><button type="button" aria-label="Close" onClick={close} className="grid size-8 shrink-0 place-items-center rounded-lg text-mute hover:bg-ink-3 hover:text-fg"><X size={15} aria-hidden /></button></div>
      <div className="mt-1.5 flex gap-2"><Input value={t} onChange={(e) => setT(e.target.value)} aria-label={link ? "Their name" : "Name or LinkedIn link"} placeholder={link ? "First and last name" : "Name or LinkedIn link"} maxLength={300} className="min-w-0 flex-1 py-2 text-sm" /><ShimmerButton size="sm" type="submit" disabled={!t.trim()}>Save</ShimmerButton></div>
    </form>
  );
}
