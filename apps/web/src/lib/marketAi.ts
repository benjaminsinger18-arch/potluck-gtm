import { PRESETS, readJson } from "@potluck/ai";
import { CATEGORIES, getCategory, type Category } from "@potluck/core";
import type { Workspace } from "./workspace";
import { runPrompt } from "./ai";

/** False for a missing key, or one that can't belong to this provider. */
export const keyOk = (ai: Workspace["ai"]) => {
  const p = PRESETS.find((x) => x.kind === ai.kind), k = ai.apiKey ?? "";
  return !p?.needsKey || (k.length > 10 && k.startsWith(p.keyStart ?? ""));
};
/** True when prompts can run here: not "none", not copy-paste, and with a usable key. */
export const aiReady = (ws: Workspace) => !["none", "copy"].includes(ws.ai.kind) && keyOk(ws.ai);

/** Maps an unusual description to business types Find knows. Only known ids come back. */
export async function aiCategories(ws: Workspace, text: string): Promise<Category[]> {
  const out = readJson(await runPrompt(ws, {
    system: "You map a description of target customers to business types. Reply with a JSON array of up to 4 ids from the list, best first. Use [] when none fit. No other text.",
    messages: [{ role: "user", content: `Types: ${CATEGORIES.map((c) => `${c.id} (${c.label})`).join(", ")}\n\nDescription: ${text.slice(0, 200)}` }],
  }));
  return Array.isArray(out) ? [...new Set(out.filter((x): x is string => typeof x === "string"))].flatMap((id) => getCategory(id) ?? []).slice(0, 4) : [];
}
