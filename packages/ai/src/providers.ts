import Anthropic from "@anthropic-ai/sdk";
import type { CompleteRequest, Provider, ProviderConfig } from "./types";
import { presetFor } from "./presets";

export class ProviderError extends Error {
  constructor(message: string, public status?: number) { super(message); }
}

/** Read an SSE stream, yielding each `data:` payload. */
async function* sse(res: Response): AsyncGenerator<string> {
  const reader = res.body!.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i: number;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (line.startsWith("data:")) yield line.slice(5).trim();
    }
  }
}

async function failed(res: Response, label: string): Promise<never> {
  let msg = `${label} returned ${res.status}`;
  try { const j = await res.json(); msg += `: ${j.error?.message ?? j.message ?? JSON.stringify(j).slice(0, 200)}`; } catch { /* ignore */ }
  throw new ProviderError(msg, res.status);
}

/** OpenAI, OpenRouter, Groq, Mistral, Ollama, LM Studio and any OpenAI-compatible gateway. */
export function openAICompatible(cfg: ProviderConfig): Provider {
  const p = presetFor(cfg.kind);
  const base = (cfg.baseUrl || p.baseUrl || "").replace(/\/$/, "");
  const headers = (): Record<string, string> => ({
    "content-type": "application/json",
    ...(cfg.apiKey ? { authorization: `Bearer ${cfg.apiKey}` } : {}),
    ...(cfg.kind === "openrouter" ? { "x-title": "Potluck GTM" } : {}),
  });
  return {
    id: cfg.kind, label: p.label, local: p.local,
    async models() {
      const res = await fetch(`${base}/models`, { headers: headers() });
      if (!res.ok) await failed(res, p.label);
      const j = await res.json();
      return (j.data ?? j.models ?? []).map((m: { id?: string; name?: string }) => m.id ?? m.name).filter(Boolean).sort();
    },
    async complete(req: CompleteRequest) {
      const model = req.model || cfg.model || p.defaultModel;
      if (!model) throw new ProviderError("Pick a model first");
      const messages = [...(req.system ? [{ role: "system", content: req.system }] : []), ...req.messages];
      const res = await fetch(`${base}/chat/completions`, {
        method: "POST", headers: headers(), signal: req.signal,
        body: JSON.stringify({ model, messages, max_tokens: req.maxTokens ?? 4000, stream: true }),
      });
      if (!res.ok) await failed(res, p.label);
      let out = "";
      for await (const data of sse(res)) {
        if (data === "[DONE]") break;
        try {
          const d = JSON.parse(data).choices?.[0]?.delta?.content;
          if (d) { out += d; req.onText?.(d); }
        } catch { /* keep-alive or partial */ }
      }
      return out;
    },
  };
}

export function gemini(cfg: ProviderConfig): Provider {
  const p = presetFor("gemini");
  const base = (cfg.baseUrl || p.baseUrl!).replace(/\/$/, "");
  const headers = { "content-type": "application/json", "x-goog-api-key": cfg.apiKey ?? "" };
  return {
    id: "gemini", label: p.label, local: false,
    async models() {
      const res = await fetch(`${base}/models?pageSize=200`, { headers });
      if (!res.ok) await failed(res, p.label);
      const j = await res.json();
      return (j.models ?? [])
        .filter((m: { supportedGenerationMethods?: string[] }) => m.supportedGenerationMethods?.includes("generateContent"))
        .map((m: { name: string }) => m.name.replace(/^models\//, "")).sort();
    },
    async complete(req) {
      const model = req.model || cfg.model;
      if (!model) throw new ProviderError("Pick a model first");
      const res = await fetch(`${base}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, {
        method: "POST", headers, signal: req.signal,
        body: JSON.stringify({
          ...(req.system ? { systemInstruction: { parts: [{ text: req.system }] } } : {}),
          contents: req.messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
          generationConfig: { maxOutputTokens: req.maxTokens ?? 4000 },
        }),
      });
      if (!res.ok) await failed(res, p.label);
      let out = "";
      for await (const data of sse(res)) {
        try {
          const parts = JSON.parse(data).candidates?.[0]?.content?.parts ?? [];
          for (const part of parts) if (part.text) { out += part.text; req.onText?.(part.text); }
        } catch { /* partial */ }
      }
      return out;
    },
  };
}

/** Models where the API can re-run a refused request on a fallback model. */
const FALLBACK_MODELS = new Set(["claude-fable-5-2", "claude-fable-5-1", "claude-opus-5-5", "claude-opus-5", "claude-sonnet-5-5"]);

/** Anthropic, via the official SDK. Browser calls go straight to api.anthropic.com with the user's own key. */
export function anthropic(cfg: ProviderConfig): Provider {
  const client = new Anthropic({ apiKey: cfg.apiKey, dangerouslyAllowBrowser: true, maxRetries: 2 });
  return {
    id: "anthropic", label: "Anthropic Claude", local: false,
    async models() {
      const out: string[] = [];
      for await (const m of client.models.list()) out.push(m.id);
      return out;
    },
    async complete(req) {
      const model = req.model || cfg.model || "claude-opus-5-5";
      const params = {
        model,
        max_tokens: req.maxTokens ?? 16000,
        ...(req.system ? { system: req.system } : {}),
        messages: req.messages,
      };
      try {
        let text = "";
        let stop: string | null = null;
        if (FALLBACK_MODELS.has(model)) {
          const stream = client.beta.messages.stream({ ...params, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" } as Parameters<typeof client.beta.messages.stream>[0], { signal: req.signal });
          stream.on("text", (t) => req.onText?.(t));
          const msg = await stream.finalMessage();
          stop = msg.stop_reason;
          for (const b of msg.content) if (b.type === "text") text += b.text;
        } else {
          const stream = client.messages.stream(params, { signal: req.signal });
          stream.on("text", (t) => req.onText?.(t));
          const msg = await stream.finalMessage();
          stop = msg.stop_reason;
          for (const b of msg.content) if (b.type === "text") text += b.text;
        }
        if (stop === "refusal") throw new ProviderError("The model declined this request. Try rewording it.");
        return text;
      } catch (e) {
        if (e instanceof ProviderError) throw e;
        if (e instanceof Anthropic.AuthenticationError) throw new ProviderError("Anthropic rejected the API key", 401);
        if (e instanceof Anthropic.RateLimitError) throw new ProviderError("Anthropic rate limit hit. Wait a moment and retry.", 429);
        if (e instanceof Anthropic.APIError) throw new ProviderError(`Anthropic error ${e.status}: ${e.message}`, e.status);
        throw e;
      }
    },
  };
}

/** Deterministic provider for tests and demos. Never touches the network. */
export function mock(): Provider {
  return {
    id: "mock", label: "Mock", local: true,
    async models() { return ["mock-1"]; },
    async complete(req) {
      const last = req.messages[req.messages.length - 1]?.content ?? "";
      const out = `MOCK: ${last.slice(0, 120)}`;
      req.onText?.(out);
      return out;
    },
  };
}

export function createProvider(cfg: ProviderConfig): Provider | null {
  switch (cfg.kind) {
    case "none": case "copy": return null;
    case "mock": return mock();
    case "anthropic": return anthropic(cfg);
    case "gemini": return gemini(cfg);
    default: return openAICompatible(cfg);
  }
}
