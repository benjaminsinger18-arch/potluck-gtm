import { read, reply, sameSite, tooMany, visitor } from "./_guard.js";

/** Apollo doesn't answer browsers, so this passes one company lookup on with the user's own key. Nothing is stored or logged. */
export async function POST(req: Request): Promise<Response> {
  if (!sameSite(req)) return reply({ error: "Not allowed" }, 403);
  const key = req.headers.get("x-apollo-key") ?? "", b = await read(req);
  const raw = Array.isArray(b?.details) ? b.details as { name?: unknown; domain?: unknown }[] : [];
  const details = raw.map((d) => ({ ...(typeof d?.name === "string" && d.name ? { name: d.name.slice(0, 200) } : {}), ...(typeof d?.domain === "string" && d.domain ? { domain: d.domain.slice(0, 200) } : {}) }));
  if (!/^[\w-]{10,200}$/.test(key) || !details.length || details.length > 10 || details.some((d) => !Object.keys(d).length)) return reply({ error: "Bad request" }, 400);
  if (tooMany(`apollo ${visitor(req)}`, 120, 3600_000)) return reply({ error: "Too many lookups. Wait an hour." }, 429);
  try {
    const r = await fetch("https://api.apollo.io/api/v1/organizations/bulk_enrich", {
      method: "POST", headers: { "content-type": "application/json", accept: "application/json", "x-api-key": key }, body: JSON.stringify({ details }), signal: AbortSignal.timeout(25_000),
    });
    const j = await r.json().catch(() => ({})) as { organizations?: unknown; error_details?: { message?: string }; error_message?: string; error?: string };
    if (!r.ok) return reply({ error: String(j.error_details?.message ?? j.error_message ?? j.error ?? `Apollo returned ${r.status}`).slice(0, 200) }, r.status === 401 || r.status === 403 || r.status === 422 || r.status === 429 ? r.status : 502);
    const pick = (o: Record<string, unknown> | null) => o && Object.fromEntries(["name", "primary_domain", "estimated_num_employees", "industry", "city", "state", "country", "founded_year", "latest_funding_stage", "annual_revenue"].map((k) => [k, o[k] ?? null]));
    return reply({ organizations: Array.isArray(j.organizations) ? j.organizations.map(pick) : [] });
  } catch { return reply({ error: "Apollo didn't answer" }, 502); }
}
