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
  /** Short, cheap questions answered in JSON, on whichever free model has room. Providers without it use `complete`. */
  quick?(req: CompleteRequest): Promise<string>;
  /** Answers with web search. `pages` is the text of every page it opened. Only providers with free search have it. */
  search?(req: CompleteRequest & { /** Runs by itself in the background: leaves the allowance of the searches you start alone. */ spare?: boolean }): Promise<{ text: string; pages: string }>;
  /** Searches the web but doesn't hand over the pages, so what it says has to be checked by us. */
  find?(req: CompleteRequest): Promise<string>;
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
  | "xai" | "deepseek" | "cerebras" | "together" | "cohere" | "moonshot"
  | "ollama" | "lmstudio" | "custom" | "copy" | "none" | "mock";

export interface ProviderPreset {
  kind: ProviderKind;
  label: string;
  baseUrl?: string;
  needsKey: boolean;
  local: boolean;
  /** The key costs nothing and needs no card. */
  free?: boolean;
  defaultModel?: string;
  keyUrl?: string;
  /** How every real key starts. Anything else, like an autofilled password, is never sent. */
  keyStart?: string;
  /** Domains this provider talks to, used for the Content-Security-Policy allowlist and the egress monitor. */
  hosts: string[];
  blurb: string;
}
