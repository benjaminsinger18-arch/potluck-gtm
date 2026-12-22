/** US states and the region names people really type. */
export interface UsState { code: string; name: string; fips: string }

const S = "AL Alabama 01|AK Alaska 02|AZ Arizona 04|AR Arkansas 05|CA California 06|CO Colorado 08|CT Connecticut 09|DE Delaware 10|DC District of Columbia 11|FL Florida 12|GA Georgia 13|HI Hawaii 15|ID Idaho 16|IL Illinois 17|IN Indiana 18|IA Iowa 19|KS Kansas 20|KY Kentucky 21|LA Louisiana 22|ME Maine 23|MD Maryland 24|MA Massachusetts 25|MI Michigan 26|MN Minnesota 27|MS Mississippi 28|MO Missouri 29|MT Montana 30|NE Nebraska 31|NV Nevada 32|NH New Hampshire 33|NJ New Jersey 34|NM New Mexico 35|NY New York 36|NC North Carolina 37|ND North Dakota 38|OH Ohio 39|OK Oklahoma 40|OR Oregon 41|PA Pennsylvania 42|RI Rhode Island 44|SC South Carolina 45|SD South Dakota 46|TN Tennessee 47|TX Texas 48|UT Utah 49|VT Vermont 50|VA Virginia 51|WA Washington 53|WV West Virginia 54|WI Wisconsin 55|WY Wyoming 56";
export const STATES: UsState[] = S.split("|").map((r) => ({ code: r.slice(0, 2), name: r.slice(3, -3), fips: r.slice(-2) }));
export const ALL_STATES = STATES.map((s) => s.code);
export const stateByCode = (c?: string) => STATES.find((s) => s.code === c?.toUpperCase());
export const stateByName = (n?: string) => STATES.find((s) => s.name.toLowerCase() === n?.trim().toLowerCase());

const REGIONS: { label: string; words: string[]; states: string }[] = [
  { label: "New England", words: ["new england"], states: "CT ME MA NH RI VT" },
  { label: "Tri-state area", words: ["tri-state area", "tri state area", "tristate area", "tri-state", "tristate", "tri state"], states: "NY NJ CT" },
  { label: "Mid-Atlantic", words: ["mid-atlantic", "mid atlantic"], states: "NY NJ PA DE MD DC" },
  { label: "Northeast", words: ["north east", "northeast", "northeastern us"], states: "CT ME MA NH RI VT NY NJ PA" },
  { label: "Midwest", words: ["midwest", "mid-west", "mid west"], states: "IL IN IA KS MI MN MO NE ND OH SD WI" },
  { label: "Southeast", words: ["southeast", "south east"], states: "AL FL GA KY MS NC SC TN VA WV" },
  { label: "Southwest", words: ["southwest", "south west"], states: "AZ NM OK TX" },
  { label: "South", words: ["the south", "deep south"], states: "DE MD DC VA WV NC SC GA FL KY TN MS AL OK TX AR LA" },
  { label: "Gulf Coast", words: ["gulf coast"], states: "TX LA MS AL FL" },
  { label: "Great Plains", words: ["great plains"], states: "KS NE ND SD OK" },
  { label: "Rocky Mountains", words: ["rocky mountains", "mountain west", "the rockies"], states: "CO ID MT NV UT WY" },
  { label: "Pacific Northwest", words: ["pacific northwest", "pacific north west", "pnw"], states: "WA OR ID" },
  { label: "West Coast", words: ["west coast"], states: "CA OR WA" },
  { label: "East Coast", words: ["east coast"], states: "CT DE FL GA ME MD MA NH NJ NY NC PA RI SC VA DC" },
  { label: "US", words: ["united states of america", "united states", "u.s.a.", "u.s.", "usa", "us", "america", "nationwide"], states: ALL_STATES.join(" ") },
];

export interface RegionHit { states: string[]; label: string; /** The text without the place. */ rest: string; found: boolean }

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const PREP = "(?:\\b(?:in|near|around|across|within|throughout|from)\\s+)?(?:\\bthe\\s+)?";
const TAIL = "(?:\\s+(?:area|region|state))?";

/** Finds every state and region named in the text. Longest names first, so "West Virginia" is never read as "Virginia". */
export function parseRegion(text: string): RegionHit {
  let rest = ` ${text} `;
  const states = new Set<string>();
  const labels: string[] = [];
  const take = (word: string, codes: string[], label: string, caseSensitive = false) => {
    const re = new RegExp(`${PREP}(?<![\\w-])${esc(word)}(?![\\w-])${TAIL}`, caseSensitive ? "" : "i");
    if (!re.test(rest)) return;
    rest = rest.replace(re, " ");
    codes.forEach((c) => states.add(c));
    labels.push(label);
  };
  take("washington dc", ["DC"], "Washington, DC"); take("washington, dc", ["DC"], "Washington, DC"); take("washington d.c.", ["DC"], "Washington, DC");
  for (const r of REGIONS) for (const w of r.words) {
    // "us" in lower case is a pronoun; only "US" is the country.
    if (w === "us") take("US", r.states.split(" "), r.label, true);
    else take(w, r.states.split(" "), r.label);
  }
  for (const s of [...STATES].sort((a, b) => b.name.length - a.name.length)) take(s.name, [s.code], s.name);
  // Two-letter codes only in capitals: "in", "or", "me", "hi" are words.
  for (const s of STATES) take(s.code, [s.code], s.name, true);
  rest = rest.replace(/\s+(?:and|&|or|in|near|around|,)\s*(?=\s|$)/gi, " ").replace(/[\s,]+$/g, "").replace(/\s+/g, " ").trim();
  if (!states.size) return { states: [...ALL_STATES], label: "US", rest: text.trim(), found: false };
  return { states: [...states], label: [...new Set(labels)].join(" + "), rest, found: true };
}
