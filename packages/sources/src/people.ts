/** Names with job titles from a company's own team page. Strict on purpose: a missed person is better than a wrong one. */
const NAME = /^(?:(?:Dr|Mr|Mrs|Ms)\.? )?\p{Lu}[\p{L}'’-]+(?: (?:\p{Lu}\.?|["“(]\p{L}+["”)]))?(?: \p{Lu}[\p{L}'’-]+){1,2}(?:,? (?:Jr|Sr|II|III|IV)\.?)?$/u;
const TITLE = /\b(?:chief [a-z& ]+ officer|c[efiorlt]o|president|founder|owner|partner|principal|vp|director|head of|manager|chair(?:man|woman|person)?)\b/i;
const NOT_NAME = /\b(?:bank|team|board|directors?|officers?|management|leadership|about|contact|our|meet|loans?|lending|banking|services?|president|manager|vice|senior|chief|street|avenue|suite|read|more|learn|view|bio|online|personal|business|commercial|mortgage|careers?|privacy|policy|branch|savings|checking|credit|financial|executive|customer|community|north|south|east|west|new|national)\b/i;
const RANK = [/\bchief executive|\bceo\b/i, /\bfounder|\bowner/i, /(?<!vice )(?<!vice-)\bpresident\b/i, /\bchief (?:lending|credit|operating|revenue|information|technology|financial)|\bc[lorfit]o\b/i, /\bchief/i, /\bhead of|\bdirector\b/i, /\bvice[ -]president|\bvp\b/i];
export const rankOf = (title: string) => { const i = RANK.findIndex((r) => r.test(title)); return i < 0 ? RANK.length : i; };

export function peopleFrom(html: string): { name: string; title: string }[] {
  const bits = html.replace(/<(script|style|svg|nav|footer)\b[\s\S]*?<\/\1[^>]*>/gi, "|").replace(/<\/?(?:b|strong|em|i|span|a|u|sup)\b[^>]*>/gi, " ").replace(/<[^>]+>/g, "|")
    .replace(/&amp;/gi, "&").replace(/&nbsp;|&#160;/gi, " ").replace(/&#(?:39|8217);|&rsquo;|&apos;/gi, "’").replace(/&[a-z]+;|&#\d+;/gi, " ").split("|").map((t) => t.replace(/\s+/g, " ").trim()).filter(Boolean);
  const isName = (t: string) => t.length < 45 && NAME.test(t) && !NOT_NAME.test(t), isTitle = (t: string) => t.length < 90 && TITLE.test(t) && !/[.!?] \S/.test(t.replace(/\b(?:Sr|Jr|Asst)\. /g, ""));
  const out = new Map<string, string>();
  bits.forEach((t, i) => {
    const m = t.match(/^(.{4,44}?)(?:, | [-–|] )(.{2,80})$/);
    if (m && isName(m[1]!) && isTitle(m[2]!)) { if (!out.has(m[1]!)) out.set(m[1]!, m[2]!); return; }
    if (!isName(t) || out.has(t)) return;
    const next = bits[i + 1];
    if (next && isTitle(next) && !isName(next)) out.set(t, next);
  });
  return [...out].map(([name, title]) => ({ name, title })).filter((p) => !/\bof the board\b/i.test(p.title) || rankOf(p.title) < 3).sort((a, b) => rankOf(a.title) - rankOf(b.title)).slice(0, 12);
}
