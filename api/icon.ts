import { lookup } from "node:dns";
import { request } from "node:https";
import { BlockList, isIP } from "node:net";
import { read, reply, sameSite, tooMany, visitor } from "./_guard.js";

/**
 * Reads a company's icon from its own website, so no logo service sees whose icons you want: its icon first, then the logo on its page.
 * A site that turns robots away is looked up on Wikidata, by this server and by web address only. Nothing is stored or logged.
 */

const PRIVATE = new BlockList();
for (const [n, b] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 3]] as const) PRIVATE.addSubnet(n, b, "ipv4");
const PUBLIC6 = new BlockList();
PUBLIC6.addSubnet("2000::", 3, "ipv6");
for (const [n, b] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16]] as const) PRIVATE.addSubnet(n, b, "ipv6");

/** Only addresses on the open internet. */
export const isPublic = (ip: string) => isIP(ip) === 4 ? !PRIVATE.check(ip, "ipv4") : isIP(ip) === 6 && PUBLIC6.check(ip, "ipv6") && !PRIVATE.check(ip, "ipv6");

export const HOST = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/i;
export const ok = (u: URL) => u.protocol === "https:" && (!u.port || u.port === "443") && !u.username && HOST.test(u.hostname) && !/\.(local|internal|localhost|test|home|lan)$/i.test(u.hostname);

interface Got { url: URL; type: string; body: Buffer }
/** One GET. The address is checked where the connection is made, so a name can't point somewhere else in between. */
export function get(url: URL, max: number, cut: boolean, end: number, hops = 4): Promise<Got | null> {
  return new Promise((done) => {
    const left = end - Date.now();
    if (!ok(url) || left < 200) return done(null);
    const req = request(url, {
      headers: { "user-agent": "Mozilla/5.0 (compatible; potluck-gtm)", accept: "text/html,image/*,*/*;q=0.5", "accept-encoding": "identity" }, timeout: Math.min(left, 5000),
      lookup: (host, _o, cb) => lookup(host, { all: true }, (e, all) => {
        const good = e ? undefined : all.every((a) => isPublic(a.address)) ? all[0] : undefined;
        if (!good) return cb(e ?? new Error("not allowed"), "", 4);
        if ((_o as { all?: boolean }).all) (cb as unknown as (e: null, a: typeof all) => void)(null, all); else cb(null, good.address, good.family);
      }),
    }, (res) => {
      const to = res.headers.location;
      if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && to) {
        res.destroy();
        let next: URL; try { next = new URL(to, url); } catch { return done(null); }
        if (next.protocol === "http:" && !next.port) next.protocol = "https:";
        return done(hops ? get(next, max, cut, end, hops - 1) : null);
      }
      if (res.statusCode !== 200) { res.destroy(); return done(null); }
      const parts: Buffer[] = []; let size = 0;
      const finish = () => done({ url, type: String(res.headers["content-type"] ?? ""), body: Buffer.concat(parts) });
      res.on("data", (d: Buffer) => { size += d.length; if (size > max) { res.destroy(); if (cut) finish(); else done(null); return; } parts.push(d); });
      res.on("end", finish); res.on("error", () => done(null));
    });
    const t = setTimeout(() => req.destroy(), left);
    req.on("close", () => clearTimeout(t));
    req.on("timeout", () => req.destroy()); req.on("error", () => done(null));
    req.end();
  });
}

/** What the bytes are, whatever the site says they are. */
export function imageType(b: Buffer): string | null {
  const hex = b.subarray(0, 4).toString("hex");
  if (hex === "89504e47") return "image/png";
  if (hex.startsWith("ffd8ff")) return "image/jpeg";
  if (hex === "47494638") return "image/gif";
  if (hex === "00000100") return "image/x-icon";
  if (hex === "52494646" && b.subarray(8, 12).toString() === "WEBP") return "image/webp";
  const t = b.subarray(0, 600).toString("utf8").trimStart();
  return /^(<\?xml|<!--|<!doctype svg|<svg)/i.test(t) && /<svg/i.test(b.toString("utf8")) ? "image/svg+xml" : null;
}

/** Icon links in a page, sharpest first. */
export function iconLinks(html: string, base: URL): URL[] {
  const out: { u: URL; n: number }[] = [];
  for (const [tag] of html.matchAll(/<link\b[^>]*>/gi)) {
    const at = (k: string) => { const m = tag.match(new RegExp(`\\b${k}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i")); return (m?.[1] ?? m?.[2] ?? m?.[3] ?? "").replace(/&amp;/g, "&").trim(); };
    const rel = at("rel").toLowerCase(), href = at("href");
    if (!/\bicon\b|apple-touch-icon/.test(rel) || /mask-icon/.test(rel) || !href || href.startsWith("data:")) continue;
    const size = Number(at("sizes").match(/\d+/)?.[0] ?? 0);
    try { out.push({ u: new URL(href, base), n: /apple/.test(rel) ? 180 : /svg/.test(at("type") + href) ? 170 : size > 512 ? 60 : size || 30 }); } catch { /* not a link */ }
  }
  return out.sort((a, b) => b.n - a.n).map((x) => x.u);
}

/** Somebody else's mark: a seal, a badge, a shop button. */
const NOT_THEIRS = /fdic|ncua|\behl\b|equal|housing|lender|bbb|facebook|\bfb|instagram|twitter|\bx-logo|youtube|linkedin|tiktok|google|apple|app-?store|visa|mastercard|paypal|partner|sponsor|client|award|badge|certif|payment|zelle/i;

/** Pictures on a page that say they are the logo, in the order they appear. */
export function logoLinks(html: string, base: URL, domain = ""): URL[] {
  const out: { u: URL; n: number }[] = [], own = domain.replace(/^www\./, "").split(".")[0]!.toLowerCase();
  const add = (href: string, n: number) => { try { out.push({ u: new URL(href.replace(/&amp;/g, "&").trim(), base), n }); } catch { /* not a link */ } };
  for (const m of html.matchAll(/"logo"\s*:\s*(?:"([^"]+)"|\{[^{}]*?"url"\s*:\s*"([^"]+)")/g)) { const u = (m[1] ?? m[2]!).replace(/\\\//g, "/"); if (!NOT_THEIRS.test(u)) add(u, 3); }
  for (const [tag] of html.matchAll(/<img\b[^>]*>/gi)) {
    const at = (k: string) => { const m = tag.match(new RegExp(`\\s${k}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i")); return m?.[1] ?? m?.[2] ?? m?.[3] ?? ""; };
    const lazy = at("data-src") || at("data-lazy-src"), src = lazy || at("src"), says = `${at("class")} ${at("id")} ${at("alt")} ${src.split("?")[0]!.split("/").pop()}`;
    if (!src || src.startsWith("data:") || !/logo|brand/i.test(says) || (NOT_THEIRS.test(`${at("alt")} ${src.split("/").pop()}`) && !/custom-logo/.test(at("class")))) continue;
    // The words of the theme or the company's own name make it surer.
    add(src, /custom-logo|site-logo|header|navbar|main-logo|standardlogo/i.test(says) || (own.length > 3 && says.toLowerCase().replace(/[^a-z0-9]/g, "").includes(own)) ? 2 : 1);
  }
  const seen = new Set<string>();
  return out.sort((a, b) => b.n - a.n).map((x) => x.u).filter((u) => !seen.has(u.href) && !!seen.add(u.href));
}

/** The logo Wikidata has for the company with exactly this website. */
async function wikiLogo(domain: string, end: number): Promise<string | null> {
  const d = domain.replace(/^www\./, ""), sites = ["https://", "http://"].flatMap((p) => ["www.", ""].flatMap((w) => ["/", ""].map((e) => `<${p}${w}${d}${e}>`))).join(" ");
  const r = await get(new URL(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(`SELECT ?l WHERE { VALUES ?s { ${sites} } ?c wdt:P856 ?s; wdt:P154 ?l } LIMIT 1`)}`), 100_000, false, end);
  let file: string | undefined;
  try { file = (JSON.parse(r?.body.toString("utf8") ?? "{}") as { results?: { bindings?: { l?: { value?: string } }[] } }).results?.bindings?.[0]?.l?.value; } catch { return null; }
  if (!file || !/^https?:\/\/commons\.wikimedia\.org\/wiki\/Special:FilePath\//.test(file)) return null;
  const img = await get(new URL(`${file.replace(/^http:/, "https:")}?width=120`), 300_000, false, end), type = img ? imageType(img.body) : null;
  return img && type ? `data:${type};base64,${img.body.toString("base64")}` : null;
}

export async function findIcon(domain: string): Promise<string | null> {
  const end = Date.now() + 12_000, site = end - 3000; // time is kept back for Wikidata
  for (const host of [domain, domain.startsWith("www.") ? domain.slice(4) : `www.${domain}`]) {
    const page = await get(new URL(`https://${host}/`), 400_000, true, site);
    const html = page?.body.toString("utf8") ?? "", links = page ? iconLinks(html, page.url).slice(0, 3) : [];
    for (const u of [...links, new URL("/favicon.ico", page?.url ?? `https://${host}/`), new URL("/apple-touch-icon.png", page?.url ?? `https://${host}/`), ...(page ? logoLinks(html, page.url, domain).slice(0, 3) : [])]) {
      const r = await get(u, 300_000, false, site), type = r && r.body.length > 60 ? imageType(r.body) : null;
      if (r && type) return `data:${type};base64,${r.body.toString("base64")}`;
    }
  }
  return wikiLogo(domain, end);
}

export async function POST(req: Request): Promise<Response> {
  if (!sameSite(req)) return reply({ error: "Not allowed" }, 403);
  const b = await read(req, 1000), d = typeof b?.domain === "string" ? b.domain.toLowerCase() : "";
  if (!HOST.test(d) || !ok(new URL(`https://${d}/`))) return reply({ error: "Bad request" }, 400);
  if (tooMany(`icon ${visitor(req)}`, 1500, 3600_000)) return reply({ error: "Too many icons. Wait an hour." }, 429);
  return reply({ icon: await findIcon(d) });
}
