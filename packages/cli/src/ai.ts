import { createProvider, presetFor, rewriteDraftPrompt, type ProviderKind } from "@potluck/ai";
import { shield, unshield, type Draft, type ScoredAccount, type SenderProfile } from "@potluck/core";
import { findKey, type KeyStore } from "./keys";

export const AI_KINDS = ["anthropic", "openai", "gemini", "openrouter", "groq", "mistral", "xai", "deepseek", "cerebras", "together", "cohere", "moonshot", "ollama", "lmstudio", "custom", "mock"] as const;

export interface AiOptions { kind: string; model?: string; baseUrl?: string; shield: boolean; store?: KeyStore }

export function splitSubject(t: string): { subject?: string; body: string } {
  const m = t.trim().match(/^subject:\s*(.+)(?:\n+([\s\S]*))?$/i);
  return m ? { subject: m[1]!.trim(), body: (m[2] ?? "").trim() } : { body: t.trim() };
}

/** Build the provider, loading its key from the environment or the OS key store. */
export async function providerFor(o: AiOptions) {
  if (!(AI_KINDS as readonly string[]).includes(o.kind)) throw new Error(`Unknown AI "${o.kind}". Use one of: ${AI_KINDS.join(", ")}`);
  const preset = presetFor(o.kind);
  let apiKey: string | undefined;
  if (preset.needsKey) {
    const found = await findKey(o.kind, o.store);
    if (!found) throw new Error(`No key for ${o.kind}. Run: potluck key set ${o.kind}`);
    apiKey = found.key;
  }
  if (o.kind === "custom" && !o.baseUrl) throw new Error("--ai custom needs --base-url");
  const provider = createProvider({ kind: o.kind as ProviderKind, apiKey, baseUrl: o.baseUrl, model: o.model })!;
  return { provider, preset };
}

/** Rewrite drafts one by one. Personal data is swapped for placeholders before it leaves the computer (unless the AI is local). */
export async function rewriteDrafts(drafts: Draft[], scored: ScoredAccount[], profile: SenderProfile, o: AiOptions, log: (l: string) => void): Promise<{ drafts: Draft[]; failed: number }> {
  const { provider } = await providerFor(o);
  const useShield = o.shield && !provider.local;
  log(`Rewriting ${drafts.length} drafts with ${provider.label}${provider.local ? " (runs on this computer)" : useShield ? " (names and emails swapped for placeholders first)" : " (privacy shield off)"}…`);
  let failed = 0;
  const outList: Draft[] = [];
  for (const d of drafts) {
    const s = scored.find((x) => x.account.id === d.accountId);
    const facts = s ? [...s.why, ...Object.entries(s.account.lists ?? {}).filter(([k]) => k !== "notes").map(([k, v]) => `${k}: ${v.slice(0, 5).join(", ")}`)] : [];
    const pack = rewriteDraftPrompt({ draft: `Subject: ${d.subject}\n\n${d.body}`, tone: "confident, warm, plain", product: `${profile.product}: ${profile.valueProp}`, facts });
    const ctx = { companies: [d.accountName], names: profile.senderName ? [profile.senderName] : [] };
    const map: Record<string, string> = {};
    const wrap = (t: string) => { if (!useShield) return t; const x = shield(t, ctx); Object.assign(map, x.map); return x.text; };
    try {
      const raw = await provider.complete({ system: pack.system, messages: pack.messages.map((m) => ({ ...m, content: wrap(m.content) })), model: o.model, maxTokens: 1200 });
      const r = splitSubject(useShield ? unshield(raw, map) : raw);
      outList.push({ ...d, subject: r.subject ?? d.subject, body: r.body || d.body, flags: [...d.flags.filter((f) => f !== "ai-rewritten"), "ai-rewritten"] });
      log(`  rewrote ${d.accountName} (step ${d.step})`);
    } catch (e) {
      failed++;
      outList.push(d);
      log(`  kept original for ${d.accountName}: ${(e as Error).message}`);
    }
  }
  return { drafts: outList, failed };
}
