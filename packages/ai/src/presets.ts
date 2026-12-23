import type { ProviderPreset } from "./types";

export const PRESETS: ProviderPreset[] = [
  { kind: "none", label: "No AI", needsKey: false, local: true, hosts: [], blurb: "Rules + templates only. Nothing leaves your device." },
  { kind: "copy", label: "Copy-paste (any chat app)", needsKey: false, local: true, hosts: [], blurb: "We build the prompt; you paste it into any free chat app and paste the answer back." },
  { kind: "ollama", label: "Ollama (local)", baseUrl: "http://localhost:11434/v1", needsKey: false, local: true, defaultModel: "llama3.2", hosts: ["localhost:11434"], blurb: "Free, private, runs on your laptop." },
  { kind: "lmstudio", label: "LM Studio (local)", baseUrl: "http://localhost:1234/v1", needsKey: false, local: true, hosts: ["localhost:1234"], blurb: "Free, private, runs on your laptop." },
  { kind: "groq", label: "Groq", baseUrl: "https://api.groq.com/openai/v1", needsKey: true, local: false, free: true, defaultModel: "openai/gpt-oss-120b", keyStart: "gsk_", keyUrl: "https://console.groq.com/keys", hosts: ["api.groq.com"], blurb: "Free key, no card. Searches the web for Market." },
  { kind: "gemini", label: "Google Gemini", baseUrl: "https://generativelanguage.googleapis.com/v1beta", needsKey: true, local: false, free: true, defaultModel: "gemini-3.5-flash-lite", keyUrl: "https://aistudio.google.com/apikey", hosts: ["generativelanguage.googleapis.com"], blurb: "Bring your own key. Google offers a free tier." },
  { kind: "openrouter", label: "OpenRouter", baseUrl: "https://openrouter.ai/api/v1", needsKey: true, local: false, free: true, keyUrl: "https://openrouter.ai/keys", hosts: ["openrouter.ai"], blurb: "One key, hundreds of models, some free." },
  { kind: "mistral", label: "Mistral", baseUrl: "https://api.mistral.ai/v1", needsKey: true, local: false, free: true, keyUrl: "https://console.mistral.ai/api-keys", hosts: ["api.mistral.ai"], blurb: "Bring your own key." },
  { kind: "openai", label: "OpenAI", baseUrl: "https://api.openai.com/v1", needsKey: true, local: false, keyUrl: "https://platform.openai.com/api-keys", hosts: ["api.openai.com"], blurb: "Bring your own key." },
  { kind: "anthropic", label: "Anthropic Claude", needsKey: true, local: false, defaultModel: "claude-opus-5-5", keyUrl: "https://console.anthropic.com/settings/keys", hosts: ["api.anthropic.com"], blurb: "Bring your own key." },
  { kind: "xai", label: "Grok (xAI)", baseUrl: "https://api.x.ai/v1", needsKey: true, local: false, keyUrl: "https://console.x.ai", hosts: ["api.x.ai"], blurb: "Bring your own key. Billed separately from an X subscription." },
  { kind: "deepseek", label: "DeepSeek", baseUrl: "https://api.deepseek.com", needsKey: true, local: false, keyUrl: "https://platform.deepseek.com/api_keys", hosts: ["api.deepseek.com"], blurb: "Bring your own key." },
  { kind: "cerebras", label: "Cerebras", baseUrl: "https://api.cerebras.ai/v1", needsKey: true, local: false, keyUrl: "https://cloud.cerebras.ai", hosts: ["api.cerebras.ai"], blurb: "Bring your own key." },
  { kind: "together", label: "Together AI", baseUrl: "https://api.together.xyz/v1", needsKey: true, local: false, keyUrl: "https://api.together.ai/settings/api-keys", hosts: ["api.together.xyz"], blurb: "Bring your own key." },
  { kind: "cohere", label: "Cohere", baseUrl: "https://api.cohere.ai/compatibility/v1", needsKey: true, local: false, keyUrl: "https://dashboard.cohere.com/api-keys", hosts: ["api.cohere.ai"], blurb: "Bring your own key." },
  { kind: "moonshot", label: "Kimi (Moonshot)", baseUrl: "https://api.moonshot.ai/v1", needsKey: true, local: false, keyUrl: "https://platform.moonshot.ai/console/api-keys", hosts: ["api.moonshot.ai"], blurb: "Bring your own key." },
  { kind: "custom", label: "Any OpenAI-compatible URL", needsKey: false, local: false, hosts: [], blurb: "vLLM, LiteLLM, Together, your company gateway…" },
];

export const presetFor = (k: string) => PRESETS.find((p) => p.kind === k) ?? PRESETS[0]!;

export function hostOf(url?: string): string | null {
  if (!url) return null;
  try { return new URL(url).host; } catch { return null; }
}
