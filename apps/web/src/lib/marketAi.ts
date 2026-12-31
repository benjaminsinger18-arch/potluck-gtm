import { PRESETS } from "@potluck/ai";
import type { Workspace } from "./workspace";

/** False for a missing key, or one that can't belong to this provider. */
export const keyOk = (ai: Workspace["ai"]) => {
  const p = PRESETS.find((x) => x.kind === ai.kind), k = ai.apiKey ?? "";
  return !p?.needsKey || (k.length > 10 && k.startsWith(p.keyStart ?? ""));
};
/** True when prompts can run here: not "none", not copy-paste, and with a usable key. */
export const aiReady = (ws: Workspace) => !["none", "copy"].includes(ws.ai.kind) && keyOk(ws.ai);
