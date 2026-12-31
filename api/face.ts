import { read, reply, sameSite, tooMany, visitor } from "./_guard.js";
import { get, HOST, imageType, ok } from "./icon.js";
import { PATH } from "./site.js";

/** Reads the photo a company shows of its own person, from its own team page. Nothing is stored or logged. */
const words = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&[a-z]+;|%20/g, " ").replace(/[^a-z]+/g, " ").trim().split(" ");

/** Pictures the page itself ties to this name: in the picture's own words, its file name, or the link around it. A photo that only stands near a name could be anybody's. */
export function faceLinks(html: string, base: URL, name: string): URL[] {
  const all = words(name).filter((w) => w.length > 1 && !/^(?:jr|sr|ii|iii|iv|dr|mr|mrs|ms)$/.test(w)), first = all[0], last = all.at(-1);
  if (!first || !last || first === last) return [];
  const says = (t: string) => { const w = words(t); return w.includes(last) && w.includes(first) || w.some((x) => x === first + last || x === last + first); };
  const out: { u: URL; n: number }[] = [];
  const at = (tag: string, k: string) => { const m = tag.match(new RegExp(`\\s${k}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i")); return (m?.[1] ?? m?.[2] ?? m?.[3] ?? "").replace(/&amp;/g, "&"); };
  const add = (tag: string, around = "") => {
    const src = at(tag, "data-src") || at(tag, "data-lazy-src") || (at(tag, "src").startsWith("data:") ? "" : at(tag, "src")) || at(tag, "srcset").trim().split(/[\s,]/)[0]!, own = `${at(tag, "alt")} ${at(tag, "title")}`, file = src.split("?")[0]!.split("/").pop() ?? "";
    if (!src || src.startsWith("data:") || /\.svg$/i.test(file) || /logo|icon|badge/i.test(file)) return;
    const n = says(own) ? 3 : says(file) ? 2 : around && says(around) ? 1 : 0;
    if (n) try { out.push({ u: new URL(src, base), n }); } catch { /* not a link */ }
  };
  for (const [, link, inner] of html.matchAll(/<a\b([^>]*)>((?:(?!<\/a)[\s\S]){0,3000})<\/a/gi)) { const pics = inner!.match(/<img\b[^>]*>/gi) ?? []; if (pics.length === 1) add(pics[0]!, `${at(link!, "aria-label")} ${at(link!, "title")} ${at(link!, "href").split("?")[0]!.split("/").filter(Boolean).pop() ?? ""}`); }
  for (const [tag] of html.matchAll(/<img\b[^>]*>/gi)) add(tag);
  const seen = new Set<string>();
  return out.sort((a, b) => b.n - a.n).map((x) => x.u).filter((u) => !seen.has(u.href) && !!seen.add(u.href));
}

export async function POST(req: Request): Promise<Response> {
  if (!sameSite(req)) return reply({ error: "Not allowed" }, 403);
  const b = await read(req, 1000), s = (k: string) => (typeof b?.[k] === "string" ? (b[k] as string) : ""), d = s("domain").toLowerCase(), path = s("path"), name = s("name");
  if (!HOST.test(d) || !ok(new URL(`https://${d}/`)) || !PATH.test(path) || path.includes("..") || !name || name.length > 80) return reply({ error: "Bad request" }, 400);
  if (tooMany(`face ${visitor(req)}`, 1500, 3600_000)) return reply({ error: "Too many photos. Wait an hour." }, 429);
  const end = Date.now() + 9000, page = await get(new URL(`https://${d}/${path}`), 1_500_000, true, end);
  if (page) for (const u of faceLinks(page.body.toString("utf8"), page.url, name).slice(0, 2)) {
    const r = await get(u, 3_000_000, false, end), type = r && r.body.length > 800 ? imageType(r.body) : null;
    if (r && type && type !== "image/svg+xml") return reply({ face: `data:${type};base64,${r.body.toString("base64")}` });
  }
  return reply({ face: null });
}
