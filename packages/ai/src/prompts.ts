import type { ChatMessage } from "./types";

export interface PromptPack { system: string; messages: ChatMessage[] }

const GUARD = "Never invent facts about the prospect. Mark anything you are unsure of as [verify: …]. Tokens like ⟦EMAIL_1⟧ are placeholders: keep them exactly as they are.";

export function rewriteDraftPrompt(o: { draft: string; tone: string; product: string; facts: string[] }): PromptPack {
  return {
    system: `You are a sharp B2B copywriter. Rewrite cold emails so they are short (under 90 words), specific, and human. No hype words, no "I hope this finds you well". ${GUARD}`,
    messages: [{ role: "user", content: `Tone: ${o.tone}\nWhat we sell: ${o.product}\nKnown facts about the account:\n${o.facts.map((f) => `- ${f}`).join("\n") || "- none"}\n\nRewrite this email. Return only the subject line on the first line as "Subject: …", then the body.\n\n${o.draft}` }],
  };
}

export function icpPrompt(o: { answers: Record<string, string> }): PromptPack {
  return {
    system: `You are a GTM strategist. Turn intake answers into a crisp ideal customer profile. ${GUARD}`,
    messages: [{ role: "user", content: `Intake answers:\n${Object.entries(o.answers).map(([k, v]) => `${k}: ${v}`).join("\n")}\n\nReturn: 1) one-sentence ICP, 2) three buying triggers to watch, 3) three disqualifiers, 4) the top objection and a one-line answer. Plain text, short bullets.` }],
  };
}

export function researchPrompt(o: { account: string; signals: string[] }): PromptPack {
  return {
    system: `You are a research analyst. Summarize what the signals say about this account's priorities, in 3 bullets, then one suggested opening line. ${GUARD}`,
    messages: [{ role: "user", content: `Account: ${o.account}\nSignals:\n${o.signals.map((s) => `- ${s}`).join("\n")}` }],
  };
}

/** One text block for copy-paste mode. */
export function asPlainPrompt(p: PromptPack): string {
  return [p.system, "", ...p.messages.map((m) => m.content)].join("\n");
}
