import { ArrowUpRight } from "lucide-react";
import { AI_APPS, appLink } from "@/lib/aiApps";
import { cn } from "@/lib/utils";
import { toast } from "@/components/watermelon/toast";

/** Opens a chat app with the prompt filled in, and copies it in case the app opens empty. */
export function ChatApps({ prompt, onOpen, label = "Chat apps" }: { prompt: string; onOpen: () => void; label?: string }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(8.75rem,1fr))] gap-2" role="group" aria-label={label}>
      {AI_APPS.map((a) => (
        <a key={a.id} href={appLink(a.at, prompt)} target="_blank" rel="noopener noreferrer"
          onClick={() => { onOpen(); navigator.clipboard?.writeText(prompt).then(() => toast("Prompt copied"), () => {}); }}
          className="inline-flex min-h-10 min-w-0 items-center gap-2 rounded-xl border border-line bg-ink-2 px-3 text-sm font-semibold transition-colors hover:border-rind">
          <img src={`./ai/${a.id}.svg`} alt="" aria-hidden className={cn("size-4 shrink-0 object-contain", /^(?:chatgpt|grok)$/.test(a.id) && "dark:invert")} />
          <span className="truncate">{a.name}</span>
          <ArrowUpRight size={14} className="ml-auto shrink-0 text-mute" aria-hidden />
        </a>
      ))}
    </div>
  );
}
