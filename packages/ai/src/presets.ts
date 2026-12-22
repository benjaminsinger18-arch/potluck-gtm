import type { ProviderPreset } from "./types";

export const PRESETS: ProviderPreset[] = [
  { kind: "none", label: "No AI", needsKey: false, local: true, hosts: [], blurb: "Rules + templates only. Nothing leaves your device." },
  { kind: "copy", label: "Copy-paste (any chat app)", needsKey: false, local: true, hosts: [], blurb: "We build the prompt; you paste it into any free chat app and paste the answer back." },
  { kind: "ollama", label: "Ollama (local)", baseUrl: "http://localhost:11434/v1", needsKey: false, local: true, defaultModel: "llama3.2", hosts: ["localhost:11434"], blurb: "Free, private, runs on your laptop." },
  { kind: "lmstudio", label: "LM Studio (local)", baseUrl: "http://localhost:1234/v1", needsKey: false, local: true, hosts: ["localhost:1234"], blurb: "Free, private, runs on your laptop." },
  { kind: "anthropic", label: "Anthropic Claude", needsKey: true, local: false, defaultModel: "claude-opus-5-5", keyUrl: "https://console.anthropic.com/settings/keys", hosts: ["api.anthropic.com"], blurb: "Bring your own key." },
  { kind: "openai", label: "OpenAI", baseUrl: "https://api.openai.com/v1", needsKey: true, local: false, keyUrl: "https://platform.openai.com/api-keys", hosts: ["api.openai.com"], blurb: "Bring your own key." },
  { kind: "gemini", label: "Google Gemini", baseUrl: "https://generativelanguage.googleapis.com/v1beta", needsKey: true, local: false, defaultModel: "gemini-3.5-flash-lite", keyUrl: "https://aistudio.google.com/apikey", hosts: ["generativelanguage.googleapis.com"], blurb: "Bring your own key. Google offers a free tier." },
  { kind: "openrouter", label: "OpenRouter", baseUrl: "https://openrouter.ai/api/v1", needsKey: true, local: false, keyUrl: "https://openrouter.ai/keys", hosts: ["openrouter.ai"], blurb: "One key, hundreds of models, some free." },
  { kind: "groq", label: "Groq", baseUrl: "https://api.groq.com/openai/v1", needsKey: true, local: false, defaultModel: "openai/gpt-oss-120b", keyUrl: "https://console.groq.com/keys", hosts: ["api.groq.com"], blurb: "Free key, no card. Searches the web for Market." },
  { kind: "mistral", label: "Mistral", baseUrl: "https://api.mistral.ai/v1", needsKey: true, local: false, keyUrl: "https://console.mistral.ai/api-keys", hosts: ["api.mistral.ai"], blurb: "Bring your own key." },
  { kind: "custom", label: "Any OpenAI-compatible URL", needsKey: false, local: false, hosts: [], blurb: "vLLM, LiteLLM, Together, your company gateway…" },
];

export const presetFor = (k: string) => PRESETS.find((p) => p.kind === k) ?? PRESETS[0]!;

export function hostOf(url?: string): string | null {
  if (!url) return null;
  try { return new URL(url).host; } catch { return null; }
}
