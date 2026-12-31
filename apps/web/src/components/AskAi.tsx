import { useMemo, useState } from "react";
import { ClipboardPaste, Copy, Wand2 } from "lucide-react";
import { shield, unshield } from "@potluck/core";
import { asPlainPrompt, type PromptPack } from "@potluck/ai";
import { useWs } from "@/lib/store";
import { runPrompt } from "@/lib/ai";
import { cn } from "@/lib/utils";
import { Input, Label, Modal, Textarea } from "@/components/ui";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";
import { toast } from "@/components/watermelon/toast";

export async function copyText(text: string, done = "Copied") {
  // Done inside the click itself. The newer way finishes later, and a link that opens a new tab has taken the focus by then, so it fails.
  const box = document.createElement("textarea"), was = document.activeElement as HTMLElement | null;
  box.value = text; box.readOnly = true; box.style.cssText = "position:fixed;top:0;opacity:0"; (was?.closest("dialog, [role=dialog]") ?? document.body).append(box); box.select();
  let ok = false; try { ok = document.execCommand("copy"); } catch { /* not here */ }
  box.remove(); was?.focus?.({ preventScroll: true });
  if (!ok) try { await navigator.clipboard.writeText(text); ok = true; } catch { /* said below */ }
  if (ok) toast(done); else toast("Copy blocked by the browser. Select and copy by hand.", "err");
}

/** Say what you want in plain words. Your AI does it, or any chat app when no AI is connected. */
export function AskAi({ value, onChange, label, placeholder, button, pack, ctx = {}, onAnswer, onLive }: {
  value: string; onChange: (v: string) => void; label: string; placeholder: string; button: string; pack: PromptPack; ctx?: { names?: string[]; companies?: string[] };
  onAnswer: (text: string) => void; onLive?: (text: string | null) => void;
}) {
  const { ws } = useWs();
  const [busy, setBusy] = useState(false);
  const [byHand, setByHand] = useState(false);
  const [pasted, setPasted] = useState("");
  // The prompt to copy out, with names hidden when the shield is on, so the answer can be filled back in.
  const handoff = useMemo(() => {
    if (!byHand) return { text: "", map: {} as Record<string, string> };
    const plain = asPlainPrompt(pack);
    return ws.piiShield ? shield(plain, ctx) : { text: plain, map: {} as Record<string, string> };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [byHand, ws.piiShield]);
  const run = async () => {
    if (ws.ai.kind === "copy" || ws.ai.kind === "none") { setByHand(true); return; }
    setBusy(true); onLive?.("");
    try { onAnswer(await runPrompt(ws, pack, ctx, onLive)); }
    catch (e) { toast((e as Error).message, "err"); }
    finally { setBusy(false); onLive?.(null); }
  };
  return (
    <>
      <form className="flex min-w-0 gap-2 max-sm:flex-col" onSubmit={(e) => { e.preventDefault(); if (!busy) void run(); }}>
        <Input value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} placeholder={placeholder} maxLength={1000} />
        <ShimmerButton type="submit" variant="ghost" disabled={busy} aria-label={label === button ? button : `${button} with AI`} className="shrink-0"><Wand2 size={16} className={cn("text-rind", busy && "animate-spin motion-reduce:animate-none")} /> {button}</ShimmerButton>
      </form>
      <Modal open={byHand} onClose={() => setByHand(false)} title="Use any chat app" wide>
        <ol className="space-y-4 text-sm">
          <li>
            <div className="mb-1.5 flex items-center justify-between gap-2"><span className="font-semibold">1. Copy this into ChatGPT, Claude or Gemini</span>
              <ShimmerButton variant="ghost" size="sm" onClick={() => copyText(handoff.text, "Prompt copied")}><Copy size={14} /> Copy</ShimmerButton></div>
            <Textarea readOnly value={handoff.text} aria-label="Prompt" className="min-h-40 text-xs" />
          </li>
          <li><Label>2. Paste the answer</Label><Textarea value={pasted} onChange={(e) => setPasted(e.target.value)} aria-label="Answer" /></li>
        </ol>
        <div className="mt-4 flex justify-end"><ShimmerButton onClick={() => { try { onAnswer(unshield(pasted, handoff.map)); setPasted(""); setByHand(false); } catch (e) { toast((e as Error).message, "err"); } }} disabled={!pasted.trim()}><ClipboardPaste size={16} /> Use answer</ShimmerButton></div>
      </Modal>
    </>
  );
}
