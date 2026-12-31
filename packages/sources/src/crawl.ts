import { linksFrom, robotsBlocks } from "./bridge";
import { deskLink, jobFit, otherDesk, reachFor, type Page } from "./contacts";

const words = (p: string) => { try { p = decodeURIComponent(p); } catch { /* as written */ } return p.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[-_/.+]+/g, " "); };
const STAFF = /\b(?:our ?team|team|teams|leadership|our people|(?:our|senior|executive|the|meet|bank) management|management team|officers?|executives?|staff|lenders?|bankers?|directors?|board|employees|who we are|meet (?:us|the|our)|directory|ouremployees|ourteam|aboutus|(?:managing|management|executive) board|group management|vorstand|geschaeftsfuehrung|geschäftsführung|geschäftsleitung|équipe|equipe|equipo|dirigeants|ledelse|konsernledelse|ledning|directie|bestuur)\b/i;
/** Where a European company must print who runs it, with a phone number and an address. */
export const LEGAL = /\b(?:impressum|imprint|legal notice|site notice|mentions l[ée]gales|aviso legal|colofon|note legali|company details)\b/i;
const NEWS = /\b(?:promot\w+|appoint\w*|named|names|joins|welcomes?|hires?|leadership (?:transition|change)|new (?:chief|president|senior|vice|lender|banker))\b/i;
const FILE = /\.(?:pdf|jpe?g|png|gif|svg|webp|avif|ico|zip|docx?|xlsx?|pptx?|mp[34]|ics|vcf|xml|css|js|json)$/i;
/** "named-a-leader-in-the-2026-report": an article, unless it says someone got a job. */
const article = (path: string) => (path.replace(/\/+$/, "").split("/").at(-1) ?? "").split(/[-_]/).length > 5 && !/promot|appoint|joins|welcom|hires|chief|president|officer|\bceo\b|lender|banker|our-?team/i.test(path);
const SKIP = /\b(?:log ?in|sign ?in|privacy|terms|rates?|calculators?|disclosures?|sitemap|search|forgot|enroll|apply|application|careers?|jobs?|faqs?|scholarship|holiday|customers|case stud(?:y|ies)|webinars?|checking|savings|cards?|e ?statements?|mobile|cookie|accessibility|unsubscribe|feed|tag|author|category|wp json)\b/i;
/** What the server that reads websites will open for the browser. */
export const OPENABLE = /^((?=[\w./-]*(about|company|contact|career|job|team|join|leader|people|management|officer|executive|staff|who-we-are|lend|loan|commercial|business|bank|credit|department|directory|branch|location|service|sales|market|financ|purchas|procure|operation|technolog|human-resources|lead|direct|board|meet|connect|investor|govern|news|press|promot|appoint|named|join|welcome|history|offices|sitemap|find|reach|help|support|people|employ|story|founder|family|borrow|lender|mortgage|impress|imprint|legal|mentions|notice|aviso|kontakt|contat|yhteys|unternehmen|ueber|uber|equipe|equipo|qui-sommes|quienes|chi-siamo|over-ons|om-oss|om-os|meista|ledelse|ledning|geschaeft|vorstand|direction|dirigeant|colofon|organi[sz]ation|profile))[\w./-]{1,120})$/i;

/** How likely a page names someone to reach. 0: don't open it. */
export function pageWorth(path: string, text: string, buyer: string): number {
  if (!path || !OPENABLE.test(path) || path.includes("..") || FILE.test(path) || article(path)) return 0;
  const t = `${words(path)} ${text}`, staff = STAFF.test(t) || /^management$/i.test(text.trim()) || /(?:^|\/)management(?:\.\w+|\/)?$/i.test(path);
  if (SKIP.test(words(path)) && !(staff && /\b(?:our ?team|leadership|staff|officers?|directors?)\b/i.test(words(path)))) return 0;
  const depth = path.split("/").length, desk = deskLink(buyer, text, path), other = otherDesk(buyer, path);
  const n = (staff ? 10 : 0) + (desk ? 7 : 0) + (/\b(?:contact(?:s|us)?|kontakt|contatti|contacto|yhteystiedot)\b/i.test(t) ? 7 : 0) + (LEGAL.test(t) ? 9 : 0) + (/\bleadership spotlight|\bjoins\b/i.test(t) ? 3 : 0) + (/\babout|\bhistory\b|\bwho we\b|\b(?:über|ueber|uber) uns\b|\bqui sommes|\bom os|\bover ons\b|\bchi siamo\b|\bquienes/i.test(t) ? 5 : 0) + (/\b(?:locations?|branch(?:es)?|offices?)\b/i.test(t) ? 4 : 0) + (NEWS.test(t) ? 6 : 0) + (/\b(?:investor|governance|news ?room|press)\b/i.test(t) ? 2 : 0);
  return n ? Math.max(1, n - (other ? 5 : 0) - Math.max(0, depth - 3)) : 0;
}

/** Good enough to stop looking: the right person, with their own number and address. */
const done = (pages: Page[], domain: string, buyer: string) => { const r = reachFor(pages, domain, buyer); return !!r.contact && jobFit(r.contact.title, buyer) >= 50 && !!r.contact.phone && !!r.contact.email; };

/**
 * Opens the pages of a company's site most likely to say who to reach, best first, following what each one links to.
 * At most `budget` pages, and only those its robots.txt allows.
 */
export async function crawl(domain: string, home: string, robots: string, buyer: string, load: (path: string) => Promise<string>, budget = 18): Promise<Page[]> {
  const pages: Page[] = [{ path: "", html: home }], worth = new Map<string, number>(), seen = new Set([""]), host = domain.replace(/^www\./, "");
  const key = (p: string) => p.toLowerCase().replace(/\/+$/, "").replace(/\/index\.\w+$/, "");
  const note = (path: string, text: string) => { const n = pageWorth(path, text, buyer), k = key(path); if (n && !seen.has(k) && !robotsBlocks(robots, `/${path}`)) worth.set(path, Math.max(n, worth.get(path) ?? 0)); };
  const read = (html: string, at: string) => { for (const l of linksFrom(html, `https://${domain}/${at}`)) if (l.url.hostname.replace(/^www\./, "") === host) note(l.url.pathname.slice(1), l.text); };
  read(home, "");
  for (const [p, more] of [["about", []], ["contact", ["contact-us", "pages/contact"]]] as [string, string[]][]) if (![...worth.keys()].some((x) => x.toLowerCase().includes(p))) for (const x of [p, ...more]) note(x, "");
  let map = false;
  for (let round = 0; round < 5 && pages.length <= budget; round++) {
    // The site's own list of pages, when its menu doesn't lead to a staff page.
    if (!map && (round > 0 || worth.size < 3) && ![...worth.keys(), ...seen].some((p) => /team|leader|officers|staff|people|management|lenders|bankers/i.test(p))) {
      map = true;
      const urls = (x: string): string[] => (x.match(/https?:\/\/[^\s<>"']+/g) ?? []);
      let list: string[] = urls(await load("sitemap.xml"));
      const inner = list.filter((u) => /\.xml$/i.test(u)).map((u) => { try { return new URL(u).pathname.slice(1); } catch { return ""; } }).filter((p) => /sitemap/i.test(p) && !/post|product|categor|tag|author|image/i.test(p)).slice(0, 2);
      if (inner.length) list = (await Promise.all(inner.map(load))).flatMap(urls);
      for (const u of list.slice(0, 5000)) try { const x = new URL(u); if (x.hostname.replace(/^www\./, "") === host) note(x.pathname.slice(1), ""); } catch { /* not a link */ }
    }
    const next = [...worth].sort((a, b) => b[1] - a[1]).map(([p]) => p).filter((p) => { const k = key(p); return !seen.has(k) && !!seen.add(k); }).slice(0, Math.min(5, budget - pages.length + 1));
    if (!next.length) { if (map) break; continue; }
    const got = await Promise.all(next.map(load));
    next.forEach((p, i) => { worth.delete(p); if (got[i]) { pages.push({ path: p, html: got[i]! }); read(got[i]!, p); } });
    // Anything cut from this round is still wanted in the next one.
    for (const p of worth.keys()) seen.delete(key(p));
    for (const p of pages) seen.add(key(p.path));
    for (const p of next) seen.add(key(p));
    if (buyer && done(pages, domain, buyer)) break;
  }
  return pages;
}
