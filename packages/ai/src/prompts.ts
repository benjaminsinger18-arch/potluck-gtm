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

/** Asks for ranking rules. `fields` holds totals only: no company or contact is in it. */
export function rulesPrompt(o: { want: string; seller: Record<string, string>; fields: { field: string; facts: string }[]; current: unknown[] }): PromptPack {
  const about = Object.entries(o.seller).filter(([, v]) => v.trim()).map(([k, v]) => `${k}: ${v.trim().slice(0, 300)}`);
  return {
    system: "You write lead scoring rules. A company gets a rule's points when the rule matches. Reply with JSON only, no other text: {\"rules\":[{\"label\":\"…\",\"field\":\"…\",\"op\":\"…\",\"value\":…,\"points\":10}]}",
    messages: [{ role: "user", content: [
      o.want.trim() ? `What I want: ${o.want.trim().slice(0, 1000)}` : "Write the best rules for finding companies like my ideal customer.",
      about.length ? `\nAbout my business:\n${about.join("\n")}` : "",
      `\nFields you can use (exact names):\n${o.fields.map((f) => `- ${f.field}: ${f.facts}`).join("\n")}`,
      o.want.trim() && o.current.length ? `\nRules now:\n${JSON.stringify(o.current)}\nIf I asked for a change, keep the other rules. Always return the full list.` : "",
      `
How to write them:
- 4 to 10 rules. Only the fields above. Prefer filled-in fields and ones that tell companies apart; skip any where nearly all companies share one value.
- ops: eq, in (value is a list), gte, lte, between (value is [min, max]), contains, exists, missing, truthy. For lists: listHas (value is a list), listCount (value is a minimum).
- points: -50 to 50, whole numbers. Strongest signs 20 to 30, weak ones 5 to 10, bad fits below 0.
- To avoid something, match it and take points away: {"op":"eq","value":"Education","points":-20}. Don't also reward it in another rule.
- label: up to 6 plain words.`,
    ].filter(Boolean).join("\n") }],
  };
}

/** Asks an AI with web search about a batch of companies. `lines` are numbered from 1. */
export function lookupPrompt(o: { lines: string[]; netTypes?: string[] }): PromptPack {
  return {
    system: "You research companies on the web. Search for every company. Use only what you find on a page, never a guess: leave a field out when you can't find it. Reply with JSON only, no other text.",
    messages: [{ role: "user", content: `Companies (name | website | place):
${o.lines.join("\n")}

Return one item per company, in order, also when you find nothing:
[{"n":1,"name":"as written above","website":"example.com","employees":120,"industry":"two or three words","city":"","state":"US state code",${o.netTypes ? `"net_type":"one of: ${o.netTypes.join(", ")}",` : ""}"expanding":"yes or no","news":"one short line","source":"https://page you used"}]

- employees: one number, the best estimate a page gives.
- expanding: yes only if in the last 12 months it opened a site, upgraded its network, raised money or is hiring a lot. Say what in news.
- Same name, other company? Use the place to pick the right one, else leave the fields out.` }],
  };
}

/** One text block for copy-paste mode. */
export function asPlainPrompt(p: PromptPack): string {
  return [p.system, "", ...p.messages.map((m) => m.content)].join("\n");
}
