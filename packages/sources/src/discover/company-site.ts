import { rootDomain, type CompanySite } from "@potluck/core";
import { aboutFrom, linksFrom, phoneFrom, robotsBlocks } from "../bridge";
import type { SourceContext } from "../types";

const TITLE = /\b(?:chief [a-z]+(?: [a-z]+)? officer|c[eiot]o|coo|president|founder|owner|partner|principal|vice president|vp|director|head of|general manager|purchasing|procurement|operations manager|engineering manager|(?:practice|office|property|plant|store|facilities) manager|superintendent|administrator|dean|chancellor|network (?:engineer|manager|architect))\b/gi;
const plain = (html: string) => html.replace(/<script\b[\s\S]*?<\/script[^>]*>|<style\b[\s\S]*?<\/style[^>]*>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#(?:39|8217);|&rsquo;|&apos;/g, "'").replace(/&[a-z]+;|&#\d+;/gi, " ").replace(/\s+/g, " ").trim();

/** The bits of text around job titles. Short enough to hand to an AI. */
export function peopleIn(text: string, max = 1200): string {
  const out: string[] = [];
  let end = 0, size = 0;
  for (const m of text.matchAll(TITLE)) {
    const from = Math.max(m.index - 60, end), to = Math.min(text.length, m.index + m[0].length + 60);
    if (to <= end) continue;
    const bit = text.slice(from, to);
    // A name has two capitalised words in a row.
    if (/\p{Lu}\p{Ll}+ (?:\p{Lu}\. )?\p{Lu}\p{Ll}+/u.test(bit)) { out.push(bit.trim()); size += bit.length; end = to; }
    if (size > max) break;
  }
  return out.join(" … ");
}
const placeIn = (text: string) => text.match(/.{0,80}\b[A-Z]{2}\.?,? \d{5}(?:-\d{4})?\b/)?.[0] ?? "";

/**
 * Reads a company's homepage and its about, team and contact pages. "silent": the site gave no page, which can also mean it
 * turns away automated readers. "closed": its robots.txt asks not to be read.
 */
export async function readCompany(domain: string, ctx: SourceContext): Promise<(CompanySite & { place: string }) | "silent" | "closed"> {
  const key = `who:${domain}`, had = await ctx.cache?.get(key);
  if (had) return had as CompanySite & { place: string };
  const load = async (path: string) => {
    try { const r = await ctx.fetch(`https://${domain}/${path}`, { signal: ctx.signal }); return r.ok ? (await r.text()).slice(0, 300_000) : ""; }
    catch (e) { if (ctx.signal?.aborted || (e as Error).name === "LimitError") throw e; return ""; }
  };
  // People come from the team, about and contact pages. On homepages the names are mostly customers being quoted.
  const [robots, home] = await Promise.all([load("robots.txt"), load("")]);
  if (robotsBlocks(robots.slice(0, 100_000), "/")) return "closed";
  if (!home.trim()) return "silent";
  const own = linksFrom(home, `https://${domain}/`).filter((l) => rootDomain(l.url.hostname) === rootDomain(domain));
  const pick = (re: RegExp) => own.map((l) => l.url.pathname.replace(/^\/|\/$/g, "")).find((p) => re.test(p) && p.length < 80 && !/\.(pdf|jpe?g|png)$/i.test(p));
  const paths = [pick(/\b(?:team|leadership|our-people|management)\b/i), pick(/\babout|company|who-we-are/i), pick(/\bcontact/i)].filter((p): p is string => !!p);
  const pages = await Promise.all([...new Set(paths)].filter((p) => !robotsBlocks(robots, `/${p}`)).map(load));
  const html = [home, ...pages].join(" "), texts = [home, ...pages].map(plain), text = texts.join(" ");
  const jobs = own.find((l) => /\b(?:careers?|jobs?|join-us)\b/i.test(l.url.pathname))?.url.href;
  const linkedin = html.match(/https?:\/\/(?:www\.)?linkedin\.com\/company\/[A-Za-z0-9_%-]+/)?.[0], about = aboutFrom(home), phone = phoneFrom(html);
  const out = {
    title: plain(home.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").slice(0, 200), text: text.slice(0, 12_000), people: peopleIn(texts.slice(1).join(" ")), place: texts.map(placeIn).find(Boolean) ?? "",
    ...(about ? { about } : {}), ...(phone ? { phone } : {}), ...(linkedin ? { linkedin } : {}), ...(jobs ? { careers: jobs } : {}), ...(/we(?:'|’)re hiring|open (?:roles|positions)/i.test(text) ? { hiring: true } : {}),
  };
  await ctx.cache?.set(key, out);
  return out;
}
