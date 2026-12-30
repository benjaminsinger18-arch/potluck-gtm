import { describe, expect, it } from "vitest";
import { guessMaker, kindOf, makerAt, makerFor, readMakers, sizeOf, type Account } from "@potluck/core";

const co = (name: string, fields: Account["fields"] = {}): Account => ({ id: name, name, fields, lists: {} });

describe("who decides", () => {
  it("looks for the owner of a small company and a head of the team in a big one", () => {
    const m = { usual: "Founder/CEO", sells: "Shift scheduling for plants" };
    expect(guessMaker("maker", "small", m)).toBe("Owner"); expect(guessMaker("maker", "mid", m)).toBe("Plant Manager"); expect(guessMaker("maker", "large", m)).toBe("VP of Manufacturing");
    for (const k of ["bank", "health", "school", "maker", "food", "transport", "build", "shop", "stay", "software", "nonprofit", "public", "energy", "firm", "other"] as const) for (const z of ["mid", "large"] as const) expect(guessMaker(k, z, m), k).not.toMatch(/founder|owner|\bceo\b/i);
  });
  it("keeps the buyer you named, and steps down from the chief at a giant", () => {
    const m = { buyer: "Chief Lending Officer" };
    expect(guessMaker("bank", "mid", m)).toBe("Chief Lending Officer"); expect(guessMaker("bank", "large", m)).toBe("Head of Commercial Lending"); expect(guessMaker("bank", "small", m)).toBe("President");
    expect(guessMaker("other", "large", { buyer: "VP of Sales" })).toBe("VP of Sales");
  });
  it("your own choice always wins", () => {
    const m = { buyer: "CFO", makers: { shop: { large: "Head of Treasury" } } };
    expect(makerFor("shop", "large", m)).toBe("Head of Treasury"); expect(makerFor("shop", "mid", m)).toBe("CFO");
  });
  it("tells the kind and size of a company", () => {
    expect(kindOf(co("Acme", { industry: "commercial banking" }))).toBe("bank"); expect(kindOf(co("Clark University"))).toBe("school"); expect(kindOf(co("Acme Brewing"))).toBe("food"); expect(kindOf(co("Zeta"))).toBe("other");
    expect(sizeOf(co("A", { employees: "1,200" }))).toBe("large"); expect(sizeOf(co("A", { employees: 12 }))).toBe("small"); expect(sizeOf(co("A", { ticker: "ACME" }))).toBe("large"); expect(sizeOf(co("A", { total_assets_usd: 7e8 }))).toBe("mid"); expect(sizeOf(co("A"))).toBeNull();
    expect(makerAt(co("Acme Brewing", { employees: 3000 }), { sells: "fleet software" })).toBe("VP of Operations");
  });
  it("takes only real titles from an AI's answer", () => {
    expect(readMakers('Sure: {"bank":{"small":"President","mid":"","large":"<b>x</b>"},"nope":{"mid":"CEO"}}')).toEqual({ bank: { small: "President" } });
    expect(readMakers("sorry")).toEqual({});
  });
});
