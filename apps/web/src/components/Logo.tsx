import { Bot, ClipboardPaste, Mail, Radar, Server } from "lucide-react";
import { cn } from "@/lib/utils";

/** Which file in public/ai belongs to which name. Logos from svgl.app; Apollo's from its own website. */
const FILE: Record<string, string> = {
  groq: "groq.svg", gemini: "gemini.svg", ollama: "ollama.svg", openrouter: "openrouter.svg", mistral: "mistral.svg", openai: "chatgpt.svg", anthropic: "claude.svg", xai: "grok.svg", deepseek: "deepseek.svg", cerebras: "cerebras.svg", together: "together.png", cohere: "cohere.svg", moonshot: "kimi.svg",
  gmail: "gmail.svg", outlook: "outlook.svg", apollo: "apollo.png", github: "github.svg", npm: "npm.svg", aimodels: "huggingface.svg",
};
/** One color, made for white: turned over on a dark page. */
const DARK = new Set(["openai", "xai", "ollama", "openrouter", "github", "moonshot"]);
const PLAIN = { copy: ClipboardPaste, app: Mail, custom: Server, lmstudio: Server, source: Radar } as const;

/** A brand's own logo next to its name. A plain icon where there is no brand. */
export function Logo({ id, size = 18, className }: { id: string; size?: number; className?: string }) {
  const f = FILE[id], Icon = PLAIN[id as keyof typeof PLAIN] ?? Bot;
  return f ? <img src={`./ai/${f}`} alt="" aria-hidden width={size} height={size} style={{ width: size, height: size }} className={cn("shrink-0 rounded-[3px] object-contain", DARK.has(id) && "dark:invert", className)} />
    : <Icon size={size} className={cn("shrink-0 text-mute", className)} aria-hidden />;
}
export const hasLogo = (id: string) => id in FILE;
