/** Names with job titles from a company's own team page. Strict on purpose: a missed person is better than a wrong one. */
const NAME = /^(?:(?:Dr|Mr|Mrs|Ms)\.? )?(?:\p{Lu}\. )?\p{Lu}[\p{L}'’-]+(?: (?:\p{Lu}\.?|["“(]\p{L}+(?: \p{L}+)?["”)]))?(?: \p{Lu}[\p{L}'’-]+){1,2}(?:,? (?:Jr|Sr|II|III|IV)\.?)?$/u;
const TITLE = /\b(?:chief [a-z& ]+ officer|c[efiorlt]o|president|founder|owner|partner|principal|[ase]?vp|director|head of|manager|lender|officer|controller|chair(?:man|woman|person)?)\b/i;
const NOT_NAME = /\b(?:bank|team|board|directors?|officers?|management|leadership|about|contact|our|meet|loans?|lending|banking|services?|president|manager|vice|senior|chief|street|avenue|suite|read|more|learn|view|bio|online|personal|business|commercial|mortgage|careers?|privacy|policy|branch|savings|checking|credit|financial|executive|customer|community|north|south|east|west|new|national|locations?|message|lenders?|atm|hours|insurance|investments?|wealth|debit|cards?|accounts?|support|center|housing|member|fdic|student|rates?|apply|login|holiday|out|federal|trust|estate|agricultural|treasury|merchant|deposit|capture|wire|routing|reorder|order|checks?|search|collateral|investor|relations|alternative|solutions|unit|links|report|collections|physical|corporate|address|main|city|started|today|named|names|announces?|announced|appoints?|appointed|promotes?|promoted|welcomes?|joins|introducing|next|up|playbook|handbook|guides?|stories|products?|brands?|company|companies|group|foundation|university|college|press|releases?|annual|awards?|your|you|why|how|what|who|where|when|the|and|with|for|all|now|is|are|its|has|will be|offices?|departments?|admissions?|associate|assistant|finance|operations|marketing|academic|faculty|school|program|project|public|safety|human|resources|cloud|azure|microsoft|google|ibm|amazon|oracle|salesforce|software|technology|security|data|platform|systems?|registered|certified|skills?|nice|professional|partner|strategy|sales|engineering|development|research|dedicated|coordinators?|specialists?|analysts?|engineers?|representatives?|consultants?|supervisors?|technicians?|committee|frequently|asked|questions?|adsense|gmbh|aktiengesellschaft|amtsgericht|handelsgericht|registergericht|umsatzsteuer|deutschland|germany|france|norway|sweden|c[a-z]{1,4}io)\b|^(?:explore|discover|introduc\w+|watch|see|shop|join|email|log|call|visit|click|get|find|schedule|request|download|open)\b/i;
const RANK = [/\bchief executive|\bceo\b/i, /\bfounder|\bowner/i, /(?<!vice )(?<!vice-)\bpresident\b/i, /\bchief (?:lending|credit|operating|revenue|information|technology|financial)|\bc[lorfit]o\b/i, /\bchief/i, /\bhead of|\bdirector\b/i, /\bvice[ -]president|\bvp\b/i];
export const rankOf = (title: string) => { const i = RANK.findIndex((r) => r.test(title)); return i < 0 ? RANK.length : i; };

/** Job titles in other languages, in English. */
const ABROAD: [RegExp, string][] = [
  [/\b(?:Sprecher(?:in)? der Geschäftsführung|Vorstandsvorsitzende[rn]?|Vorsitzende[rn]? (?:des Vorstand(?:e?s)?|der Geschäftsführung)|Président(?:e)?[- ]directeur(?:rice)?[- ]général(?:e)?|PDG|Direct(?:eur|rice) général(?:e)?|Administrerende direktør|Adm\. direktør|Konsernsjef|Koncernchef|Verkställande direktör|Toimitusjohtaja|Consejer[oa] delegad[oa]|Amministrat(?:ore|rice) delegat[oa])(?![\p{L}])/giu, "CEO"],
  [/\b(?:Geschäftsführer(?:in|innen)?|Geschäftsführende[rn]? Gesellschafter(?:in)?|Daglig leder|Algemeen directeur|Gérant(?:e)?)(?![\p{L}])/giu, "Managing Director"],
  [/\b(?:Vertriebsleiter(?:in)?|Leit(?:er|erin|ung) Vertrieb|Direct(?:eur|rice) commercial(?:e)?|Salgssjef|Försäljningschef)(?![\p{L}])/giu, "Head of Sales"],
  [/\b(?:Einkaufsleiter(?:in)?|Leit(?:er|erin|ung) Einkauf|Direct(?:eur|rice) (?:des )?achats|Innkjøpssjef|Inköpschef)(?![\p{L}])/giu, "Head of Purchasing"],
  [/\b(?:Marketingleiter(?:in)?|Leit(?:er|erin|ung) Marketing|Direct(?:eur|rice) (?:du )?marketing|Markedssjef|Marknadschef)(?![\p{L}])/giu, "Head of Marketing"],
  [/\b(?:Betriebsleiter(?:in)?|Produktionsleiter(?:in)?|Leit(?:er|erin|ung) Produktion|Direct(?:eur|rice) (?:des )?opérations|Driftssjef|Driftschef)(?![\p{L}])/giu, "Head of Operations"],
  [/\b(?:IT-Leiter(?:in)?|Leit(?:er|erin|ung) IT|Direct(?:eur|rice) informatique|DSI|IT-sjef|IT-chef)(?![\p{L}])/giu, "Head of IT"],
  [/\b(?:Personalleiter(?:in)?|Leit(?:er|erin|ung) Personal|DRH|Direct(?:eur|rice) des ressources humaines|HR-sjef|HR-chef)(?![\p{L}])/giu, "Head of Human Resources"],
  [/\b(?:Direct(?:eur|rice) (?:administrati(?:f|ve) et )?financi(?:er|ère)|DAF|Økonomisjef|Ekonomichef)(?![\p{L}])/giu, "Finance Director"],
];
export const inEnglish = (t: string) => (t.length > 120 ? t : ABROAD.reduce((s, [re, en]) => s.replace(re, en), t));

export const isName = (t: string) => t.length < 45 && NAME.test(t) && !NOT_NAME.test(t) && !/\b(?:C[EFIOT]O|[SEA]?VP)\b/.test(t), isTitle = (t: string) => t.length < 90 && !/^\d|\?$|^(?:what|how|why|when|where|who|which|is|are|can|do|does)\b/i.test(t) && TITLE.test(t) && !/[.!?] \S/.test(t.replace(/\b(?:Sr|Jr|Asst)\. /g, ""));

/** A long line in quotation marks. The name under one is nearly always a happy customer's. */
export const isQuote = (t = "") => t.length > 40 && /^["“”']|["”“]\W*$/.test(t);

export function peopleFrom(html: string): { name: string; title: string }[] {
  const bits = html.replace(/<(script|style|svg|nav|footer)\b[\s\S]*?<\/\1[^>]*>/gi, "|").replace(/<\/?(?:b|strong|em|i|span|a|u|sup)\b[^>]*>/gi, " ").replace(/<[^>]+>/g, "|")
    .replace(/&amp;/gi, "&").replace(/&nbsp;|&#160;/gi, " ").replace(/&#(?:39|8217);|&rsquo;|&apos;/gi, "’").replace(/&[lr]dquo;|&quot;|&#(?:34|822[01]);/gi, '"').replace(/&[a-z]+;|&#\d+;/gi, " ").split("|").map((t) => t.replace(/\s+/g, " ").trim()).filter(Boolean);
  const out = new Map<string, string>();
  bits.forEach((t, i) => {
    if (isQuote(bits[i - 1])) return;
    const m = t.match(/^(.{4,44}?)(?:, | [-–|] )(.{2,80})$/);
    if (m && isName(m[1]!) && isTitle(m[2]!)) { if (!out.has(m[1]!)) out.set(m[1]!, m[2]!); return; }
    if (!isName(t) || out.has(t)) return;
    const next = bits[i + 1];
    if (next && isTitle(next) && !isName(next)) out.set(t, next);
  });
  return [...out].map(([name, title]) => ({ name, title })).filter((p) => !/\bof the board\b/i.test(p.title) || rankOf(p.title) < 3).sort((a, b) => rankOf(a.title) - rankOf(b.title)).slice(0, 12);
}
