import { CATEGORIES, getCategory, type Category, type Channel, type MarketQuery } from "@potluck/core";
import type { Workspace } from "./workspace";
import { runPrompt } from "./ai";

/** True when prompts can run here (not "none" and not copy-paste). */
export const aiReady = (ws: Workspace) => !["none", "copy"].includes(ws.ai.kind);

/** First JSON value in a reply, even inside a code fence. */
export function readJson(t: string): unknown {
  const m = t.match(/[[{][\s\S]*[\]}]/);
  if (!m) return null;
  try { return JSON.parse(m[0]); } catch { return null; }
}

/** Maps an unusual description to business types Find knows. Only known ids come back. */
export async function aiCategories(ws: Workspace, text: string): Promise<Category[]> {
  const out = readJson(await runPrompt(ws, {
    system: "You map a description of target customers to business types. Reply with a JSON array of up to 4 ids from the list, best first. Use [] when none fit. No other text.",
    messages: [{ role: "user", content: `Types: ${CATEGORIES.map((c) => `${c.id} (${c.label})`).join(", ")}\n\nDescription: ${text.slice(0, 200)}` }],
  }));
  return Array.isArray(out) ? [...new Set(out.filter((x): x is string => typeof x === "string"))].flatMap((id) => getCategory(id) ?? []).slice(0, 4) : [];
}

/** A guess at the share, as percentages. Shown as "AI guess", never as data. */
export async function aiShare(ws: Workspace, text: string, unit: string): Promise<{ low: number; high: number } | null> {
  const o = readJson(await runPrompt(ws, {
    system: `Estimate what share of ${unit} fits a customer description. Reply with JSON only: {"low": number, "high": number}, both percentages from 0 to 100, with an honest range. Reply {} when you can't tell.`,
    messages: [{ role: "user", content: text.slice(0, 200) }],
  })) as { low?: unknown; high?: unknown } | null;
  const low = Number(o?.low), high = Number(o?.high);
  if (o?.low === undefined || o.high === undefined || !(low > 0) || !(high <= 100) || low > high) return null;
  return { low, high };
}

/** Rewrites the first step of each channel for this market. Same channels, and no new numbers. */
export async function aiChannels(ws: Workspace, q: MarketQuery, channels: Channel[]): Promise<Channel[]> {
  const out = readJson(await runPrompt(ws, {
    system: "Tailor marketing first steps for a small business with little money. Keep each channel name exactly. Order them best first. Each first step: one concrete action, 12 words at most. Never add statistics. Reply with a JSON array of {\"name\", \"first\"} only.",
    messages: [{ role: "user", content: `Market: ${q.text.slice(0, 200)}${ws.profile.product ? `\nWe sell: ${ws.profile.product}` : ""}\nChannels: ${JSON.stringify(channels.map(({ name, first }) => ({ name, first })))}` }],
  }));
  if (!Array.isArray(out)) return channels;
  const got = new Map<string, Channel>();
  for (const r of out as { name?: unknown; first?: unknown }[]) {
    const c = channels.find((x) => x.name === r?.name);
    if (!c || got.has(c.name) || typeof r.first !== "string") continue;
    const first = r.first.trim();
    const newNumber = (first.match(/\d+/g) ?? []).some((n) => !c.first.includes(n));
    got.set(c.name, first && first.length <= 120 && !first.includes("%") && !newNumber ? { ...c, first } : c);
  }
  return [...got.values(), ...channels.filter((c) => !got.has(c.name))];
}
