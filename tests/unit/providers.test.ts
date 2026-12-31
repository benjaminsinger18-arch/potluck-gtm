import { afterEach, describe, expect, it, vi } from "vitest";
import { checkBaseUrl, createProvider, httpErrorMessage, networkErrorMessage, PRESETS, ProviderError } from "@potluck/ai";
import { cspAllows } from "../../apps/web/src/lib/egress";
import { parseBackup } from "../../apps/web/src/lib/backup";
import { freshWorkspace } from "../../apps/web/src/lib/workspace";
import { CONNECT_HOSTS } from "../../apps/web/csp";
import { AI_KINDS } from "../../packages/cli/src/ai";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

afterEach(() => { vi.unstubAllGlobals(); });

describe("provider error messages", () => {
  it("maps rejected keys to 'Invalid key' for every provider's error shape", () => {
    expect(httpErrorMessage(401, { error: { message: "Invalid API Key" } }, "Groq")).toBe("Invalid key");
    expect(httpErrorMessage(401, { detail: "Invalid API Key" }, "Mistral")).toBe("Invalid key");
    expect(httpErrorMessage(400, { error: { message: "API key not valid. Please pass a valid API key." } }, "Google Gemini")).toBe("Invalid key");
    expect(httpErrorMessage(403, {}, "OpenAI")).toBe("Invalid key");
    expect(httpErrorMessage(401, undefined, "OpenRouter")).toBe("Invalid key");
  });
  it("never shows raw JSON or request ids", () => {
    const m = httpErrorMessage(400, { error: { message: "bad (request_id: req_123)" } }, "OpenAI");
    expect(m).toBe("OpenAI: bad");
    expect(httpErrorMessage(400, { error: { foo: 1 } }, "Mistral")).toBe("Mistral error 400");
    expect(httpErrorMessage(400, { message: '{"nested":true}' }, "Groq")).toBe("Groq error 400");
    expect(httpErrorMessage(429, {}, "Groq")).toBe("Rate limited");
    expect(httpErrorMessage(503, {}, "Anthropic Claude")).toBe("Anthropic is down (503)");
  });
  it("names local apps that aren't running, and blocked hosts", () => {
    expect(networkErrorMessage(new TypeError("Failed to fetch"), "Ollama (local)", true)).toBe("Ollama not running");
    expect(networkErrorMessage(new TypeError("Load failed"), "LM Studio (local)", true)).toBe("LM Studio not running");
    expect(networkErrorMessage(new Error("Blocked: llm.invalid.example"), "Any OpenAI-compatible URL", false, "llm.invalid.example")).toBe("Blocked: llm.invalid.example");
    expect(networkErrorMessage(new TypeError("Failed to fetch"), "Any OpenAI-compatible URL", false, "gw.example")).toBe("Can't reach gw.example");
  });
});

describe("base URL check", () => {
  it("accepts http(s) URLs only", () => {
    expect(checkBaseUrl("https://gw.example/v1")).toBeNull();
    expect(checkBaseUrl("http://localhost:11434/v1")).toBeNull();
    for (const bad of ["not a url", "", "   ", undefined, "ftp://x.example", "javascript:alert(1)", "/relative/v1"]) expect(checkBaseUrl(bad)).toBe("Invalid URL");
  });
  it("custom provider with a bad URL refuses without any request", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    const p = createProvider({ kind: "custom", baseUrl: "not a url" })!;
    await expect(p.models()).rejects.toThrow("Invalid URL");
    await expect(p.complete({ messages: [{ role: "user", content: "hi" }], model: "m" })).rejects.toThrow("Invalid URL");
    expect(f).not.toHaveBeenCalled();
  });
});

describe("Gemini's web search", () => {
  it("asks the model whose search is free, drops its thinking, and tries again when busy", async () => {
    const urls: string[] = [], bodies: string[] = [], answers = [json(503, {}), json(200, { candidates: [{ content: { parts: [{ text: "hmm", thought: true }, { text: "{}" }] } }] })];
    vi.stubGlobal("fetch", async (u: string, i: RequestInit) => { urls.push(u); bodies.push(String(i.body)); return answers.shift()!; });
    expect(await createProvider({ kind: "gemini", apiKey: "k" })!.find!({ messages: [{ role: "user", content: "hi" }] })).toBe("{}");
    expect(urls).toHaveLength(2); expect(urls[0]).toContain("gemma-4-26b"); expect(bodies[0]).toContain("google_search");
  });
});

describe("presets", () => {
  it("every provider is allowed by the page's own rules and links to its key page", () => {
    for (const p of PRESETS.filter((x) => x.needsKey)) {
      expect(p.keyUrl, p.kind).toMatch(/^https:/);
      for (const h of p.hosts) expect(CONNECT_HOSTS, p.kind).toContain(`https://${h}`);
      if (p.baseUrl) expect(p.hosts, p.kind).toContain(new URL(p.baseUrl).host);
      expect(AI_KINDS, p.kind).toContain(p.kind);
    }
  });
  it("reads a plain list of models (Together AI)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json(200, [{ id: "b" }, { id: "a" }])));
    expect(await createProvider({ kind: "together", apiKey: "k" })!.models()).toEqual(["a", "b"]);
  });
});

describe("key checks", () => {
  it("OpenRouter checks the key on /key before listing models", async () => {
    const f = vi.fn(async (url: string) => (url.endsWith("/key") ? json(401, { error: { message: "Invalid API key", code: 401 } }) : json(200, { data: [{ id: "free/model" }] })));
    vi.stubGlobal("fetch", f);
    const p = createProvider({ kind: "openrouter", apiKey: "sk-fake-123" })!;
    await expect(p.models()).rejects.toThrow("Invalid key");
    expect(f.mock.calls.map((c) => c[0])).toEqual(["https://openrouter.ai/api/v1/key"]);
  });
  it("OpenRouter with a good key lists models", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (url.endsWith("/key") ? json(200, { data: {} }) : json(200, { data: [{ id: "b" }, { id: "a" }] }))));
    expect(await createProvider({ kind: "openrouter", apiKey: "sk-or-fake" })!.models()).toEqual(["a", "b"]);
  });
  it("Ollama not running gives a short error", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
    const e = await createProvider({ kind: "ollama" })!.models().catch((x) => x);
    expect(e).toBeInstanceOf(ProviderError);
    expect(e.message).toBe("Ollama not running");
  });
});

describe("CSP check", () => {
  const list = ["'self'", ...CONNECT_HOSTS];
  const self = "http://127.0.0.1:4225";
  it("allows the built-in hosts and refuses others", () => {
    expect(cspAllows(new URL("https://api.groq.com/openai/v1/models"), list, self)).toBe(true);
    expect(cspAllows(new URL("http://localhost:11434/v1/models"), list, self)).toBe(true);
    expect(cspAllows(new URL("https://llm.invalid.example/v1/models"), list, self)).toBe(false);
    expect(cspAllows(new URL("http://localhost:9999/v1"), list, self)).toBe(false);
    expect(cspAllows(new URL("http://api.groq.com/x"), list, self)).toBe(false);
  });
  it("handles self, wildcards, scheme-only and no policy", () => {
    expect(cspAllows(new URL(`${self}/x`), ["'self'"], self)).toBe(true);
    expect(cspAllows(new URL("https://a.gw.example/x"), ["https://*.gw.example"], self)).toBe(true);
    expect(cspAllows(new URL("https://gw.example/x"), ["https://*.gw.example"], self)).toBe(false);
    expect(cspAllows(new URL("https://any.example/x"), ["https:"], self)).toBe(true);
    expect(cspAllows(new URL("https://any.example/x"), null, self)).toBe(true);
    expect(cspAllows(new URL("https://gw.example/x"), ["gw.example"], self)).toBe(true);
  });
});

describe("backup shape check", () => {
  it("accepts a real workspace", () => {
    const ws = { ...freshWorkspace(), accounts: [{ id: "a.example", name: "A", domain: "a.example", fields: {}, lists: {} }] };
    const out = parseBackup(JSON.parse(JSON.stringify(ws)));
    expect(out?.accounts).toHaveLength(1);
    expect(out?.profile).toEqual(ws.profile);
  });
  it("fills missing optional keys and drops unknown ones", () => {
    const out = parseBackup({ accounts: [], profile: freshWorkspace().profile, extra: 1 })!;
    expect(out.batchCap).toBe(25);
    expect("extra" in out).toBe(false);
  });
  it("rejects wrong shapes", () => {
    const p = freshWorkspace().profile;
    for (const bad of [null, "x", [], {}, { accounts: null, profile: null, log: "x" }, { accounts: [], profile: null }, { accounts: {}, profile: p },
      { accounts: [], profile: p, log: "x" }, { accounts: [null], profile: p }, { accounts: [{ name: "no id" }], profile: p },
      { accounts: [], profile: { ...p, company: 5 } }, { accounts: [], profile: p, batchCap: "25" }, { accounts: [], profile: p, ai: null }])
      expect(parseBackup(bad), JSON.stringify(bad)).toBeNull();
  });
});
