import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { pasteFace, useFace } from "@/lib/faces";
import { sawProfile, useSeen } from "@/lib/motion-out";
import { useWs } from "@/lib/store";
import type { Account } from "@potluck/core";
import { Face } from "./Face";
import { toast } from "./watermelon/toast";

/** You opened someone's LinkedIn. LinkedIn lets no program read a photo, but you can copy it: paste it anywhere here and it is theirs. */
export function PhotoAsk() {
  const id = useSeen(), { ws } = useWs(), a = ws.accounts.find((x) => x.id === id);
  return a && String(a.fields.contact ?? "").trim() ? <Ask key={a.id} a={a} /> : null;
}

function Ask({ a }: { a: Account }) {
  const has = !!useFace(a, false), [shut, setShut] = useState(false), who = String(a.fields.contact);
  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      const f = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith("image/"));
      if (!f || e.defaultPrevented) return;
      e.preventDefault();
      void pasteFace(a, f).then((ok) => { toast(ok ? `Photo added for ${who}` : "That isn't a portrait"); });
    };
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
  }, [a, who]);
  if (has || shut) return null;
  return (
    <section aria-label={`Photo of ${who}`} className="flex items-center gap-3 rounded-xl border border-line bg-ink-2 p-3 shadow-xl">
      <Face a={a} /><p className="min-w-0 flex-1 text-sm font-semibold">Copy the photo, press {/Mac|iP/.test(navigator.platform) ? "⌘V" : "Ctrl+V"} here</p>
      <button type="button" aria-label="Close" onClick={() => { setShut(true); sawProfile(null); }} className="grid size-8 shrink-0 place-items-center rounded-lg text-mute hover:bg-ink-3 hover:text-fg"><X size={15} aria-hidden /></button>
    </section>
  );
}
