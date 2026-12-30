import { getPack, sayName, type Account } from "@potluck/core";
import type { Workspace } from "./workspace";

const text = (v: unknown) => String(v ?? "").trim();
const google = (q: string) => `https://www.google.com/search?q=${encodeURIComponent(q)}`;
/** "The Juniata Valley Bank" is on LinkedIn as "Juniata Valley Bank"; the legal ending finds nothing at all. */
const short = (name: string) => sayName(name).replace(/^the\s+/i, "");

/** The job title you sell to: the first one in your playbook, else the usual buyer in your field. */
export const buyerOf = (ws: Pick<Workspace, "icp" | "packId">): string =>
  (text(ws.icp?.buyer) || text(getPack(ws.packId).personas?.[0])).split(/\s*(?:[,;/|\n]|\bor\b|\band\b)\s*/i)[0]!.slice(0, 60);

export interface Way { href: string; text: string; /** Whose it is: a name, a team, or the main line. */ whose?: string; /** False: we don't have it, so this opens a search for it. */ known: boolean; /** Set when this isn't the direct way to the right person, and says what it is instead. */ backup?: string }

/** Their own profile when we have it. Else people at that company: the contact by name, or whoever holds your buyer's job. */
export function linkedinWay(a: Account, buyer: string): Way {
  const own = text(a.fields.linkedin), stand = text(a.fields.contact_backup), who = stand ? "" : text(a.fields.contact);
  if (/^https:\/\/([a-z]+\.)?linkedin\.com\/in\//i.test(own)) return { href: own, text: who || "LinkedIn profile", known: true };
  return { href: `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(`${short(a.name)} ${who || buyer}`.trim())}`, text: who ? `${who} on LinkedIn` : buyer ? `${buyer} on LinkedIn` : "People on LinkedIn", known: !!who, ...(who ? {} : { backup: "No name yet, so this looks for whoever has that job there." }) };
}

/** Whose number or address it is, in words. A list you brought along doesn't say, so then neither do we. */
function whoseIs(a: Account, k: "phone" | "email", value: string): string {
  const said = text(a.fields[`${k}_for`]), who = text(a.fields.contact);
  // "Jan Roe, truck fleet" is just Jan Roe when Jan Roe is who we show.
  if (said) return who && said.startsWith(`${who},`) ? who : said;
  if (k === "phone") return who ? `Listed for ${who}` : /^\D*1?\D*8(?:00|33|44|55|66|77|88)\D/.test(value) ? "Main line, toll-free" : "Company number";
  const box = value.split("@")[0]!.toLowerCase().replace(/[^a-z]/g, ""), last = who.replace(/,? (?:Jr|Sr|II|III|IV)\.?$/, "").split(" ").at(-1)!.toLowerCase().replace(/[^a-z]/g, ""), first = who.split(" ")[0]!.toLowerCase();
  return who && ((last.length > 2 && box.includes(last.slice(0, 6))) || (first.length > 1 && box === first)) ? who : /^(?:info|sales|hello|contact|office|admin|partners|support|service|customer)/.test(box) ? "Shared inbox" : "Company address";
}
/** What a number is when it isn't the person's own. */
const LINES: Record<string, string> = { "Main line": "Main line.", "Main line, toll-free": "Main line.", "Head office": "Head office, from an official register.", "Map listing": "From the public map, not their website.", "Vehicle safety contact": "Their contact at the US road safety agency.", "Truck fleet office": "The office that runs their trucks, from the US truck register.", "Company number": "The company's number. The list it came from doesn't say whose desk." };

/** Only a number someone published. Never a guess. */
export function phoneWay(a: Account, buyer = ""): Way {
  const ask = text(a.fields.contact) || (buyer && `the ${buyer}`);
  const phone = text(a.fields.phone), digits = phone.replace(/(?:ext|x)\.?\s*\d+$/i, "").replace(/[^\d+]/g, "");
  const whose = whoseIs(a, "phone", phone);
  return digits.length >= 7 ? { href: `tel:${digits}`, text: phone, whose, known: true, ...(LINES[whose] ? { backup: `${LINES[whose]}${ask ? ` Ask for ${ask}.` : ""}` } : {}) }
    : { href: google([short(a.name), text(a.fields.city), text(a.fields.state), "phone number"].filter(Boolean).join(" ")), text: "Find the number", known: false, backup: "No number on file, so this searches for one." };
}

/** Only an address someone published: theirs, or the company's shared inbox. Never a guess. */
export function emailWay(a: Account, buyer: string, letter?: { subject: string; body: string }): Way {
  const shared = (a.lists?.role_emails ?? []).find((e) => !/^(?:noc|support)@/i.test(e)), email = [text(a.fields.email), text(shared)].find((e) => /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(e));
  // Many companies print no address at all. Their own contact form still reaches the right building.
  const form = text(a.fields.contact_page);
  if (!email && /^https:\/\//.test(form)) return { href: form, text: "Their contact form", known: false, backup: "No address on file. The form still reaches them." };
  if (!email) return { href: google(`${short(a.name)} ${text(a.fields.contact) || buyer} email`), text: "Find the email", known: false, backup: "No address on file, so this searches for one." };
  const q = letter ? `?subject=${encodeURIComponent(letter.subject)}&body=${encodeURIComponent(letter.body)}` : "";
  const whose = email === text(a.fields.email) ? whoseIs(a, "email", email) : "Shared inbox", mine = whose === text(a.fields.contact);
  return { href: `mailto:${email}${q.length < 1900 ? q : ""}`, text: email, whose, known: true, ...(whose === "Shared inbox" ? { backup: "Shared inbox. Say who it's for in the first line." } : !mine && text(a.fields.email_for) ? { backup: `${whose}. Ask them to pass it on.` } : {}) };
}

/** Made from how their colleagues' addresses are written. Shown beside the real one, never instead of it. */
export function likelyWay(a: Account, letter?: { subject: string; body: string }): Way | null {
  const e = text(a.fields.email_likely);
  if (!e || (text(a.fields.email) && whoseIs(a, "email", text(a.fields.email)) === text(a.fields.contact))) return null;
  const q = letter ? `?subject=${encodeURIComponent(letter.subject)}&body=${encodeURIComponent(letter.body)}` : "";
  return { href: `mailto:${e}${q.length < 1900 ? q : ""}`, text: e, known: false, backup: "Likely address, from how their colleagues' are written. Not confirmed." };
}
