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

/** Short name for errors: "Ollama (local)" -> "Ollama", "Anthropic Claude" -> "Anthropic". */
function shortName(label: string) {
  return label.replace(/\s*\(.*\)$/, "").replace(/^Any OpenAI-compatible URL$/, "Server").replace(/ Claude$/, "");
}

const KEY_WORDS = /api[ _-]?key|x-api-key|unauthori[sz]ed|authenticat|invalid[_ ]?key|permission denied/i;

/** One short, plain line for an HTTP error. No JSON, no request ids. */
export function httpErrorMessage(status: number, body: unknown, label: string): string {
  const name = shortName(label);
  const b = (body ?? {}) as Record<string, unknown>;
  const err = b.error as Record<string, unknown> | string | undefined;
  const raw = [typeof err === "string" ? err : err?.message, b.message, b.detail].find((x): x is string => typeof x === "string") ?? "";
  if (status === 401 || status === 403 || (status === 400 && KEY_WORDS.test(raw))) return "Invalid key";
  if (status === 429) return "Rate limited";
  if (status === 402) return "Out of credit";
  if (status === 404) return `${name}: not found`;
  if (status >= 500) return `${name} is down (${status})`;
  const clean = raw.replace(/\s*\(request_id[^)]*\)/g, "").replace(/\s+/g, " ").trim();
  return clean && !/[{}[\]<>]/.test(clean) && clean.length <= 120 ? `${name}: ${clean}` : `${name} error ${status}`;
}

async function failed(res: Response, label: string): Promise<never> {
  let body: unknown;
  try { body = await res.json(); } catch { /* not JSON */ }
  throw new ProviderError(httpErrorMessage(res.status, body, label), res.status);
}

/** Null if `url` is a usable http(s) base URL, else the error to show. */
export function checkBaseUrl(url: string | undefined): string | null {
  if (!url?.trim()) return "Invalid URL";
  try {
    const u = new URL(url.trim());
    return u.protocol === "http:" || u.protocol === "https:" ? null : "Invalid URL";
  } catch { return "Invalid URL"; }
}

/** Turn a network failure into one short line: "Blocked", "Ollama not running", "Can't reach host". */
export function networkErrorMessage(e: unknown, label: string, local: boolean, host?: string): string {
  const msg = e instanceof Error ? e.message : String(e);
  const cause = e instanceof Error && e.cause instanceof Error ? e.cause.message : "";
  if (/^Blocked\b/.test(msg) || /^Blocked\b/.test(cause)) return host ? `Blocked: ${host}` : "Blocked";
  if (local) return `${shortName(label)} not running`;
  return host ? `Can't reach ${host}` : `Can't reach ${shortName(label)}`;
}

/** fetch, with network failures turned into a ProviderError. Aborts pass through. */
async function call(url: string, init: RequestInit, label: string, local: boolean): Promise<Response> {
  try { return await fetch(url, init); }
  catch (e) {
    if ((e as Error)?.name === "AbortError") throw e;
    let host: string | undefined;
    try { host = new URL(url).host; } catch { /* keep undefined */ }
    throw new ProviderError(networkErrorMessage(e, label, local, host));
  }
}

/** OpenAI, OpenRouter, Groq, Mistral, Ollama, LM Studio and any OpenAI-compatible gateway. */
export function openAICompatible(cfg: ProviderConfig): Provider {
  const p = presetFor(cfg.kind);
  const base = (cfg.baseUrl || p.baseUrl || "").trim().replace(/\/$/, "");
  const bad = checkBaseUrl(base);
  const headers = (): Record<string, string> => ({
    "content-type": "application/json",
    ...(cfg.apiKey ? { authorization: `Bearer ${cfg.apiKey}` } : {}),
    ...(cfg.kind === "openrouter" ? { "x-title": "Potluck GTM" } : {}),
  });
  return {
    id: cfg.kind, label: p.label, local: p.local,
    async models() {
      if (bad) throw new ProviderError(bad);
      // OpenRouter's model list is public, so check the key on an endpoint that needs it.
      if (cfg.kind === "openrouter") {
        const k = await call(`${base}/key`, { headers: headers() }, p.label, p.local);
        if (!k.ok) await failed(k, p.label);
      }
      const res = await call(`${base}/models`, { headers: headers() }, p.label, p.local);
      if (!res.ok) await failed(res, p.label);
      const j = await res.json();
      return (j.data ?? j.models ?? []).map((m: { id?: string; name?: string }) => m.id ?? m.name).filter(Boolean).sort();
    },
    async complete(req: CompleteRequest) {
      const model = req.model || cfg.model || p.defaultModel;
      if (bad) throw new ProviderError(bad);
      if (!model) throw new ProviderError("Pick a model first");
      const messages = [...(req.system ? [{ role: "system", content: req.system }] : []), ...req.messages];
      const res = await call(`${base}/chat/completions`, {
        method: "POST", headers: headers(), signal: req.signal,
        body: JSON.stringify({ model, messages, max_tokens: req.maxTokens ?? 4000, stream: true }),
      }, p.label, p.local);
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
      const res = await call(`${base}/models?pageSize=200`, { headers }, p.label, false);
      if (!res.ok) await failed(res, p.label);
      const j = await res.json();
      return (j.models ?? [])
        .filter((m: { supportedGenerationMethods?: string[] }) => m.supportedGenerationMethods?.includes("generateContent"))
        .map((m: { name: string }) => m.name.replace(/^models\//, "")).sort();
    },
    async complete(req) {
      const model = req.model || cfg.model;
      if (!model) throw new ProviderError("Pick a model first");
      const res = await call(`${base}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, {
        method: "POST", headers, signal: req.signal,
        body: JSON.stringify({
          ...(req.system ? { systemInstruction: { parts: [{ text: req.system }] } } : {}),
          contents: req.messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
          generationConfig: { maxOutputTokens: req.maxTokens ?? 4000 },
        }),
      }, p.label, false);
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

/** Map an Anthropic SDK error to the same short lines the other providers use. */
export function anthropicError(e: unknown): unknown {
  if (e instanceof ProviderError) return e;
  if (e instanceof Anthropic.APIUserAbortError) return e;
  if (e instanceof Anthropic.APIConnectionError) return new ProviderError(networkErrorMessage(e, "Anthropic", false, "api.anthropic.com"));
  if (e instanceof Anthropic.APIError && typeof e.status === "number") {
    const err = (e.error as { error?: { message?: string } } | undefined)?.error;
    return new ProviderError(httpErrorMessage(e.status, { error: { message: err?.message ?? "" } }, "Anthropic"), e.status);
  }
  return e;
}

/** Anthropic, via the official SDK. Browser calls go straight to api.anthropic.com with the user's own key. */
export function anthropic(cfg: ProviderConfig): Provider {
  const client = new Anthropic({ apiKey: cfg.apiKey, dangerouslyAllowBrowser: true, maxRetries: 2 });
  return {
    id: "anthropic", label: "Anthropic Claude", local: false,
    async models() {
      try {
        const out: string[] = [];
        for await (const m of client.models.list({}, { maxRetries: 0 })) out.push(m.id);
        return out;
      } catch (e) { throw anthropicError(e); }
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
      } catch (e) { throw anthropicError(e); }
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
