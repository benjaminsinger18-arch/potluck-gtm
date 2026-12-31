const strip = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

/** For companies that want to work with them. "Our partners" can be a wall of logos, so it counts for less than an invitation. */
const BEST: [RegExp, string, number][] = [
  [/\b(?:vendors?|suppliers?|procurement|doing business with)\b/i, "Vendor page", 12],
  [/\b(?:partner with|become (?:a|our) partner|partnerships?|business development|biz ?dev|strategic alliances?)\b/i, "Partnerships page", 11],
  [/\b(?:business|commercial|corporate|trade|b2b|general|company|sales|enterprise) (?:inquir\w+|enquir\w+|contacts?)\b|\bcontact (?:our )?(?:sales|business|commercial|corporate)\b|\btalk to sales\b/i, "Business contact page", 9],
];
const GENERAL = /\b(?:contact(?!s? (?:cent|lens))|get in touch|reach us|kontakt|contatti|contacto|yhteystiedot)\b/i;
/** For their own customers, students, patients and job seekers. Nobody there can buy anything. */
const CUSTOMERS = /\b(?:customer (?:service|care|support)|client (?:service|support)|support|help(?: ?desk| ?cent(?:er|re))?|returns?|refunds?|warranty|claims?|complaints?|feedback|orders?|shipping|tracking|store locator|appointments?|book(?:ing)?|reservations?|schedule|lost|stolen|fraud|disputes?|account|log ?in|sign ?in|portal|patients?|admissions?|apply|application|students?|alumni|donat\w+|careers?|jobs?|members?|newsletter|subscribe|unsubscribe|press|media|privacy|accessibility|terms|polic(?:y|ies)|code of conduct|quote|demo|loan|mortgage|deposit|insurance|payments?)\b/i;
/** A contact page whose words are all about an account or an order is a help desk, whatever its address says. */
const ASKS = /\b(?:account number|order (?:number|#)|member (?:number|id)|policy number|existing (?:customers?|clients?|members?)|track (?:my|your) order|serial number|student id|date of birth)\b/i;
const OPEN = /\b(?:general (?:inquir|enquir|question)\w*|business (?:inquir|enquir)\w*|partner\w*|vendors?|suppliers?|sales|headquarters|head office|corporate office|media inquir\w+|other (?:inquir|question)\w*)\b/i;

/** Pages that only talk about partners or suppliers: products, news, pledges. */
const TALK = /\b(?:products?|suites?|solutions?|platform|news|blogs?|stories|story|events?|press|sustainab\w+|responsib\w+|principles|commitments?|legal|resources|case stud(?:y|ies)|find|directory|our partners|sign ?up|register|loans?)\b/i;
const HELP_HOST = /^(?:kb|help|support|docs|community|status|shop|store|careers|jobs|login|my|portal|app)\./i;

const words = (u: URL) => { let p = u.pathname; try { p = decodeURIComponent(p); } catch { /* as written */ } return p.replace(/\.\w{2,5}$/, "").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[-_/+.]+/g, " ").trim(); };

/** The form on their own site that a company selling to them should use, and what it is. Nothing, rather than their help desk. */
export function formFor(links: { url: URL; text: string }[], pages: { path: string; html: string }[]): { url: string; what: string } | undefined {
  let best: { url: string; what: string; n: number } | undefined;
  const body = new Map(pages.map((p) => [`/${p.path}`.replace(/\/+$/, "").toLowerCase(), p.html]));
  for (const { url, text } of links) {
    if (!/^https?:$/.test(url.protocol) || /\.(?:pdf|docx?|xlsx?|zip|jpe?g|png)$/i.test(url.pathname) || url.pathname.length < 2 || HELP_HOST.test(url.hostname)) continue;
    // The last part of the address and the words of the link say what a page is; the folders before it often don't.
    const path = words(url), last = path.split(" ").slice(-4).join(" "), t = `${last} | ${text.slice(0, 80)}`;
    if (CUSTOMERS.test(t) || path.split(" ").length > 8) continue;
    // Link words alone ("your partner in growth") are often a slogan, so the address has to say it too.
    const special = TALK.test(path) ? undefined : BEST.find(([r]) => r.test(last));
    if (!special && !GENERAL.test(last)) continue;
    const html = body.get(url.pathname.replace(/\/+$/, "").toLowerCase());
    if (!special && html) { const s = strip(html); if (ASKS.test(s) && !OPEN.test(s)) continue; }
    // Shorter addresses are the main page, not one branch's or one product's.
    const n = (special?.[2] ?? 5) - url.pathname.split("/").filter(Boolean).length * 0.5;
    if (!best || n > best.n) { url.protocol = "https:"; best = { url: `${url.origin}${url.pathname}`, what: special?.[1] ?? "General contact page", n }; }
  }
  return best && { url: best.url, what: best.what };
}
