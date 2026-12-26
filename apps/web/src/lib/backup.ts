import { dropOldDemo } from "./old-demo";
import { freshWorkspace, openWorkspace, type Workspace } from "./workspace";

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Checks a decrypted backup before it replaces the workspace.
 * Every key must have the same kind of value as a fresh workspace (array, object, string, number, boolean).
 * `accounts` and `profile` are required; unknown keys are dropped. Returns null for anything else.
 */
export function parseBackup(data: unknown): Workspace | null {
  if (!isObj(data) || !Array.isArray(data.accounts) || !isObj(data.profile)) return null;
  const base = freshWorkspace();
  const out: Record<string, unknown> = { ...base };
  for (const [k, def] of Object.entries(base)) {
    if (!(k in data) || data[k] === undefined) continue;
    const v = data[k];
    if (Array.isArray(def) ? !Array.isArray(v) : isObj(def) ? !isObj(v) : typeof v !== typeof def) return null;
    if (Array.isArray(v) && v.some((x) => x === null || (typeof x !== "object" && typeof x !== "string"))) return null;
    out[k] = isObj(def) && isObj(v) ? { ...def, ...v } : v;
  }
  // These two have no value until you set them.
  if (typeof data.apolloKey === "string") out.apolloKey = data.apolloKey;
  if (typeof data.icons === "boolean") out.icons = data.icons;
  const ws = out as unknown as Workspace;
  if (ws.accounts.some((a) => !isObj(a) || typeof a.id !== "string")) return null;
  const p = ws.profile as unknown as Record<string, unknown>;
  for (const k of ["company", "product", "valueProp", "senderName", "postalAddress", "optOutLine"]) if (typeof p[k] !== "string") return null;
  if (typeof p.euWarning !== "boolean") return null;
  if (typeof ws.ai.kind !== "string") return null;
  for (const k of Object.keys(base.brand) as (keyof typeof base.brand)[]) if (typeof ws.brand[k] !== "string") ws.brand[k] = "";
  if (!/^#[0-9a-f]{6}$/i.test(ws.brand.color)) ws.brand.color = "";
  if (!/^data:image\/png;base64,/.test(ws.brand.logo)) ws.brand.logo = "";
  ws.who = (Array.isArray(ws.who) ? ws.who : []).filter((t) => isObj(t) && typeof t.label === "string" && Array.isArray(t.words)).map((t) => ({ label: t.label.slice(0, 60), words: t.words.filter((x) => typeof x === "string").slice(0, 4), on: t.on !== false })).slice(0, 12);
  ws.searches = ws.searches.filter((s) => isObj(s) && typeof s.id === "string" && typeof s.what === "string" && typeof s.miles === "number" && Array.isArray(s.seen) && Array.isArray(s.from) && isObj(s.place) && typeof s.place.label === "string" && typeof s.place.lat === "number" && typeof s.place.lon === "number");
  if (Object.values(ws.fit).some((n) => typeof n !== "number" || !Number.isFinite(n))) ws.fit = base.fit;
  return { ...dropOldDemo(openWorkspace(ws)), cleaned: true };
}
