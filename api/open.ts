import { read, reply, sameSite, tooMany, visitor } from "./_guard.js";
import { get } from "./icon.js";

/** Public registers that answer everyone but don't let a web page ask them. This passes the question on. Nothing is stored or logged. */
export const OPEN = [
  /^https:\/\/npiregistry\.cms\.hhs\.gov\/api\/\?[\w%=&.*+~-]{1,400}$/,
  /^https:\/\/projects\.propublica\.org\/nonprofits\/api\/v2\/(?:search\.json\?q=[\w%.*+~-]{1,200}|organizations\/\d{1,9}\.json)$/,
  /^https:\/\/www\.sec\.gov\/files\/company_tickers\.json$/,
  /^https:\/\/data\.sec\.gov\/submissions\/CIK\d{10}\.json$/,
];

export async function POST(req: Request): Promise<Response> {
  if (!sameSite(req)) return reply({ error: "Not allowed" }, 403);
  const b = await read(req, 1000), url = typeof b?.url === "string" ? b.url : "";
  if (!OPEN.some((re) => re.test(url))) return reply({ error: "Bad request" }, 400);
  if (tooMany(`open ${visitor(req)}`, 1500, 3600_000)) return reply({ error: "Too many lookups. Wait an hour." }, 429);
  // No redirects: only the registers above are ever asked.
  const r = await get(new URL(url), 4_000_000, false, Date.now() + 12_000, 0);
  if (!r || !/json/i.test(r.type)) return reply({ error: "No answer" }, 502);
  return new Response(new Uint8Array(r.body), { headers: { "content-type": "application/json", "cache-control": "no-store" } });
}
