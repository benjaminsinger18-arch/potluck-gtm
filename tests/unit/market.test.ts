import { describe, expect, it } from "vitest";
import { CATEGORIES, SEGMENTS, channelsFor, getCategory, matchCategory, parseMarket, parseRegion, roundCount, sizeMarket } from "@potluck/core";

describe("regions", () => {
  const st = (t: string) => parseRegion(t).states.sort().join(" ");
  it.each([
    ["pet owners in New England", "CT MA ME NH RI VT"], ["pet owners in new england area", "CT MA ME NH RI VT"],
    ["Washington DC", "DC"], ["people in Washington", "WA"], ["West Virginia", "WV"], ["Virginia", "VA"], ["Kansas", "KS"], ["Arkansas", "AR"],
    ["Ohio and Michigan", "MI OH"], ["dentists in RI", "RI"], ["the tri-state area", "CT NJ NY"],
  ])("%s", (t, want) => expect(st(t)).toBe(want));
  it("means the whole US when no place is named, and never reads small words as states", () => {
    for (const t of ["coffee drinkers", "tell me or him hi", "people like us"]) { const r = parseRegion(t); expect(r.found).toBe(false); expect(r.states).toHaveLength(51); }
  });
});

describe("categories", () => {
  it.each([["vets", "vet"], ["a dentist", "dentist"], ["Hair Salons", "hair"], ["breweries", "brewery"], ["dog groomers", "groomer"], ["coffee shops", "cafe"], ["non-profits", "nonprofit"], ["law firms", "lawyer"], ["churches", "church"], ["gyms", "gym"]])("%s -> %s", (t, id) => expect(matchCategory(t).hit?.id).toBe(id));
  it("offers close matches instead of guessing", () => {
    expect(matchCategory("zzqq").hit).toBeUndefined();
    expect(matchCategory("dentistry").close.map((c) => c.id)).toContain("dentist");
  });
  it("has unique ids and a source for each", () => {
    expect(new Set(CATEGORIES.map((c) => c.id)).size).toBe(CATEGORIES.length);
    for (const c of CATEGORIES) { expect(c.osm.length > 0 || !!c.special, c.id).toBe(true); for (const t of c.osm) expect(t).toMatch(/^[a-z_]+:[a-z_]+$/); }
  });
});

describe("segments", () => {
  it("every share is sane and sourced, every linked category exists", () => {
    for (const s of SEGMENTS) {
      expect(s.serves.length, s.id).toBeGreaterThan(0);
      for (const id of s.serves) expect(getCategory(id), `${s.id}: ${id}`).toBeTruthy();
      if (!s.share) continue;
      expect(s.share.low).toBeGreaterThan(0); expect(s.share.low).toBeLessThanOrEqual(s.share.high); expect(s.share.high).toBeLessThanOrEqual(1);
      for (const x of s.share.sources) { expect(x.url).toMatch(/^https:\/\//); expect(x.year).toBeGreaterThan(2015); }
    }
  });
});

describe("parseMarket", () => {
  it.each([
    ["pet owners in new england area", "pet-owners"], ["dog owners", "dog-owners"], ["homeowners over $100k", "homeowners"], ["women over 50 in Texas", "adults"],
    ["seniors in Florida", "seniors"], ["renters in Boston, MA", "renters"], ["small business owners in Ohio", "businesses"], ["families in Vermont", "households"], ["people who fish in Maine", "anglers"],
  ])("%s -> %s", (t, id) => expect(parseMarket(t).segment?.id).toBe(id));
  it("reads filters", () => {
    expect(parseMarket("women over 50 in Texas")).toMatchObject({ states: ["TX"], sex: "Female", age: { min: 50 } });
    expect(parseMarket("men 25-34 in Ohio")).toMatchObject({ sex: "Male", age: { min: 25, max: 34 } });
    expect(parseMarket("adults under 30").age).toEqual({ min: 0, max: 29 });
    expect(parseMarket("homeowners over $100k in Ohio")).toMatchObject({ income: { min: 100000 } });
    expect(parseMarket("homeowners over $100k in Ohio").age).toBeUndefined();
    expect(parseMarket("households earning over $75,000").income).toEqual({ min: 75000 });
  });
  it("tells businesses from consumers", () => {
    expect(parseMarket("dentists in Ohio").category?.id).toBe("dentist");
    expect(parseMarket("dog groomers in Ohio").category?.id).toBe("groomer");
    expect(parseMarket("coffee drinkers in Ohio").category).toBeUndefined();
    expect(parseMarket("gym members").category).toBeUndefined();
  });
  it("keeps towns, countries and unknown segments honest", () => {
    expect(parseMarket("pet owners near Providence, RI")).toMatchObject({ place: "Providence, RI", states: ["RI"] });
    expect(parseMarket("pet owners in France")).toMatchObject({ country: "France", states: [] });
    expect(parseMarket("pet owners in New England").country).toBeUndefined();
    const x = parseMarket("xyzzy lovers in Ohio");
    expect(x.segment).toBeUndefined(); expect(x.category).toBeUndefined(); expect(x.states).toEqual(["OH"]);
    expect(parseMarket("left-handed people in Ohio").segment).toBeUndefined();
  });
});

describe("size and channels", () => {
  it("multiplies base by share", () => {
    const r = sizeMarket([{ state: "MA", name: "Massachusetts", value: 6_028_879 }], { low: 0.5, high: 0.6 });
    expect([r.low, r.high]).toEqual([3_014_440, 3_617_327]);
  });
  it("rounds so estimates don't look exact", () => { expect(roundCount(3_533_123)).toBe("3.5M"); expect(roundCount(48_123)).toBe("48,100"); expect(roundCount(412)).toBe("412"); });
  it("always gives three different channels", () => {
    for (const s of SEGMENTS) for (const p of ["", " in Ohio"]) { const c = channelsFor(parseMarket(s.label + p)); expect(new Set(c.map((x) => x.name)).size, s.id).toBe(3); }
    expect(channelsFor(parseMarket("dentists in Ohio"))[0]!.name).toBe("Walk-ins and calls");
    expect(channelsFor(parseMarket("adults over 65 in Ohio"))[0]!.name).toBe("Phone and print");
  });
});
