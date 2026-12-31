import { read, reply, sameSite, tooMany, visitor } from "./_guard.js";
import { get, HOST, ok } from "./icon.js";

/** Reads one public page of a company's website for Find info: the homepage, robots.txt, or an about, team, contact, careers or department page. Nothing is stored or logged. */
export const PATH = /^(robots\.txt|[\w/-]*sitemap[\w-]*\.xml|(?=[\w./-]*(about|company|contact|career|job|team|join|leader|people|management|officer|executive|staff|who-we-are|lend|loan|commercial|business|bank|credit|department|directory|branch|location|service|sales|market|financ|purchas|procure|operation|technolog|human-resources|lead|direct|board|meet|connect|investor|govern|news|press|promot|appoint|named|join|welcome|history|offices|sitemap|find|reach|help|support|people|employ|story|founder|family|borrow|lender|mortgage|impress|imprint|legal|mentions|notice|aviso|kontakt|contat|yhteys|unternehmen|ueber|uber|equipe|equipo|qui-sommes|quienes|chi-siamo|over-ons|om-oss|om-os|meista|ledelse|ledning|geschaeft|vorstand|direction|dirigeant|colofon|organi[sz]ation|profile))[\w./-]{1,120})?$/i;

/** Only what Find info reads: page details, links and text. Scripts, styles and drawings go, which keeps the answer small. */
export const slim = (html: string) => html
  .replace(/<!--[\s\S]*?-->/g, " ")
  .replace(/<(script|style|svg|noscript|template)\b([^>]*)>[\s\S]*?<\/\1\s*>/gi, (all, tag: string, at: string) => (tag.toLowerCase() === "script" && /ld\+json/i.test(at) ? all : " "))
  .replace(/<\/?(?:b|strong|em|i|span|u|sup|small|font|mark)\b[^>]*>/gi, " ")
  // Where one block ends and the next starts still matters: "Jane Doe" and "Chief Executive" are two lines.
  .replace(/<(?!\/?(?:a|meta|title|script|nav|footer)\b)[^>]*>/gi, "<p>").replace(/(?:<p>\s*)+/g, "<p>")
  .replace(/\s+/g, " ").slice(0, 150_000);

export async function POST(req: Request): Promise<Response> {
  if (!sameSite(req)) return reply({ error: "Not allowed" }, 403);
  const b = await read(req, 1000), d = typeof b?.domain === "string" ? b.domain.toLowerCase() : "", path = typeof b?.path === "string" ? b.path : "";
  if (!HOST.test(d) || !ok(new URL(`https://${d}/`)) || !PATH.test(path) || path.includes("..")) return reply({ error: "Bad request" }, 400);
  if (tooMany(`site ${visitor(req)}`, 9000, 3600_000)) return reply({ error: "Too many lookups. Wait an hour." }, 429);
  const end = Date.now() + 9000;
  for (const host of [d, d.startsWith("www.") ? d.slice(4) : `www.${d}`]) {
    const r = await get(new URL(`https://${host}/${path}`), 1_500_000, true, end);
    if (!r) continue;
    const text = r.body.toString("utf8");
    // Only its list of addresses.
    if (/\.xml$/i.test(path)) return reply({ text: (text.match(/<loc>\s*(?:<!\[CDATA\[)?\s*https?:\/\/[^\s<\]]+/gi) ?? []).slice(0, 5000).map((u) => u.slice(u.indexOf("http"))).join("\n") });
    if (path === "robots.txt") return reply({ text: /html/i.test(r.type) ? "" : text.slice(0, 100_000) });
    return reply({ text: /html/i.test(r.type) ? slim(text) : "", host: r.url.hostname });
  }
  return reply({ text: null });
}
