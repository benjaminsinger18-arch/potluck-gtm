import { readJson } from "@potluck/ai";
import { CATEGORIES, getCategory, type Category } from "@potluck/core";
import type { Workspace } from "./workspace";
import { runPrompt } from "./ai";

/** True when prompts can run here (not "none" and not copy-paste). */
export const aiReady = (ws: Workspace) => !["none", "copy"].includes(ws.ai.kind);

/** Maps an unusual description to business types Find knows. Only known ids come back. */
export async function aiCategories(ws: Workspace, text: string): Promise<Category[]> {
  const out = readJson(await runPrompt(ws, {
    system: "You map a description of target customers to business types. Reply with a JSON array of up to 4 ids from the list, best first. Use [] when none fit. No other text.",
    messages: [{ role: "user", content: `Types: ${CATEGORIES.map((c) => `${c.id} (${c.label})`).join(", ")}\n\nDescription: ${text.slice(0, 200)}` }],
  }));
  return Array.isArray(out) ? [...new Set(out.filter((x): x is string => typeof x === "string"))].flatMap((id) => getCategory(id) ?? []).slice(0, 4) : [];
}
