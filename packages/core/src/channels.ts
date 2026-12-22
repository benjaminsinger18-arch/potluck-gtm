import type { MarketQuery } from "./market";

export interface Channel { name: string; why: string; first: string }

/** The three best ways to reach a market, by who they are, how old they are and how local the search is. */
export function channelsFor(q: MarketQuery): Channel[] {
  const seg = q.segment;
  const audience = q.category ? "small-business" : seg?.audience ?? "local";
  const minAge = q.age?.min ?? (seg?.base.kind === "people" ? seg.base.min : 0);
  const maxAge = q.age?.max ?? (seg?.base.kind === "people" ? seg.base.max : undefined);
  const local = q.states.length <= 3 || !!q.place;
  const who = (q.category?.label ?? seg?.label ?? "Customers").toLowerCase();
  const hang = q.category ? "trade groups and chambers of commerce" : seg?.hangout;

  const partners: Channel = { name: "Local partners", why: hang ? `Found at ${hang}` : "Trusted by locals", first: "Offer 5 of them a referral deal" };
  const google: Channel = { name: "Google Business Profile", why: "Shown when people search nearby", first: "Claim it, add 10 photos, ask for 5 reviews" };
  const search: Channel = { name: "Search", why: "Catches people ready to buy", first: `Write one page answering what ${who} ask most` };
  const community: Channel = { name: "Communities", why: hang ? `Found at ${hang}` : "Trust before ads", first: "Join 3 and answer questions for a week" };
  const visits: Channel = { name: "Walk-ins and calls", why: "Owners answer in person", first: "Visit or call 10, mid-morning, midweek" };
  const email: Channel = { name: "Short emails", why: "Cheap to test on a small list", first: "Send 20, each with one real detail" };
  const groups: Channel = { name: "Trade groups", why: "One talk reaches many owners", first: "Ask your chamber for the next event" };
  const mail: Channel = { name: "Direct mail", why: "Reaches every home on a route", first: "Price one USPS Every Door route" };
  const phone: Channel = { name: "Phone and print", why: "Older buyers still use both", first: "Put a phone number first on everything" };
  const social: Channel = { name: "Short video", why: "Where younger buyers look first", first: "Post 3 clips showing the result" };
  const parents: Channel = { name: "Parents and schools", why: "Adults decide and pay", first: "Sponsor one school or club event" };

  if (audience === "small-business") return local ? [visits, email, groups] : [email, groups, search];
  if (maxAge !== undefined && maxAge < 18) return [parents, partners, local ? google : search];
  if (minAge >= 60) return [phone, partners, local ? mail : search];
  if (maxAge !== undefined && maxAge <= 35) return [social, community, local ? google : search];
  if (audience === "online") return [community, search, social];
  if (local) return [google, partners, seg?.unit === "households" ? mail : community];
  return [search, partners, community];
}
