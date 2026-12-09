import { createProvider, type PromptPack } from "@potluck/ai";
import { shield, unshield } from "@potluck/core";
import type { Workspace } from "./workspace";
import { withFeature } from "./egress";

/** Run a prompt through the user's provider, with the PII shield applied when it's on. */
export async function runPrompt(ws: Workspace, p: PromptPack, ctx: { names?: string[]; companies?: string[] } = {}, onText?: (t: string) => void): Promise<string> {
  const provider = createProvider(ws.ai);
  if (!provider) throw new Error("No AI provider is set. Pick one in Settings, or use copy-paste mode.");
  const useShield = ws.piiShield && !provider.local;
  const map: Record<string, string> = {};
  const wrap = (t: string) => {
    if (!useShield) return t;
    const s = shield(t, ctx);
    Object.assign(map, s.map);
    return s.text;
  };
  const req = { system: p.system, messages: p.messages.map((m) => ({ ...m, content: wrap(m.content) })) };
  let acc = "";
  const out = await withFeature(`ai:${ws.ai.kind}`, () => provider.complete({ ...req, model: ws.ai.model, onText: (t) => { acc += t; onText?.(useShield ? unshield(acc, map) : acc); } }));
  return useShield ? unshield(out, map) : out;
}

/** What will leave the device, for the preview. */
export function previewPrompt(ws: Workspace, p: PromptPack, ctx: { names?: string[]; companies?: string[] } = {}): string {
  const text = [p.system ?? "", ...p.messages.map((m) => m.content)].join("\n\n");
  return ws.piiShield ? shield(text, ctx).text : text;
}

export function splitSubject(t: string): { subject?: string; body: string } {
  const m = t.trim().match(/^subject:\s*(.+)\n+([\s\S]*)$/i);
  return m ? { subject: m[1]!.trim(), body: m[2]!.trim() } : { body: t.trim() };
}
