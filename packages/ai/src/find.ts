import type { PromptPack } from "./prompts";

export interface Seller { product: string; value: string }
const selling = (s: Seller) => [s.product, s.value].map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean).join(". ").slice(0, 400) || "not said";
const JSON_ONLY = "Reply with JSON only, no other text.";

/** Asks what kinds of company buy this. `have` holds kinds only, never a company's name. */
export function typesPrompt(o: { seller: Seller; have: string[] }): PromptPack {
  return {
    system: `You know who buys what. ${JSON_ONLY}`,
    messages: [{ role: "user", content: `I sell: ${selling(o.seller)}
${o.have.length ? `Kinds I already sell to: ${o.have.join(", ")}\n` : ""}
Return the 6 kinds of company most likely to buy this again and again. Keep kinds I already sell to when they fit, and add ones I may have missed.
label: 2 to 4 plain words, plural, like "Regional internet providers".
words: 3 short phrases people type to find such a company, like "fiber internet provider".
{"types":[{"label":"","words":["","",""]}]}` }],
  };
}

/** Turns kinds of company into search words. With a place, also names the cities to search there. */
export function wordsPrompt(labels: string[], seller: Seller, place = ""): PromptPack {
  return {
    system: `You turn kinds of company into search words. ${JSON_ONLY}`,
    messages: [{ role: "user", content: `For each kind of customer, give 3 short phrases people type to find such companies, best first. The first is the kind itself in full words: "AV / broadcast" gives "audio visual systems integrator", "Regional hospitals" gives "regional hospital". The other two are what such companies call themselves, or a closer kind that would need my product. The phrases name the company, never my product, and never a firm that only serves that kind. Example: selling dental chairs to "Dental" gives "dental group practice", "multi-location dental clinic", "family dental office".

I sell: ${selling(seller)}

${labels.map((l, i) => `${i + 1}. ${l}`).join("\n")}

${place ? `Also give the 3 biggest cities in ${place}, or none when it is a city itself.

` : ""}{"types":[{"n":1,"words":["","",""]}]${place ? ',"cities":["","",""]' : ""}}` }],
  };
}

/** Has an AI with web search run searches. Its own words aren't used, only the results it got: models make up companies, search results don't. */
export function searchPrompt(o: { words: string[]; spots: string[] }): PromptPack {
  return {
    system: "You run web searches. Run every search you are given, one after another. Never open a page. When all are done, reply with the one word: done.",
    messages: [{ role: "user", content: `Run these ${o.spots.length} searches, 10 results each:\n${o.spots.map((s, i) => `${i + 1}. ${o.words[i % o.words.length]} ${s}`).join("\n")}` }],
  };
}

/** Picks the right kind of company out of search results. */
export function resultsPrompt(o: { type: string; where: string; results: { title: string; site: string }[] }): PromptPack {
  return {
    system: `You sort search results. ${JSON_ONLY}`,
    messages: [{ role: "user", content: `I'm looking for companies in ${o.where} of this kind: ${o.type}

Search results (title | website):
${o.results.map((r, i) => `${i + 1}. ${r.title.slice(0, 90)} | ${r.site}`).join("\n")}

Return each result that is itself such a company's own website. Leave out news, directories, job boards, museums, software tools and global giants, and leave out schools, government and trade groups unless that is the kind I asked for.
{"companies":[{"n":1,"name":"the company's name"}]}` }],
  };
}

/** For an AI that can't search: companies it knows. Every website is read afterwards, and the made-up ones fall out there. */
export function knowPrompt(o: { seller: Seller; type: string; where: string; each: number }): PromptPack {
  return {
    system: `You know companies and their websites. ${JSON_ONLY}`,
    messages: [{ role: "user", content: `Name ${o.each} companies in ${o.where} of this kind: ${o.type}

Independent ones first, of a size that would buy what I sell. Leave out global giants, companies that closed or were bought, directories and trade groups. Only companies whose website address you are sure of.
I sell: ${selling(o.seller)}

{"companies":[{"name":"","website":"their own site, like acme.com","type":"${o.type}","city":"","state":""}]}` }],
  };
}

/** For a chat app: companies straight from its own web search. The only things about you in it are what you sell and what you're looking for. */
export function findPrompt(o: { seller: Seller; types: string[]; where: string; each: number }): PromptPack {
  return {
    system: `You build lists of companies from web search. ${JSON_ONLY}`,
    messages: [{ role: "user", content: `Search the web for companies in ${o.where}. ${o.each} of each kind:
${o.types.map((t) => `- ${t}`).join("\n")}

Look in rankings, award lists, member lists and recent news. Independent ones first, of a size that would buy what I sell. Best of all are ones that recently opened a site, won a big project, raised money or started an upgrade. Leave out global giants, companies that closed or were bought, directories and trade groups.
I sell: ${selling(o.seller)}

{"companies":[{"name":"","website":"their own site, like acme.com","type":"the kind, as written above","city":"","state":""}]}
Only companies you found on a page. Leave out what you did not see.` }],
  };
}

/** Picks companies out of real headlines. */
export function storiesPrompt(o: { type: string; titles: string[] }): PromptPack {
  return {
    system: `You pick companies out of news headlines. ${JSON_ONLY}`,
    messages: [{ role: "user", content: `I'm looking for: ${o.type}

Headlines:
${o.titles.map((t, i) => `${i + 1}. ${t.slice(0, 150)}`).join("\n")}

Return each company of that kind that a headline names and that is building, expanding, opening, winning, raising or upgrading something. Not the newspaper, not a national giant like AT&T or Verizon, and not a government office unless that is the kind I asked for. Use only companies whose website you know.
{"companies":[{"n":headline number,"name":"company as the headline writes it","website":"acme.com"}]}
Return {"companies":[]} when there are none.` }],
  };
}

/** Reads what company websites say: is it the right kind, and who to talk to. */
export function checkPrompt(o: { seller: Seller; sites: { name: string; type: string; about: string; people: string; place: string }[] }): PromptPack {
  return {
    system: `You check companies against their own websites. Use only the text given. ${JSON_ONLY}`,
    messages: [{ role: "user", content: `I sell: ${selling(o.seller)}

${o.sites.map((s, i) => `${i + 1}. ${s.name} | should be: ${s.type}\nAbout: ${s.about.slice(0, 600)}\nPeople: ${s.people.slice(0, 700) || "-"}\nAddress: ${s.place.slice(0, 160) || "-"}`).join("\n\n")}

One item per company, in order:
{"companies":[{"n":1,"name":"","fits":true,"need":"high","contact":"","title":"","city":"","state":""}]}
- name: what the company calls itself, from the About text.
- fits: false only when it is clearly a different kind of company.
${selling(o.seller) === "not said" ? '- need: always "medium".' : '- need: how likely this company is to buy what I sell, for itself or for work it does for others. "high": its own text shows the work or the problem my product is for. "low": nothing it does could ever use my product. Otherwise, or when the text doesn\'t tell, "medium". Most companies are "medium".'}
- contact and title: one person from the People text who works at this company and would choose or approve buying this, both copied exactly. Never a customer who is quoted, and never a name without a title. Leave both out when nobody fits.
- city and state: head office, only from the text.` }],
  };
}

/** One company, from web search: who to ask for, and the basics. What it says is checked against the results it got. */
export function personPrompt(o: { company: string; place: string; buyer: string }): PromptPack {
  const job = o.buyer || "owner or president";
  return {
    system: `You search the web for who holds a job at a company. ${JSON_ONLY}`,
    messages: [{ role: "user", content: `Run these 2 searches:
1. "${o.company}" ${job} linkedin
2. "${o.company}" ${o.place} ${job}
Go by the search results. Open a page only when they name nobody, and then one.

Who works at ${o.company}${o.place ? ` in ${o.place}` : ""} now as ${job}, or in the closest job that decides on it? And what are its website, number of employees and industry? Only a person the results name at this company, with the job title the results give. Never someone who left, and never someone at another company with the same or a similar name in another place.
{"name":"","title":"","website":"","employees":0,"industry":"2 words"}
Leave empty what the results don't say.` }],
  };
}
