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
      return (Array.isArray(j) ? j : j.data ?? j.models ?? []).map((m: { id?: string; name?: string }) => m.id ?? m.name).filter(Boolean).sort();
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

/** The Groq model that searches the web. One search can cost 50 times a quick question, so a search you start never touches the 120b allowance. */
const GROQ_SEARCH = ["openai/gpt-oss-20b"];
/** Background searches get the other one, so your own never wait for them. Quick questions go on with Qwen once it is used up. */
const GROQ_SPARE = ["openai/gpt-oss-120b"];
/** Every free model has its own daily allowance, so a used-up one hands over to the next. The search model comes last. */
/** Qwen gets no JSON mode: there Groq refuses a reply with one slip in it, which readJson can still use. Its limit is 1,000 reply tokens a minute. */
const GROQ_QUICK = ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b"];
/** When it is free again. Shared, so two searches take turns. */
const groqFree = { yours: GROQ_SEARCH.map(() => 0), spare: GROQ_SPARE.map(() => 0) };
const wait = (ms: number, signal?: AbortSignal) => new Promise<void>((ok, no) => {
  const stop = () => { clearTimeout(t); no(new DOMException("Aborted", "AbortError")); };
  const t = setTimeout(() => { signal?.removeEventListener("abort", stop); ok(); }, ms);
  if (signal?.aborted) stop(); else signal?.addEventListener("abort", stop, { once: true });
});

/** The caller's signal, or a time limit: a busy server can hold a request open for minutes. */
function within(ms: number, signal?: AbortSignal): AbortSignal {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms), stop = () => { clearTimeout(t); ctl.abort(); };
  if (signal?.aborted) stop(); else signal?.addEventListener("abort", stop, { once: true });
  return ctl.signal;
}

/** Seconds until a limited request may go again, from the header or the message. */
function waitFor(res: Response, said: string): number {
  const t = said.match(/try again in (?:(\d+)h)?(?:(\d+)m(?!s))?(?:([\d.]+)(m?)s)?/);
  return Number(res.headers.get("retry-after")) || (t ? Number(t[1] ?? 0) * 3600 + Number(t[2] ?? 0) * 60 + Number(t[3] ?? 0) / (t[4] ? 1000 : 1) : 0) || (res.status === 429 ? 5 : 2);
}

const usedUp = (secs: number) => new ProviderError(`Free AI is used up. Try again in ${secs < 5400 ? `${Math.ceil(secs / 60)} min` : `${Math.ceil(secs / 3600)} h`}`, 429);

export function groq(cfg: ProviderConfig): Provider {
  const base = openAICompatible(cfg), url = (cfg.baseUrl || presetFor("groq").baseUrl!).replace(/\/$/, "");
  return {
    ...base,
    async quick(req) {
      let last: Response | undefined, slow: unknown, soon = Infinity;
      // A second round once the per-minute limit has cleared.
      for (let round = 0; round < 2; round++) {
        soon = Infinity;
        for (const model of GROQ_QUICK) {
          const res = await call(`${url}/chat/completions`, {
            method: "POST", signal: within(20_000, req.signal), headers: { "content-type": "application/json", authorization: `Bearer ${cfg.apiKey ?? ""}` },
            body: JSON.stringify({ model, reasoning_effort: model.startsWith("qwen") ? "none" : "low", temperature: 0.2, ...(model.startsWith("qwen") ? { max_completion_tokens: 900 } : { max_completion_tokens: 1800, response_format: { type: "json_object" } }), messages: [...(req.system ? [{ role: "system", content: req.system }] : []), ...req.messages] }),
          }, base.label, false).catch((e) => { if (req.signal?.aborted) throw e; slow = e; return null; });
          if (!res) continue;
          if (res.ok) { const t = (await res.json()).choices?.[0]?.message?.content; if (t) return String(t); continue; }
          last = res;
          if (res.status === 401 || res.status === 403) await failed(res, base.label);
          if (res.status === 429) soon = Math.min(soon, waitFor(res, await res.clone().text()));
        }
        if (round || soon > 45) break;
        await wait(soon * 1000 + 300, req.signal);
      }
      if (soon < Infinity) throw usedUp(soon);
      if (last) await failed(last, base.label);
      throw slow instanceof ProviderError ? slow : new ProviderError("No answer");
    },
    async search(req) {
      const free = req.spare ? groqFree.spare : groqFree.yours, models = req.spare ? GROQ_SPARE : GROQ_SEARCH;
      for (let tries = 0; ; tries++) {
        const i = free.indexOf(Math.min(...free));
        const pause = Math.max(0, free[i]! - Date.now());
        free[i] = Math.max(free[i]!, Date.now()) + 1000;
        await wait(pause, req.signal);
        const res = await call(`${url}/chat/completions`, {
          method: "POST", signal: within(90_000, req.signal), headers: { "content-type": "application/json", authorization: `Bearer ${cfg.apiKey ?? ""}` },
          body: JSON.stringify({
            model: models[i], tools: [{ type: "browser_search" }], tool_choice: "required", reasoning_effort: "low", max_completion_tokens: 2500,
            messages: [...(req.system ? [{ role: "system", content: req.system }] : []), ...req.messages],
          }),
        }, base.label, false);
        if (res.ok) {
          const m = (await res.json()).choices?.[0]?.message;
          const pages = ((m?.executed_tools ?? []) as { output?: unknown; search_results?: unknown }[]).map((t) => `${String(t.output ?? "")}\n${JSON.stringify(t.search_results ?? "")}`).join("\n");
          if (m?.content || tries >= 7) return { text: String(m?.content ?? ""), pages };
          free[i] = Date.now() + 1000;
          continue;
        }
        const said = await res.clone().text();
        // The search tool sometimes trips on the server, or on the model's own call to it. Both are worth another go.
        const again = res.status === 429 || res.status >= 500 || (res.status === 400 && /tool|failed_generation/i.test(said));
        const secs = waitFor(res, said);
        free[i] = Date.now() + secs * 1000 + 300;
        if (!again || tries >= 7 || Math.min(...free) - Date.now() > 65_000) { if (res.status === 429) throw usedUp(secs); await failed(res, base.label); }
      }
    },
  };
}

/** Google's search tool is refused to its Flash models on a free key, and works with this one. */
const GEMINI_SEARCH = "gemma-4-26b-a4b-it";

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
    async find(req) {
      const limit = within(45_000, req.signal);
      for (let tries = 0; ; tries++) {
        const res = await call(`${base}/models/${GEMINI_SEARCH}:generateContent`, {
          method: "POST", headers, signal: limit,
          body: JSON.stringify({
            ...(req.system ? { systemInstruction: { parts: [{ text: req.system }] } } : {}),
            contents: req.messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
            tools: [{ google_search: {} }], generationConfig: { maxOutputTokens: 4000, thinkingConfig: { thinkingLevel: "minimal" } },
          }),
        }, p.label, false);
        if (res.ok) return ((await res.json()).candidates?.[0]?.content?.parts ?? []).filter((x: { thought?: boolean }) => !x.thought).map((x: { text?: string }) => x.text ?? "").join("");
        // It is often busy for a few seconds.
        if (res.status < 500 || tries >= 3) await failed(res, p.label);
        await wait(2500, limit);
      }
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
    case "groq": return groq(cfg);
    default: return openAICompatible(cfg);
  }
}
