/** Only the site itself may call these, and each visitor only so often. Limits live in memory, so they are per server instance. */
const seen = new Map<string, number[]>();

export function tooMany(key: string, max: number, ms: number, now = Date.now()): boolean {
  if (seen.size > 5000) seen.clear();
  const l = (seen.get(key) ?? []).filter((t) => now - t < ms);
  if (l.length >= max) return true;
  l.push(now);
  seen.set(key, l);
  return false;
}

export const visitor = (req: Request) => req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "?";

export function sameSite(req: Request): boolean {
  const o = req.headers.get("origin"), host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try { return !!o && !!host && new URL(o).host === host; } catch { return false; }
}

export const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

/** The body as an object, or null when it isn't one or is too big. */
export async function read(req: Request, max = 20_000): Promise<Record<string, unknown> | null> {
  const t = await req.text();
  if (t.length > max) return null;
  try { const j: unknown = JSON.parse(t); return j && typeof j === "object" && !Array.isArray(j) ? j as Record<string, unknown> : null; } catch { return null; }
}
