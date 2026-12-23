/** Chat apps that open with the prompt filled in. Logos from svgl.app, in public/ai. */
export const AI_APPS = [
  { id: "chatgpt", name: "ChatGPT", at: "https://chatgpt.com/" },
  { id: "claude", name: "Claude", at: "https://claude.ai/new" },
  { id: "copilot", name: "Copilot", at: "https://copilot.microsoft.com/" },
  { id: "perplexity", name: "Perplexity", at: "https://www.perplexity.ai/" },
  { id: "grok", name: "Grok", at: "https://grok.com/" },
  { id: "mistral", name: "Le Chat", at: "https://chat.mistral.ai/chat" },
] as const;

/** Past this, browsers and the apps start cutting the link: the app opens empty and the prompt is on the clipboard. */
const MAX_LINK = 7500;
export const appLink = (at: string, prompt: string) => { const q = encodeURIComponent(prompt); return q.length > MAX_LINK ? at : `${at}?q=${q}`; };
