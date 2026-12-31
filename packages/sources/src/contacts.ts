import { rootDomain } from "@potluck/core";
import { cleanPhone, niceName } from "./discover/util";
import { inEnglish, isName, isQuote, isTitle } from "./people";

/**
 * Who to reach at a company, from its own pages: the person who holds the job you sell to, that department's line, and
 * the addresses it publishes. Everything returned was printed on the page next to that name or department. Nothing is guessed.
 */
export interface Person { name: string; title: string; phone?: string; email?: string }
export interface Line { label: string; phone?: string; email?: string }
export interface Page { path: string; html: string }
export interface Reach { contact?: Person; phone?: string; phone_for?: string; email?: string; email_for?: string; /** Not printed anywhere: made from how colleagues' addresses are written. */ likely?: string; /** How they write their people's addresses: "first.last@acme.com". */ style?: string; /** The switchboard, when the number given is somebody's own. */ main?: string; /** Set when the contact isn't in the department you asked for. */ stand_in?: string; /** Others there with a printed number or address, best first: "Jane Doe, VP Lending: (401) 555-0102, jane@acme.bank". */ others?: string[] }

/** The part of a company a job belongs to: how its pages name it, and look-alikes that are someone else's desk. */
const DESKS: { job: RegExp; desk: RegExp; best?: RegExp; not?: RegExp; label: string }[] = [
  { label: "Lending", job: /\b(?:lend\w*|loans?|credit|underwrit\w*)\b/i, desk: /\b(?:lend\w*|lenders?|loans?|credit (?:officer|admin\w*|department|analyst)|chief (?:credit|commercial|business|banking)|(?:commercial|business) bank\w*|relationship manager|sba)\b/i, best: /\b(?:commercial|business|sba|agri\w*|ag|small business)\b/i, not: /\b(?:mortgage|home|consumer|auto|personal|student|payoffs?|payments?|cards?|collections?|report|lost|stolen|residential|retail|processor|servic\w+|equal|real estate|deposit\w*|insurance|treasury)\b/i },
  { label: "IT", job: /\b(?:cio|cto|ciso|it|information|technology|security|network|infrastructure)\b/i, desk: /\b(?:chief (?:information|technology|digital)|information (?:technology|security|systems)|technology|it (?:director|manager|department)|cio|cto|ciso|network|infrastructure|digital)\b/i },
  { label: "Finance", job: /\b(?:cfo|financ\w*|accounting|controller|treasurer|accounts payable)\b/i, desk: /\b(?:cfo|chief financial|finance (?:director|manager|department)|accounting|controller|accounts payable)\b/i },
  { label: "HR", job: /\b(?:hr|human resources|people|talent|recruit\w*|chro)\b/i, desk: /\b(?:human resources|hr|talent|recruit\w*|people (?:officer|operations|team))\b/i },
  { label: "Marketing", job: /\b(?:cmo|market\w*|brand|communications)\b/i, desk: /\b(?:cmo|marketing|brand|communications)\b/i },
  { label: "Sales", job: /\b(?:cro|sales|revenue|business development|partnerships?|channel)\b/i, desk: /\b(?:cro|sales|revenue officer|business development|partnerships?)\b/i },
  { label: "Purchasing", job: /\b(?:purchas\w*|procure\w*|buyer|supply|sourcing)\b/i, desk: /\b(?:purchas\w*|procure\w*|supply chain|sourcing|vendors?)\b/i },
  { label: "Operations", job: /\b(?:coo|operat\w*|facilit\w*|plant)\b/i, desk: /\b(?:coo|operations|operating officer|facilit\w*|plant manager)\b/i },
  { label: "Risk", job: /\b(?:risk|complian\w*|audit|legal|counsel)\b/i, desk: /\b(?:risk|compliance|audit|legal|counsel)\b/i },
];
export const deskOf = (buyer: string) => DESKS.find((d) => d.job.test(buyer));
/** Links worth opening for this buyer: "Business lending", "Meet our lenders". */
export const deskLink = (buyer: string, text: string, path: string) => { const d = deskOf(buyer), t = `${text} ${path.replace(/[-_/]+/g, " ")}`; return !!d && d.desk.test(t) && !d.not?.test(t) && !/calculator|rates?\b|login|apply|disclosure|news|blog|privacy|\.(?:pdf|jpe?g|png)$/i.test(t); };

/** A page of someone else's department: a mortgage team when you sell to business lending. */
export const otherDesk = (buyer: string, path: string) => { const d = deskOf(buyer), t = path.replace(/[-_/]+/g, " "); return !!d?.not?.test(t) && !d.best?.test(t); };

const PHONE = /(?<![\d.-])(?:\+?1[\s.-]?)?\(?([2-9]\d{2})\)?[\s.-]{0,2}([2-9]\d{2})[\s.-]{1,2}(\d{4})(?!\d)(?:\s*(?:ext\.?|x|extension)\s*(\d{1,6}))?/gi;
/** Numbers from outside the US: "+49 (0) 7157/97-0", and "Tel. 0711 123-0" on a site whose country is known. */
const INTL = /(?<![\d+])(?:\+\s?(?!1[\s.(-]?\(?[2-9]\d{2})[2-9]\d{0,2}|00[2-9]\d{1,2}[\s./-])(?:[\s./()–-]{0,3}\d){6,13}(?!\d)/g;
const HOME = /\b(?:tel(?:e[fph]+on\w*|efoon)?|t[ée]l(?:[ée]phone)?|phone|fon|puh(?:elin)?|tlf|call(?: us)?)\b[\s.:|-]{0,4}(\(?0[1-9](?:[\s./()–-]{0,3}\d){6,10})(?!\d)/gi;
const CODES: Record<string, string> = { de: "49", at: "43", ch: "41", fr: "33", nl: "31", be: "32", se: "46", fi: "358", uk: "44", ie: "353", au: "61", nz: "64" };
const EMAIL = /[a-z0-9][a-z0-9._%+-]*@[a-z0-9.-]+\.[a-z]{2,}/gi;
const PROSE = /(\p{Lu}[\p{L}'’-]+(?: \p{Lu}\.)? \p{Lu}[\p{L}'’-]+),? (?:(?:has been |was |is )?(?:promoted to |named |appointed |as |our |the )*)((?:(?:Executive |Senior )?Vice President(?: and| &|,|\/)? ?)?Chief (?:Commercial |Business )?(?:Lending|Credit|Banking|Information|Technology|Financial|Operating|Marketing|Revenue|Risk|Human Resources) Officer)/gu;
const TOP = "(?:Executive |Senior )?(?:Vice President(?:,| and| &) )?(?:Chief (?:Commercial |Business )?[A-Z][a-z]+ Officer|President(?: (?:and|&) (?:CEO|Chief Executive Officer))?|CEO)", WHO = "(\\p{Lu}[\\p{L}'’-]+(?: \\p{Lu}\\.)? \\p{Lu}[\\p{L}-]+)";
const MOVED = [new RegExp(`${WHO}['’]s (?:Transition|Promotion|Move) to (${TOP})`, "u"), new RegExp(`\\b(?:named|appointed|promoted|welcomes?) ${WHO},?[^.]{0,90}?\\b(?:to|as|become|becomes|its new|our new) (${TOP})`, "u")];
const HALF = /^(?:[aes]?vp|(?:senior |executive |assistant |first )?vice president|commercial|business|agricultur\w*|loan|lending|credit|branch|market|regional|relationship|senior)\b[\w &/,.'’-]*$/i;
const GENERIC = /^(?:(?:tele)?phone|call(?: us)?(?: today| now)?|tel|toll[- ]free|office|direct|cell|mobile|local|email|e-mail|fax|p|t|o|m|or|and|hours|contact(?: us)?|address|main)[:.]?$/i;
const letters = (s: string) => s.toLowerCase().normalize("NFD").replace(/[^a-z]/g, "");
/** Whether an address could be this person's: their last or first name is in it. Else it's a neighbour's on the page. */
export const theirs = (name: string, email: string) => { const box = letters(email.split("@")[0]!), w = name.replace(/,? (?:Jr|Sr|II|III|IV)\.?$/, "").split(" ").map(letters).filter((x) => x.length > 2); return !!w.length && (box.includes(w.at(-1)!.slice(0, 5)) || (w.length > 1 && box.startsWith(w[0]!)) || (box.length < 4 && box[0] === w[0]![0] && box.at(-1) === w.at(-1)![0])); };
const JUNK = /\b(?:tele)?fax\b|t[ée]l[ée]copie|\bfaks\b|\bmedia\b|\bpress\b|public relations|telebank|phone bank|hotline|text (?:us|messag)|24[/-]7|debit|credit card|routing|lost|stolen|fraud|telephone banking|voice banking|account access|tele-?banking|24[- ]hour|bank by phone|automated|tdd|tty|atm|card services|p\.?o\.? box/i;

/** The page as lines, the way a person reads it, with link targets kept beside their words. */
function linesOf(html: string): string[] {
  // Some sites print their own code: "&lt;br /&gt;\r\n".
  return html.replace(/&lt;\/?[a-z][^<>]{0,80}?&gt;/gi, "\n").replace(/(?:\\r)?\\n(?![a-z])|\\r(?=\\n)/g, "\n").replace(/<(script|style|svg|nav|noscript|template)\b[\s\S]*?<\/\1[^>]*>/gi, "\n")
    .replace(/<a\b[^>]*href\s*=\s*["']\s*(mailto|tel):([^"'?]+)[^>]*>([\s\S]*?)<\/a\s*>/gi, (_, k: string, v: string, t: string) => { let x = v; try { x = decodeURIComponent(v); } catch { /* as written */ } const said = t.replace(/<[^>]+>/g, " "); return (k.toLowerCase() === "mailto" ? /@/.test(said) : /\d{4}/.test(said)) ? said : ` ${said} ${x} `; })
    .replace(/<\/?(?:b|strong|em|i|span|a|u|sup|small|font|mark)\b[^>]*>/gi, " ").replace(/<[^>]+>/g, "\n")
    .replace(/&amp;/gi, "&").replace(/&nbsp;|&#160;|&#xa0;/gi, " ").replace(/&#(?:39|8217);|&rsquo;|&apos;/gi, "’").replace(/&[lr]dquo;|&quot;|&#(?:34|822[01]);/gi, '"').replace(/&(?:ndash|mdash);|&#821[12];/gi, "-").replace(/&#(?:40);/g, "(").replace(/&[a-z]+;|&#x?[\da-f]+;/gi, " ")
    .split("\n").map((t) => t.replace(/\s+/g, " ").trim()).filter((t) => /[\p{L}\d]/u.test(t)).map(inEnglish);
}
const abroad = (t: string, code?: string) => [
  ...[...t.matchAll(INTL)].map((m) => ({ at: m.index, end: m.index + m[0].length, phone: cleanPhone(m[0]) })),
  ...(code ? [...t.matchAll(HOME)].map((m) => ({ at: m.index + m[0].length - m[1]!.length, end: m.index + m[0].length, phone: cleanPhone(`+${code} ${m[1]!.replace(/^\(?0/, "")}`) })) : []),
].filter((p): p is { at: number; end: number; phone: string } => !!p.phone);
const phonesIn = (t: string, code?: string) => { const far = abroad(t, code); return [...far, ...atHome(t).filter((p) => !far.some((f) => p.at < f.end && p.end > f.at))].sort((a, b) => a.at - b.at); };
const atHome = (t: string) => [...t.matchAll(PHONE)].map((m) => ({ at: m.index, end: m.index + m[0].length, phone: cleanPhone(m[0].replace(/\s*(?:ext\.?|x|extension)\s*\d+$/i, "")), ext: m[4] })).filter((p) => p.phone).map((p) => ({ ...p, phone: `${p.phone}${p.ext ? ` ext. ${p.ext}` : ""}` }));

/** "Founder of Mason Jars Company" on a bank's site is a customer, not someone who works there. */
function elsewhere(title: string, own: string): boolean {
  // "Chief Financial Officer - Wizville", "Head of Operations at Acme"
  const other = title.match(/(?:\b(?:[Oo]fficer|C[EFIOT]O)\)?\s*[-–|@]\s*|\b(?:[Oo]fficer|C[EFIOT]O|[Hh]ead|[Mm]anager|VP|[Dd]irector|[Ll]ead)\b[^,]*? (?:at|chez) )(\p{Lu}[\p{L}\d&.' -]{2,40})$/u)?.[1];
  if (other && !isTitle(other) && !DESKS.some((d) => d.desk.test(other)) && !/^(?:the|our) /i.test(other) && !letters(own).includes(letters(other).slice(0, 5)) && !letters(other).includes(letters(own).slice(0, 5))) return true;
  const m = title.match(/\b(founder|owner|president|ceo|chief executive officer|director|partner|principal)(,| of| at) (.+)$/i);
  if (!m) return false;
  const at = m[3]!, words = at.toLowerCase().match(/[a-z]+/g) ?? [], mine = letters(own);
  if (words.some((w) => w.length > 3 && w !== "bank" && mine.includes(w)) || (words.length > 1 && mine.includes(words.map((w) => w[0]).join(""))) || /^(?:the|our) (?:bank|company|firm|board)\b/i.test(at)) return false;
  if (/\b(?:Inc|LLC|Ltd|Co|Corp|Company|Foundation|Association|Farms?|Club|University|College)\b\.?/.test(at)) return true;
  return /founder|owner/i.test(m[1]!) && (m[2] !== "," || !isTitle(at));
}

/** A page that must say who runs the company: an Impressum, a legal notice, mentions légales. */
const LEGAL_PATH = /\b(?:impressum|imprint|legal|mentions|site notice|aviso|colofon|note legali|company details)\b/i;
/** From here on such a page is about somebody else: the host, the web agency, the photographers, the courts. */
const NOT_THEM = /^(?:h[ée]berg|le site est h[ée]berg|hosting|hosted|website.?(?:development|design)|site r[ée]alis|umsetzung|realisi|konzept|design\b|photo|bildnachweis|online dispute|dispute|consumer|streit|verbraucher|aufsichtsbeh|supervisory auth|data protection|datenschutz)/i;
const RUNS = /^(?:.{0,40}?\b)?(managing directors?|represented by|vertreten durch|vertretungsberechtigt\w*|ceos?|chief executive officers?|business executives?|(?:management|executive) board|board of management|vorstand|direct(?:eur|rice) de (?:la )?publication|owner|inhaber(?:in)?)\b([^:]{0,40}?)(?::| est | ist |$)\s*(.*)$/i;
const cleanName = (s: string) => niceName(s.replace(/\([^)]*\)/g, " ").replace(/\b(?:Prof\.|Dr\.?-Ing\.|Dr\.|Dipl\.-[\p{L}.-]+|Mag\.|Ing\.|h\. ?c\.|MBA|M\.|Mme|Monsieur|Madame|Herr|Frau|Mr\.?|Mrs\.?|Ms\.?)(?=\s)/gu, " ").replace(/^[\s:,.-]+|[\s:,.*-]+$/g, "").replace(/\s+/g, " "));
/** "Managing Directors: Max Muster, Erika Beispiel", on one line or with a name on each line below. */
function bosses(bits: string[]): Person[] {
  const out: Person[] = [];
  bits.forEach((t, i) => {
    const m = t.length < 260 ? t.match(RUNS) : null;
    // Under a name it is that person's title, not a heading over the next ones.
    if (!m || m[2]!.includes(")") || (!m[3] && !/:$/.test(t) && (/^(?:ceo|chief executive officer|managing director|owner)$/i.test(m[1]!) || isName(bits[i - 1] ?? "")))) return;
    const word = m[1]!.toLowerCase(), title = /^ceo|^chief/.test(word) ? "CEO" : /publication/.test(word) ? "Director of Publication" : /board|vorstand/.test(word) ? "Member of the Executive Board" : /owner|inhaber/.test(word) ? "Owner" : "Managing Director";
    const take = (s: string) => { let n = 0; for (const x of s.split(/[,;/]| und | and | et | & | y /)) { const name = cleanName(x), said = x.match(/\(([^)]{2,60})\)/)?.[1]; if (!isName(name)) { if (n) break; continue; } n++; if (!out.some((p) => p.name === name)) out.push({ name, title: said && isTitle(said) ? said : title }); } return n; };
    if (m[3]) { take(m[3]); return; }
    for (let k = i + 1; k < bits.length && k < i + 9; k++) if (bits[k]!.length > 90 || RUNS.test(bits[k]!.replace(/\([^)]*\)/g, "")) || !take(bits[k]!)) break;
  });
  return out;
}

/** What a page tells search engines about its people and its phone lines. */
function marked(html: string): { people: Person[]; lines: Line[] } {
  const people: Person[] = [], lines: Line[] = [], str = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");
  const walk = (v: unknown, deep = 0): void => {
    if (deep > 9 || !v || typeof v !== "object") return;
    if (Array.isArray(v)) { v.slice(0, 200).forEach((x) => walk(x, deep + 1)); return; }
    const o = v as Record<string, unknown>, type = [o["@type"]].flat().map(str).join(" "), phone = cleanPhone(str(o.telephone)), email = str(o.email).replace(/^mailto:/i, "").toLowerCase();
    if (/\bPerson\b/.test(type)) { const name = niceName(str(o.name)), title = inEnglish(str([o.jobTitle].flat()[0])); if (isName(name) && isTitle(title)) people.push({ name, title, ...(phone ? { phone } : {}), ...(email && theirs(name, email) ? { email } : {}) }); }
    else if (/Organization|Corporation|Business|ContactPoint|Store|Bank|Service/.test(type) && (phone || email)) { const label = str([o.contactType].flat()[0]) || "main"; if (phone) lines.push({ label, phone }); if (/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(email)) lines.push({ label: `${label} ${email.split("@")[0]}`, email }); }
    // Whoever wrote or reviewed an article is often from outside.
    for (const [k, x] of Object.entries(o)) if (!/^(?:author|review|creator|contributor|performer|actor|publisher|provider|customer)/i.test(k)) walk(x, deep + 1);
  };
  for (const [, body] of html.matchAll(/<script\b[^>]*ld\+json[^>]*>([\s\S]*?)<\/script\s*>/gi)) try { walk(JSON.parse(body!)); } catch { /* badly written */ }
  return { people, lines };
}

/** Everyone named with a job title, and every department line, on one page. */
export function readContacts(html: string, domain: string, team?: string, roster = false, legal = false): { people: Person[]; lines: Line[]; junk: string[] } {
  // Only a licensed lender has an NMLS number, so a name above one is a lender even when the page gives no title.
  let bits: string[] = [];
  const licensed = new Set<number>(), code = CODES[domain.split(".").at(-1)!.toLowerCase()];
  for (const t of linesOf(html)) { const n = t.match(/^nmls\W*(?:id|number)?\W*\d*\W*/i)?.[0]; if (n === undefined) { bits.push(t); continue; } licensed.add(bits.length - 1); if (t.length > n.length + 2) bits.push(t.slice(n.length)); }
  if (legal) { const end = bits.findIndex((t, i) => i > 5 && NOT_THEM.test(t)); if (end > 0) bits = bits.slice(0, end); }
  const people: Person[] = [], lines: Line[] = [], junk: string[] = [], label1 = (d: string) => rootDomain(d)?.split(".")[0], own = label1(domain);
  // Some use a second domain for mail: acmeco.net beside acme.bank.
  const ours = (e: string) => { const l = label1(e.split("@")[1]!) ?? ""; return l === own || (l.length > 2 && !!own && own.length > 2 && (l.startsWith(own) || own.startsWith(l))); };
  const every = (t: string) => [...t.matchAll(EMAIL)].map((m) => m[0].toLowerCase()), mails = (t: string) => every(t).filter(ours);
  // "Contact your local business lender" over a list of names.
  roster ||= !!team && bits.some((t) => t.length < 70 && /\b(?:contact|meet|your|our)\b.*\b(?:lenders?|loan officers?|bankers?|relationship managers?)\b/i.test(t));
  // A line in quotation marks above a name is praise, nearly always from a customer. Their boss is no use here.
  const praise = (i: number, title: string) => isQuote(bits[i - 1]) && !(own && letters(title).includes(letters(own)));
  // "Loan Officer", then "Cody Hanneman", then his number: the job comes first, as on every card of that page.
  const above = (i: number) => { const b = bits[i - 1] ?? "", next = bits.slice(i + 1, i + 3).join(" "); return b.length < 60 && isTitle(b) && !isName(bits[i - 2] ?? "") && !/[.?!:]$|\b(?:our|meet|your|contact|find)\b/i.test(b) && (licensed.has(i) || phonesIn(next).length > 0 || every(next).length > 0) ? b : ""; };
  let who: Person | undefined, left = 0;
  if (legal) people.push(...bosses(bits));
  // "David Emerson, Ph.D.", "Dr.-Ing. Stephan Mayer"
  bits.forEach((t, i) => { const plain = t.replace(/^(?:(?:Prof|Dr|Dipl|Mag|Ing)\.[- ]?(?:(?:rer|pol|nat|oec|publ|jur|phil|techn|h|c|Ing|Kfm|Wirt|Betriebsw)\.[- ]?)*)+(?=\p{Lu})/u, "").replace(/(?:,? (?:Ph\.? ?D\.?|M\.?B\.?A\.?|CPA|J\.?D\.?|CFA|Ed\.? ?D\.?|M\.?D\.?|CTP|SHRM-S?CP))+$/, ""); if (plain !== t && isName(plain)) bits[i] = plain; });
  bits.forEach((t, i) => {
    // "Jane Doe, VP", "Jane Doe- VP", "Jane Doe Vice President".
    const ways = [t.match(/^(.{4,44}?)(?:\s?, |\s?[-–|] )(.{2,90}?)(?=$|\s*(?:\(?\d{3}\)?[\s.-]|\S+@|nmls))/i), t.match(/^(.{4,44}?) ((?:chief|senior|executive|assistant|first|regional|vice|president|[aes]?vp|c[efolit]o|director|founder|commercial|business|loan|lending|credit) ?.{0,80}?)(?=$|\s*(?:\(?\d{3}\)?[\s.-]|\S+@|nmls))/i), t.match(/^(.{4,44}?) \(([^)]{2,80})\)[,.]?$/)], m = ways.find((x) => x && isName(x[1]!) && isTitle(x[2]!));
    // A title is often broken over lines: "VP/Commercial", then "Loan Officer".
    const under = () => { const l: string[] = []; for (let k = i + 1; k < bits.length && l.length < 3; k++) { const b = bits[k]!.replace(/^[,–-]\s*/, "").replace(/\s*\bnmls.*$/i, ""); if (b.length > 80 || isName(b) || /\d{3}|@/.test(b) || !(isTitle(b) || HALF.test(b))) break; l.push(b); } const s = l.join(l[0] && /(?:[/&,-]|\band)$/i.test(l[0]) ? " " : ", "); return isTitle(s) || l.some(isTitle) ? s.replace(/^((?:[aes]?vp|(?:\w+ )?vice president)\/\w+), (loan|lending|banking)/i, "$1 $2") : ""; };
    const got = m ? { name: m[1]!, title: m[2]!.replace(/^[A-Z]\w+: /, "") }
      : isName(t) ? (under() ? { name: t, title: under() }
        : above(i) ? { name: t, title: above(i) }
        : team && /\p{Ll}/u.test(t) && (licensed.has(i) || (roster && [1, 2, 3, 4, 5].some((k) => bits[i + k] && !bits.slice(i + 1, i + k + 1).some(isName) && mails(bits[i + k]!).some((e) => theirs(t, e))))) ? { name: t, title: team } : undefined) : undefined;
    if (got && praise(i, got.title)) { who = undefined; return; }
    // "Dana Fields, Chief Lending Officer, said": their own news, for the top job only.
    if (!got && t.length > 60 && !/\b(?:former|retire[ds]?|retiring|retirement|late|passed away|succeeds?)\b/i.test(t)) for (const x of t.matchAll(PROSE)) if (isName(x[1]!) && !people.some((p) => p.name === x[1])) people.push({ name: x[1]!, title: x[2]!.trim() });
    // "The board has named Tina Call President & CEO", "Paul Pick's Transition to Chief Lending Officer".
    if (!got) for (const re of MOVED) { const x = t.match(re); if (x && isName(x[1]!) && !people.some((p) => p.name === x[1])) people.push({ name: x[1]!, title: x[2]!.trim() }); }
    if (got) got.name = niceName(got.name); // KIRK TANNER
    if (got) got.title = got.title.replace(/^[A-Z]\w+: /, "").replace(/^(?:CPA|MBA|PhD|Ph\.D\.|JD|CFA)\s*[•|,]\s*/, "").replace(/ (?:weighs|says|said|shares|talks|discuss\w*|explains?|speaks|joins|answers) .*$/, "").replace(/\s*\b(?:learn|read|view|see) (?:more|bio|profile)\b.*$/i, "").replace(/[\s,;/&-]+$/, "");
    if (got) { who = people.find((p) => p.name === got.name); if (!who) people.push(who = got); left = 9; }
    // Another name without a title, or a new heading far below: what follows isn't theirs.
    else if (isName(t) || /^(?:call|e-?mail|contact|phone|reach|visit|write|find)(?:\s+(?:to )?(?:us|our)\b|$)/i.test(t) || --left <= 0) who = undefined;
    if (legal) who = undefined; // the number under the boss's name is the company's
    const ph = phonesIn(t, code), em = mails(t);
    if (who) {
      const good = ph.find((p) => !/\bfax\b[^\d]*$/i.test(t.slice(0, p.at)) && !(/\bfax\b/i.test(bits[i - 1] ?? "") && !phonesIn(bits[i - 1]!).length));
      if (good && !who.phone) who.phone = good.phone;
      const mine = who, hers = every(t).find((e) => theirs(mine.name, e)); if (hers && !who.email) who.email = hers;
      return;
    }
    let from = 0;
    for (const p of ph) {
      let label = t.slice(from, p.at).replace(/[^\p{L}\d&/ '’-]+/gu, " ").replace(/\b(?:call|phone|at|tel|us|please|or)\b:?/gi, " ").replace(/\s+/g, " ").trim();
      from = p.end;
      for (let k = i - 1; label.length < 3 && k >= 0 && k >= i - 3; k--) { const b = bits[k]!; if (phonesIn(b).length) break; if (/\bfax\b/i.test(b)) { label = "fax"; break; } if (!GENERIC.test(b) && !/\d{3}/.test(b)) label = b; }
      // "Contact our Commercial Lending Department", then an office and its number. Or "Lost or stolen card?", then a number.
      const above = bits[i - 1] ?? "";
      if (above.length < 120 && /\b(?:contact|call)\b.*\b(?:department|team|division)\b/i.test(above)) label = `${above} ${label}`;
      if ((above.length < 60 && /\b(?:lost|stolen)\b.*\?$/i.test(above)) || JUNK.test(label) || /\b(?:direct|cell|mobile)$/i.test(t.slice(0, p.at).replace(/\W+$/, ""))) junk.push(p.phone); else lines.push({ label: label.slice(-90), phone: p.phone });
    }
    for (const e of em) lines.push({ label: `${(bits[i - 1] ?? "").slice(-60)} ${t.slice(0, 60)} ${e.split("@")[0]!.replace(/[._-]+/g, " ")}`, email: e });
  });
  const said = marked(html);
  for (const p of said.people) { const had = people.find((x) => x.name === p.name); if (had) { had.phone ??= p.phone; had.email ??= p.email; } else people.push(p); }
  for (const l of said.lines) if (l.email ? ours(l.email) : !JUNK.test(l.label)) lines.push(l);
  return { people: people.filter((p) => !elsewhere(p.title, own ?? "")), lines, junk };
}

const SENIOR: [RegExp, number][] = [[/\bexecutive vice|\bevp\b/i, 30], [/\bsenior vice|\bsvp\b|\bhead of\b|\bsenior (?:commercial )?(?:lending|loan|credit)/i, 24], [/\bdirector\b|\bmanager\b|\bteam lead/i, 20], [/\bvice president\b|\bvp\b/i, 10], [/\bofficer\b/i, 6]];
/** How well a job title fits the buyer. 0: not someone to write to about this. */
export function jobFit(title: string, buyer: string): number {
  title = title.replace(/[\s,/&]+$/, "");
  const t = title.toLowerCase().replace(/&/g, "and"), b = buyer.toLowerCase().replace(/&/g, "and").trim(), d = deskOf(buyer), rank = SENIOR.find(([re]) => re.test(title))?.[1] ?? 0;
  if (/\bformer(?:ly)?\b|\bretired\b|\bemerit\w+|\bboard member\b|\bmember of the board\b/i.test(title)) return 0;
  if (b && t.includes(b)) return 110;
  if (d && new RegExp(`\\bchief [\\w& ]*?${d.desk.source}`, "i").test(title) && !d.not?.test(title)) return (/\bchief credit\b/i.test(title) && !d.best?.test(title) ? 84 : 92) + (d.best?.test(title) ? 6 : 0); // whoever runs the lending comes before whoever approves it
  if (/\b(?:assistant|asst|associate|trainee|intern)\b(?! vice)/i.test(title) && !/vice president/i.test(title)) return d?.desk.test(title) && !d.not?.test(title) ? 45 : 0;
  if (d?.desk.test(title)) return d.not?.test(title) && !d.best?.test(title) ? 0 : 50 + rank + (d.best?.test(title) ? (/\bag(?:ri\w*)?\b/i.test(title) && !/commercial|business|sba/i.test(title) ? 2 : 8) : 0);
  // At a small company the person in charge is a fair one to ask for; a senior stranger in another department isn't.
  if (/^(?:(?:founder|owner|president|chief executive officer|ceo|chair(?:man|woman|person)?(?: of the board)?|director|co-?founder|managing|group|and)[\s,&/]*)+$/i.test(title.replace(/&amp;/g, "&")) === false) return 0; // "CEO, Another Company" is a board member
  return /\bchief executive|\bceo\b|\bmanaging director\b|\bowner\b|\bfounder\b|(?<!vice[ -])\bpresident\b/i.test(title) && !/\b(?:market|regional|city|area|division|county)\b/i.test(title) ? (/\b(?:founder|owner|ceo|president|chief executive)\b/i.test(buyer) ? 95 : 20) : 0;
}

/** When nobody in the department is named: someone senior who can pass you on. Lower is weaker. */
const standIn = (title: string) => (/^member of the executive board$/i.test(title) ? 12 : /^director of publication$/i.test(title) ? 6 : /\b(?:mortgage|human resources|marketing|audit|compliance|teller|board|insurance|wealth|trust officer|former|retired|emerit\w+)\b/i.test(title) ? 0 : /\bchief operating|\bcoo\b/i.test(title) ? 16 : /\bchief financial|\bcfo\b/i.test(title) ? 14 : /\b(?:regional|market|branch|city|area|community|division) (?:bank )?(?:president|manager)/i.test(title) ? 13 : /\bexecutive vice|\bevp\b|\bchief\b/i.test(title) ? 12 : /\bsenior vice|\bsvp\b/i.test(title) ? 10 : /\bvice president|\bvp\b|\bmanager\b/i.test(title) ? 6 : 0);

const WAYS: [string, (f: string, l: string) => string][] = [["first.last", (f, l) => `${f}.${l}`], ["flast", (f, l) => f[0] + l], ["firstlast", (f, l) => f + l], ["first_last", (f, l) => `${f}_${l}`], ["firstl", (f, l) => f + l[0]], ["f.last", (f, l) => `${f[0]}.${l}`], ["last", (_, l) => l], ["first", (f) => f], ["lastf", (f, l) => l + f[0]]];
const split = (name: string) => { const w = name.replace(/["“(][^"”)]*["”)]/g, " ").replace(/,? (?:Jr|Sr|II|III|IV)\.?$/, "").replace(/^(?:Dr|Mr|Mrs|Ms)\.? /, "").toLowerCase().split(/\s+/).map((x) => x.replace(/[^a-z]/g, "")).filter((x) => x.length > 1); return w.length > 1 ? [w[0]!, w.at(-1)!] as const : undefined; };
/** How a company writes its people's addresses, like "first.last@acme.com": when at least two colleagues' addresses agree, or one that can only be read one way. */
export function emailStyle(staff: { name: string; email?: string }[], loose: string[] = []): string | undefined {
  const known = staff.flatMap((p) => { const n = split(p.name); return p.email && n ? [{ n, box: p.email.split("@")[0]!, host: p.email.split("@")[1]! }] : []; });
  // Nobody's name beside them, but steven.garrish@ says it by itself.
  if (!known.length) { const said = loose.filter((e) => /^[a-z]{3,}\.[a-z]{3,}@/.test(e) && !NEVER.test(e.replace(/\./g, " ")) && !deskName(e) && !/\b(?:service|care|branch|bank|customer|member|office|team|center|store|orders?|main|north|south|east|west)\b/.test(e.split("@")[0]!.replace(/\./g, " "))); return said.length && loose.every((e) => said.includes(e) || !!deskName(e) || FRONT.test(e.split("@")[0]!)) ? `first.last@${said[0]!.split("@")[1]}` : undefined; }
  const best = WAYS.map(([way, f]) => ({ way, f, hits: known.filter((k) => f(...k.n) === k.box).length })).sort((a, b) => b.hits - a.hits)[0]!;
  // One colleague is enough when their address can only be read one way.
  const sure = best.hits >= 2 ? best.hits >= known.length * 0.8 : known.length === 1 && best.hits === 1 && WAYS.filter(([, f]) => f(...known[0]!.n) === known[0]!.box).length === 1;
  return sure ? `${best.way}@${known.find((k) => best.f(...k.n) === k.box)!.host}` : undefined;
}
/** This person's address, written the way their colleagues' are. Not confirmed by anybody, and always shown as such. */
export function emailIn(style: string, name: string): string | undefined {
  const [way, host] = style.split("@"), f = WAYS.find(([w]) => w === way)?.[1], me = split(name);
  return f && me && host ? `${f(...me)}@${host}` : undefined;
}

/** Inboxes that would only annoy: they are for applicants, reporters, lawyers or machines. */
export const NEVER = /^(?:hr|human.?resources?|careers?|jobs?|recruit\w*|talent|resumes?|privacy|dpo|gdpr|datenschutz|bewerbung|karriere|recrutement|personal(?!.)|legal|abuse|fraud|e?crime|phishing|security|spam|web.?master|post.?master|no.?reply|do.?not.?reply|noc|unsubscribe|donotsell|ada|accessibility|public.?safety|police|emergency|title.?ix|registrar|alumni|library)\b/i;
const FRONT = /^(?:info|information|inquir\w*|contact|contactus|hello|hi|office|general|admin|service|mail|mybank|bank|customer.?(?:service|care|support)\w*|ask\w*|team|welcome|reception|frontdesk|kontakt|kontakte?r|hallo|hej|hei|hola|ciao|bonjour|contacto|contatti|post|posta|postmottak|zentrale|enquir\w*|customer.?relations)$/i;
/** Whose a printed address is, judged by the address alone. */
export function deskName(email: string): string {
  const box = email.split("@")[0]!, own = box.replace(/[._-]+/g, " ").trim(), d = [["private bank", "Private banking"], ["insur", "Insurance"], ["mortg|homeloan", "Mortgage"], ["investor|^ir$", "Investor"], ["wealth|\\btrust\\b|invest", "Wealth"], ["admission|^admit", "Admissions"], ["cash|treasury", "Cash management"], ["deposit|account", "Accounts"], ["^(?:presse?|media|news|pr)\\b", "Press"], ["^(?:tech )?support|help", "Support"]].find(([re]) => new RegExp(re!, "i").test(own.replace("privatebanking", "private banking")));
  return d ? `${d[1]} team` : DESKS.find((x) => x.job.test(own))?.label.concat(" team") ?? "";
}

/** The best person, number and address for this buyer across a company's pages. */
export function reachFor(pages: Page[], domain: string, buyer: string, main?: string): Reach {
  const d = deskOf(buyer), use = pages.filter((p) => p.html), legal = (p: Page) => LEGAL_PATH.test(p.path.replace(/[-_/]+/g, " "));
  const read = use.map((p) => readContacts(p.html, domain, p.path && d?.best && d.best.test(p.path.replace(/[-_/]+/g, " ")) ? "Commercial lending team" : p.path && d && deskLink(buyer, "", p.path) ? `${d.label} team` : undefined, /\b(?:officers?|lenders?|bankers?|team|staff)\b/i.test(p.path.replace(/[-_/]+/g, " ")), legal(p))), legals = new Map(read.flatMap((r, i) => (legal(use[i]!) ? r.people.map((p) => [p.name, p.title] as const) : []))), all = new Map<string, Person>();
  // From another department's page only the head of yours counts: a chief lending officer is often listed with the mortgage team.
  read.forEach((r, i) => { if (otherDesk(buyer, use[i]!.path)) { r.people = r.people.filter((p) => jobFit(p.title, buyer) > 90); r.lines = []; } });
  // Numbers and addresses in the news are often a reporter's contact, or another company's.
  read.forEach((r, i) => { if (/\b(?:news\w*|press|blog|articles?|posts?)\b/i.test(use[i]!.path.replace(/[-_/]+/g, " "))) r.lines = []; });
  const lines = read.flatMap((r) => r.lines), tally = (l: string[]) => l.reduce((m, p) => m.set(p, (m.get(p) ?? 0) + 1), new Map<string, number>());
  const said = tally(lines.flatMap((l) => l.phone ?? [])), bad = tally(read.flatMap((r) => r.junk)), junk = { has: (p: string) => (bad.get(p) ?? 0) > (said.get(p) ?? 0) };
  for (const p of read.flatMap((r) => r.people)) { const had = all.get(p.name); all.set(p.name, had ? { ...(jobFit(p.title, buyer) > jobFit(had.title, buyer) ? p : had), phone: had.phone ?? p.phone, email: had.email ?? p.email } : { ...p }); }
  // The legal page is the one that has to be up to date: "CEO" elsewhere, "Chairperson" there.
  for (const [name, title] of legals) { const p = all.get(name); if (p && !/^(?:Managing Director|Director of Publication|Member of)/.test(title)) p.title = title; }
  // "Ruth, founder, 1945" is the company's history, not someone who picks up the phone.
  for (const p of all.values()) if (/^(?:our |the )?(?:co-?)?founders?\W*$/i.test(p.title) && use.some((g) => { const t = g.html.replace(/<[^>]+>/g, " "); for (let k = t.indexOf(p.name); k >= 0; k = t.indexOf(p.name, k + 1)) if (/\b1[89]\d\d\b/.test(t.slice(Math.max(0, k - 400), k + 400))) return true; return false; })) all.delete(p.name);
  // A number printed beside many people is the switchboard, not a direct line.
  const seen = new Map<string, number>(); for (const p of all.values()) if (p.phone) seen.set(p.phone, (seen.get(p.phone) ?? 0) + 1);
  const contact = [...all.values()].map((p) => ({ p, fit: jobFit(p.title, buyer) })).filter((x) => x.fit >= 20)
    // Somebody in the department you can really reach comes before their boss you can't.
    .map(({ p, fit }) => ({ p, f: fit + (fit < 50 ? 1 : 5) * ((p.phone && seen.get(p.phone)! < 3 ? 2 : 0) + (p.email ? 2 : 0)) })).sort((a, b) => b.f - a.f)[0]?.p
    ?? [...all.values()].map((p) => ({ p, f: standIn(p.title) })).filter((x) => x.f).sort((a, b) => b.f - a.f)[0]?.p;
  const stand_in = contact && buyer && jobFit(contact.title, buyer) < 45 ? `Their site doesn't name ${/^[aeiou]/i.test(buyer) ? "an" : "a"} ${buyer}. ${contact.name} can point you to the right person.` : undefined;
  const desk = (k: "phone" | "email") => { const fits = !d ? [] : lines.filter((l) => l[k] && !(l.email && NEVER.test(l.email.split("@")[0]!.replace(/[._-]+/g, " "))) && !(l.phone && (junk.has(l.phone) || seen.has(l.phone))) && d.desk.test(l.label) && !d.not?.test(l.label) && !(l.email && DESKS.some((x) => x !== d && x.job.test(l.email!.split("@")[0]!.replace(/[._-]+/g, " "))))); return fits.find((l) => d!.best?.test(l.label)) ?? fits[0]; };
  // matt.zonno@ on the page of Matthew Zonno.
  const last = contact?.name.replace(/,? (?:Jr|Sr|II|III|IV)\.?$/, "").split(" ").at(-1)!.toLowerCase().replace(/[^a-z]/g, "") ?? "";
  if (contact && !contact.email && last.length > 3) contact.email = lines.find((l) => l.email?.split("@")[0]!.replace(/[^a-z]/g, "").endsWith(last))?.email;
  // An address like lending@ says whose it is by itself.
  const direct = contact?.phone && seen.get(contact.phone)! < 3 && (said.get(contact.phone) ?? 0) < 4 && !(/^\(8(?:00|33|44|55|66|77|88)\)/.test(contact.phone) && !/ext/.test(contact.phone)) ? contact.phone : undefined, dl = desk("phone"), de = lines.find((l) => l.email && !!d?.desk.test(l.email.split("@")[0]!) && !d.not?.test(l.email.split("@")[0]!)) ?? desk("email");
  // The number printed most is the main one. Never a lost-card or phone-banking line, never one person's desk.
  const often = new Map<string, number>();
  read.forEach((r, i) => { for (const p of new Set(r.lines.flatMap((l) => l.phone ?? []))) if (!junk.has(p) && !(seen.has(p) && (said.get(p) ?? 0) < 3)) often.set(p, (often.get(p) ?? 0) + (!use[i]!.path ? 3 : legal(use[i]!) ? 6 : /contact|kontakt/i.test(use[i]!.path) ? 4 : 2) + (r.lines.some((l) => l.phone === p && /\b(?:main|customer|general|call|corporate|contact|administrative|headquarters)\b/i.test(l.label)) ? 1 : 0) + (/^\(8(?:00|33|44|55|66|77|88)\)/.test(p) ? 1 : 0)); });
  const front = [...often].sort((a, b) => b[1] - a[1])[0]?.[0] ?? (main && !junk.has(main) && !seen.has(main) ? main : undefined) ?? [...seen].find(([, n]) => n > 2)?.[0], info = lines.find((l) => l.email && FRONT.test(l.email.split("@")[0]!))?.email;
  // Nobody better: a colleague, then another department. Each says whose it is.
  // Toll-free, or printed again elsewhere without a name: that is the company's number, whoever it stands next to.
  const shared = (p: string) => seen.get(p)! > 2 || (/^\(8(?:00|33|44|55|66|77|88)\)/.test(p) && !/ext/.test(p)) || (said.get(p) ?? 0) > 1;
  const mates = [...all.values()].map((p) => (p.phone && shared(p.phone) ? { ...p, phone: undefined } : p)).filter((p) => p.name !== contact?.name && (p.phone || p.email)).map((p) => ({ p, f: Math.max(jobFit(p.title, buyer), standIn(p.title)) })).filter((x) => x.f > 0).sort((x, y) => y.f - x.f), ok = (x: { p: Person }) => !/\b(?:human resources|marketing|audit|teller)\b/i.test(x.p.title), near = (k: "phone" | "email") => mates.find((x) => x.p[k] && jobFit(x.p.title, buyer) >= 50)?.p, mate = (k: "phone" | "email") => mates.find((x) => x.p[k] && x.f >= 10 && ok(x))?.p, of = (p: Person) => `${p.name}, ${p.title}`;
  const spare = lines.flatMap((l) => (l.email && !NEVER.test(l.email.split("@")[0]!.replace(/[._-]+/g, " ")) && deskName(l.email) ? [l.email] : [])), else_ = spare.find((e) => !/^(?:Press|Investor|Support)/.test(deskName(e))) ?? spare[0];
  // A person first, always: their own, then a colleague's in the same department, then the department, then somebody senior. The switchboard and the shared inbox come last.
  const [np, ne, mp, me] = [near("phone"), near("email"), mate("phone"), mate("email") ?? mates.find((x) => x.p.email && ok(x))?.p];
  const phone = direct ? [direct, contact!.name] : np ? [np.phone!, of(np)] : dl && dl.phone !== front ? [dl.phone!, `${d!.label} team`] : mp ? [mp.phone!, of(mp)] : front ? [front, "Main line"] : [];
  const email = contact?.email ? [contact.email, contact.name] : ne ? [ne.email!, of(ne)] : de ? [de.email!, `${d!.label} team`] : me ? [me.email!, of(me)] : info ? [info, "Shared inbox"] : else_ ? [else_, deskName(else_)] : [];
  const others = mates.slice(0, 5).map(({ p }) => `${p.name}, ${p.title}: ${[p.phone, p.email].filter(Boolean).join(", ")}`);
  const style = emailStyle([...all.values()], [...new Set(lines.flatMap((l) => l.email ?? []))].filter((e, _, l) => l.length > 1 || !e)), likely = contact && !contact.email && style ? emailIn(style, contact.name) : undefined;
  return { ...(contact ? { contact } : {}), ...(likely ? { likely } : {}), ...(style ? { style } : {}), ...(front && phone[0] !== front ? { main: front } : {}), ...(stand_in ? { stand_in } : {}), ...(phone[0] ? { phone: phone[0], phone_for: phone[1] } : {}), ...(email[0] ? { email: email[0], email_for: email[1] } : {}), ...(others.length ? { others } : {}) };
}
