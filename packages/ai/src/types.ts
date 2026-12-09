export interface ChatMessage { role: "user" | "assistant"; content: string }

export interface CompleteRequest {
  system?: string;
  messages: ChatMessage[];
  model?: string;
  maxTokens?: number;
  signal?: AbortSignal;
  onText?: (delta: string) => void;
}

export interface Provider {
  id: string;
  label: string;
  /** True when the provider runs on this machine (Ollama, LM Studio): nothing leaves the device. */
  local: boolean;
  complete(req: CompleteRequest): Promise<string>;
  models(): Promise<string[]>;
}

export interface ProviderConfig {
  kind: ProviderKind;
  apiKey?: string;
  baseUrl?: string;
  model?: string;
  /** Date the key last passed Test & save. */
  verified?: string;
}

export type ProviderKind =
  | "anthropic" | "openai" | "gemini" | "openrouter" | "groq" | "mistral"
  | "ollama" | "lmstudio" | "custom" | "copy" | "none" | "mock";

export interface ProviderPreset {
  kind: ProviderKind;
  label: string;
  baseUrl?: string;
  needsKey: boolean;
  local: boolean;
  defaultModel?: string;
  keyUrl?: string;
  /** Domains this provider talks to, used for the Content-Security-Policy allowlist and the egress monitor. */
  hosts: string[];
  blurb: string;
}
