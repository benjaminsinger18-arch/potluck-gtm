import { getPack, makerAt, sayName, type Account, type MakerInput } from "@potluck/core";
import { emailIn, isName } from "@potluck/sources";
import type { Workspace } from "./workspace";

const mailto = (e: string, letter?: { subject: string; body: string }) => { const q = letter ? `?subject=${encodeURIComponent(letter.subject)}&body=${encodeURIComponent(letter.body)}` : ""; return `mailto:${e}${q.length < 1900 ? q : ""}`; };

const text = (v: unknown) => String(v ?? "").trim();
const google = (q: string) => `https://www.google.com/search?q=${encodeURIComponent(q)}`;
/** "The Juniata Valley Bank" is on LinkedIn as "Juniata Valley Bank"; the legal ending finds nothing at all. */
const short = (name: string) => sayName(name).replace(/^the\s+/i, "");

type Plan = Pick<Workspace, "icp" | "packId"> & Partial<Pick<Workspace, "makers" | "profile">>;
const usualBuyer = (ws: Plan) => (text(ws.icp?.buyer) || text(getPack(ws.packId).personas?.[0])).split(/\s*(?:[,;/|\n]|\bor\b|\band\b)\s*/i)[0]!.slice(0, 60);
/** What the guess about who decides is made from. */
export const makerInput = (ws: Plan): MakerInput => ({ buyer: text(ws.icp?.buyer), sells: [ws.profile?.product, ws.profile?.valueProp, ws.icp?.pain, ws.icp?.user].map(text).filter(Boolean).join(". "), makers: ws.makers, usual: text(getPack(ws.packId).personas?.[0]) });
/** The job title to look for: at this company, by what it does and how big it is. Without a company, the usual buyer. */
export const buyerOf = (ws: Plan, a?: Account): string => (a ? makerAt(a, makerInput(ws)) : usualBuyer(ws));

export interface Way { href: string; text: string; /** Whose it is: a name, a team, or the main line. */ whose?: string; /** False: we don't have it, so this opens a search for it. */ known: boolean; }

/** Their own profile when we have it. Else people at that company: the contact by name, or whoever holds your buyer's job. */
export function linkedinWay(a: Account, buyer: string): Way {
  const own = text(a.fields.linkedin), who = text(a.fields.contact);
  const profile = text(a.fields.contact_linkedin);
  if (/^https:\/\/([a-z]+\.)?linkedin\.com\/in\//i.test(profile) && text(a.fields.contact)) return { href: profile, text: `${text(a.fields.contact)} on LinkedIn`, known: true };
  if (/^https:\/\/([a-z]+\.)?linkedin\.com\/in\//i.test(own)) return { href: own, text: who || "LinkedIn profile", known: true };
  // LinkedIn has no address you can work out from a name. DuckDuckGo's "!ducky" opens its first result, and that is the profile itself.
  const exact = (x: string) => `"${x.replace(/[",]/g, " ").replace(/\s+/g, " ").trim()}"`;
  // A name finds the person, without the middle initial few profiles carry. A job title alone finds someone at another company with a similar name, so then the company has to match word for word.
  const q = `!ducky site:linkedin.com/in ${who ? `${exact(who.replace(/(\S)\s+[A-Z]\.?(?=\s+\S)/g, "$1"))} ${short(a.name)}` : `${exact(short(a.name))} ${buyer}`}`.trim();
  return { href: `https://duckduckgo.com/?q=${encodeURIComponent(q)}`, text: who ? `${who} on LinkedIn` : buyer ? `${buyer} on LinkedIn` : "People on LinkedIn", known: !!who };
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
/** Only a number someone published. Never a guess. */
export function phoneWay(a: Account): Way {
  const phone = text(a.fields.phone), digits = phone.replace(/(?:ext|x)\.?\s*\d+$/i, "").replace(/[^\d+]/g, "");
  const whose = whoseIs(a, "phone", phone);
  return digits.length >= 7 ? { href: `tel:${digits}`, text: phone, whose, known: true }
    : { href: google([short(a.name), text(a.fields.city), text(a.fields.state), "phone number"].filter(Boolean).join(" ")), text: "Find the number", known: false };
}

/** Only an address someone published: theirs, or the company's shared inbox. Never a guess. */
export function emailWay(a: Account, buyer: string, letter?: { subject: string; body: string }): Way {
  const shared = (a.lists?.role_emails ?? []).find((e) => !/^(?:noc|support)@/i.test(e)), email = [text(a.fields.email), text(shared)].find((e) => /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(e));
  // Many companies print no address at all. Their form for vendors, partners or business does the job, never the one for their customers.
  const form = text(a.fields.contact_page);
  if (!email && /^https:\/\//.test(form)) return { href: form, text: text(a.fields.contact_page_for) || "Contact page", whose: "On their website", known: false };
  if (!email) return { href: google(`${short(a.name)} ${text(a.fields.contact) || buyer} email`), text: "Find the email", known: false };
  const whose = email === text(a.fields.email) ? whoseIs(a, "email", email) : "Shared inbox";
  return { href: mailto(email, letter), text: email, whose, known: true };
}

/** Made from how their colleagues' addresses are written, and it says so. */
export function likelyWay(a: Account, letter?: { subject: string; body: string }): Way | null {
  const who = text(a.fields.contact), e = text(a.fields.email_likely) || (who && text(a.fields.email_style) ? emailIn(text(a.fields.email_style), who) : "");
  if (!e || !who || (text(a.fields.email) && whoseIs(a, "email", text(a.fields.email)) === who)) return null;
  return { href: mailto(e, letter), text: e, whose: `${who}, likely address`, known: false };
}

const lead = (s?: string) => { const n = s?.split(",")[0] ?? ""; return isName(n) ? n : ""; };
/** Every number we have for this contact, the most personal first and the switchboard last. */
export function phoneWays(a: Account): Way[] {
  const one = phoneWay(a), main = text(a.fields.main_phone);
  return [...(one.known ? [one] : []), ...(main && main !== one.text ? [{ href: `tel:${main.replace(/[^\d+]/g, "")}`, text: main, whose: "Main line", known: true }] : [])];
}
/** Every address: their own, then the likely one, then a colleague's or the shared inbox. `all`: also a form or a search. */
export function emailWays(a: Account, buyer: string, letter?: { subject: string; body: string }, all = false): Way[] {
  const who = text(a.fields.contact), one = emailWay(a, buyer, letter), likely = likelyWay(a, letter), form = /^https:/.test(text(a.fields.contact_page));
  return [...(one.known && one.whose === who ? [one] : []), ...(likely ? [likely] : []), ...((one.known && one.whose !== who) || (!one.known && (form || all)) ? [one] : [])];
}
/** Colleagues with a printed number or address, without the ones already shown. */
export function othersAt(a: Account, letter?: { subject: string; body: string }): { who: string; ways: Way[] }[] {
  const has = [text(a.fields.phone), text(a.fields.email)];
  return (a.lists?.other_contacts ?? []).flatMap((o) => {
    const [who = "", how = ""] = o.split(/: (?=[^:]*$)/), ways = how.split(", ").filter(Boolean);
    return ways.every((h) => has.includes(h)) || (lead(who) && lead(who) === text(a.fields.contact)) ? [] : [{ who, ways: ways.map((h) => ({ href: h.includes("@") ? mailto(h, letter) : `tel:${h.replace(/ ext.*$/, "").replace(/[^\d+]/g, "")}`, text: h, whose: who, known: true })) }];
  });
}

/** Somebody else who works there, on LinkedIn. The saved profile addresses belong to the contact alone. */
export const colleagueWay = (a: Account, who: string): Way => text(a.fields.contact).toLowerCase() === who.toLowerCase() ? linkedinWay(a, "") : linkedinWay({ ...a, fields: { ...a.fields, contact: who, contact_linkedin: "", linkedin: "" } }, "");
