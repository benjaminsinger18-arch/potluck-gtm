import { describe, expect, it, vi } from "vitest";
import { fromReading, parseMarket, shareFor, totalUnit, unitOf } from "@potluck/core";
import { createProvider, findPlacesToReach, findShare, readJson, undated, type Ask } from "@potluck/ai";
import { answerMarket, type MarketAnswer, type SourceContext } from "@potluck/sources";

const read = (o: object, text = "x") => fromReading({ who: "guitar players", of: "people", extra: "play guitar", ...o }, text);
const says = (x: unknown, pages?: string): Ask => async () => ({ text: typeof x === "string" ? x : JSON.stringify(x), ...(pages ? { pages } : {}) });

describe("an AI's reading is checked before it is used", () => {
  it("nobody in it means no query", () => { for (const x of [null, [], "x", { who: "" }, { who: 5 }]) expect(fromReading(x, "asdf")).toBeNull(); });
  it("reads US places of every size", () => {
    expect(read({ where: { type: "states", label: "Texas", states: ["TX", "Texas", "Narnia"] } })!.q).toMatchObject({ states: ["TX"], label: "Texas" });
    expect(read({ where: { type: "counties", label: "Bay Area", counties: ["Alameda, CA", "Marin County, California", "Nowhere", "Shire, ZZ"] } })!.q).toMatchObject({ states: ["CA"], label: "Bay Area", counties: [{ name: "Alameda", state: "CA" }, { name: "Marin", state: "CA" }] });
    expect(read({ where: { type: "states", label: "Houston", states: ["TX"], city: "Houston, TX" } })!.q.place).toBe("Houston, TX");
    expect(read({ where: { type: "us" } })!.q.states).toHaveLength(51);
    expect(read({})!.q.label).toBe("US");
  });
  it("reads places abroad", () => {
    expect(read({ where: { type: "city", label: "Berlin", country: "Germany", city: "Berlin, Germany" } })!.q).toMatchObject({ country: "Germany", abroad: "Berlin", states: [] });
    expect(read({ where: { type: "country", label: "Ontario", country: "Canada", city: "Toronto" } })!.q.abroad).toBe("Ontario");
    expect(read({ where: { type: "country", label: "the Netherlands", country: "Netherlands" } })!.q.abroad).toBeUndefined();
    expect(read({ where: { type: "country", country: "United States" } })!.q.country).toBeUndefined();
  });
  it("an extra condition never borrows the wider group's published share", () => {
    const r = fromReading({ who: "dog owners who hike", segment: "dog-owners", extra: "hike" }, "x")!;
    expect(shareFor(r.q)).toBeUndefined();
    expect(shareFor(fromReading({ who: "dog owners", segment: "dog-owners" }, "x")!.q)).toBeDefined();
  });
  it("customers of a business are not that business", () => {
    expect(unitOf(fromReading({ who: "students", of: "people", business: "college" }, "x")!.q)).toBe("people");
    expect(fromReading({ who: "dentists", of: "businesses", business: "dentist" }, "x")!.q.category?.id).toBe("dentist");
  });
  it("drops bad ages, shares and kinds", () => {
    const r = read({ ages: ["a", 9], share: [-5, 400], kinds: [{ tag: "shop=musical_instrument", steps: ["a"] }, { tag: "amenity:cafe", steps: ["a"] }, { tag: "amenity:charging_station", steps: ["a"] }, { tag: "x:y", steps: ["a"] }, { tag: "shop:music", steps: ["Visit a shop to check inventory"] }, { tag: "shop:books" }, 7] })!;
    expect(r.q.age).toBeUndefined(); expect(r.guess).toBeUndefined();
    expect(r.kinds.map((k) => k.tag)).toEqual(["shop:musical_instrument"]);
    expect(read({ ages: [25, 40], income: 50000 }, "moms with toddlers")!.q).not.toHaveProperty("age");
    expect(read({ ages: [25, 40], income: 50000 }, "moms with toddlers")!.q).not.toHaveProperty("income");
    expect(read({ share: [9, 3], ages: [18, 24] }, "players 18 to 24")).toMatchObject({ guess: { low: 0.03, high: 0.09 }, q: { age: { min: 18, max: 24 } } });
  });
});

it("without an AI, words it can't use are named", () => {
  expect(parseMarket("dentists that use ipads in texas").loose).toContain("ipad");
  expect(parseMarket("guitar players in Texas").loose).toBe("guitar player");
  expect(parseMarket("retired teachers in arizona who travel")).toMatchObject({ states: ["AZ"] });
  expect(parseMarket("truck drivers in the south").states).toHaveLength(17);
  expect(totalUnit(parseMarket("coffee shops in Paris, France"))).toBe("people");
  for (const t of ["dentists in Ohio", "pet owners in new england area", "women over 50 in Texas"]) expect(parseMarket(t).loose, t).toBeUndefined();
});

it("keeps the good part of a broken reply", () => {
  expect(readJson('{"who":"guitar players","share":[8,12],"kinds":[{"tag":"a","steps":["x, y"]},{"tag":"b","steps":"p","q"]}]}')).toMatchObject({ who: "guitar players", share: [8, 12], kinds: [{ tag: "a", steps: ["x, y"] }, { tag: "b" }] });
  expect(readJson('{"who":"x","share":[1,2],"ways":[{"name":"cut o')).toEqual({ who: "x", share: [1, 2] });
  expect(readJson('{"who":"x","share":[1,2"sex":""}')).toEqual({ who: "x" });
  expect(readJson('Sure: {"who":"x","ways":[{"name":"a"},{"name":"b"}],"sur')).toMatchObject({ who: "x" });
  expect(readJson("no json")).toBeNull();
});

describe("named places", () => {
  it("cuts dates, which come from old pages", () => {
    expect(undated("Sponsor open-mic night on March 6")).toBe("Sponsor open-mic night");
    expect(undated("Book a table by 12 May 2025, then call")).toBe("Book a table, then call");
    expect(undated("Ask the owner on Monday")).toBe("Ask the owner on Monday");
  });
  it("keeps only what was on an opened page", async () => {
    const l = await findPlacesToReach(says([{ name: "Guitar Houston", first: "Ask to sponsor a night" }, { name: "Made Up Club", first: "Go" }], "Guitar Houston meets monthly"), { text: "x", area: "y" });
    expect(l.map((x) => x.name)).toEqual(["Guitar Houston"]);
  });
});

const TX = { "State ID": "04000US48", State: "Texas" }, C = { "County ID": "05000US48201", County: "Harris County, TX" };
const net = (over: (u: URL) => unknown = () => undefined): SourceContext => ({ fetch: (async (i: RequestInfo | URL) => {
  const u = new URL(String(i)), x = over(u);
  if (x instanceof Error) throw x;
  if (x) return new Response(JSON.stringify(x));
  if (u.hostname === "api.datausa.io") return new Response(JSON.stringify({ data: u.searchParams.get("drilldowns")!.includes("County") ? [{ ...C, Population: 1000 }] : [{ ...TX, Age: 30, Gender: "Male", "Total Population": 5000 }] }));
  return new Response("{}", { status: 404 });
}) as typeof fetch });
const READ = { who: "guitar players", of: "people", extra: "play guitar", where: { type: "counties", label: "Houston", counties: ["Harris, TX"], city: "Houston, TX" }, share: [5, 7], ways: [{ name: "Guitar teachers", why: "trusted", first: "Offer their students a deal" }] };

describe("answerMarket", () => {
  const go = async (t: string, ai: Parameters<typeof answerMarket>[1], ctx = net()) => { const seen: MarketAnswer[] = []; const a = await answerMarket(t, ai, ctx, (x) => seen.push(x)); return { a, seen }; };
  it("answers at once, and keeps that answer when search and the map are down", async () => {
    const { a, seen } = await go("guitar players in houston tx", { quick: says(READ), search: async () => { throw new Error("Rate limited"); } });
    expect(seen[0]).toMatchObject({ checking: true, from: "guess", share: { low: 0.05, high: 0.07 } });
    expect(seen[0]!.tips.map((t) => t.name)).toEqual(["Guitar teachers"]);
    expect(a).toMatchObject({ checking: false, from: "guess", base: { area: "Harris County, TX" } });
    expect(a.tips.length).toBeGreaterThan(0);
  });
  it("names real shops from Overpass when Photon is down", async () => {
    const ctx = net((u) => (u.hostname === "nominatim.openstreetmap.org" && u.pathname === "/search" ? [{ category: "boundary", name: "Houston", lat: "29.76", lon: "-95.36", address: { city: "Houston", state: "Texas", country_code: "us" } }]
      : u.hostname === "overpass-api.de" ? { elements: [{ type: "node", id: 9, lat: 29.9, lon: -95.4, tags: { shop: "musical_instrument", name: "Far Guitars" } }, { type: "way", id: 7, center: { lat: 29.77, lon: -95.36 }, tags: { shop: "musical_instrument", name: "Near Guitars" } }] } : undefined));
    const { a } = await go("guitar players in houston tx", { quick: says({ ...READ, kinds: [{ tag: "shop:musical_instrument", why: "gear", steps: ["Browse the guitars", "Ask to leave flyers", "Sponsor a clinic"] }] }) }, ctx);
    expect(a.tips.slice(0, 2)).toMatchObject([{ name: "Near Guitars", first: "Ask to leave flyers", url: "https://www.openstreetmap.org/way/7" }, { name: "Far Guitars", first: "Sponsor a clinic" }]);
  }, 15_000);
  it("a search that never answers is cut off", async () => {
    vi.useFakeTimers();
    try {
      const run = go("guitar players in houston tx", { quick: says(READ), search: (_p, o) => new Promise((_, no) => o!.signal!.addEventListener("abort", () => no(new Error("Stopped")))) });
      await vi.advanceTimersByTimeAsync(80_000);
      expect((await run).a).toMatchObject({ checking: false, from: "guess" });
    } finally { vi.useRealTimers(); }
  });
  it("text about nobody asks who, and a bad key says so", async () => {
    await expect(go("asdfghjkl", { quick: says({ who: "" }) })).rejects.toThrow("Who are they?");
    await expect(go("x", { quick: async () => { throw new Error("Invalid key"); } })).rejects.toThrow("Invalid key");
  });
  it("AI down: the count still shows, with the reason and what it leaves out", async () => {
    const down = { quick: async () => { throw new Error("Rate limited"); } };
    const { a } = await go("guitar players in Texas", down);
    expect(a).toMatchObject({ issue: "Rate limited", from: "none", checking: false, q: { loose: "guitar player" } });
    const known = (await go("adults in Texas", down)).a;
    expect(known.from).toBe("source"); expect(known.issue).toBeUndefined();
  });
  it("without an AI, an unknown group gets a count and no share or tips", async () => {
    const { a } = await go("guitar players in Texas", null);
    expect(a).toMatchObject({ from: "none", tips: [], checking: false }); expect(a.share).toBeUndefined();
  });
  it("asks the AI once for the same words", async () => {
    let n = 0; const mem = new Map<string, unknown>();
    const ctx = { ...net(), cache: { get: async (k: string) => mem.get(k), set: async (k: string, v: unknown) => void mem.set(k, v) } } as SourceContext;
    const ai = { quick: (async () => { n++; return { text: JSON.stringify({ ...READ, segment: "adults", extra: "" }) }; }) as Ask };
    await go("Adults in Houston", ai, ctx); await go(" adults in houston", ai, ctx);
    expect(n).toBe(1);
  });
});

describe("Groq's free models", () => {
  const with_ = (answers: Response[]) => { const models: string[] = []; const f = (async (_u: unknown, i: RequestInit) => { models.push(JSON.parse(String(i.body)).model); return answers.shift()!; }) as typeof fetch; return { f, models }; };
  const ok = () => new Response(JSON.stringify({ choices: [{ message: { content: "hi" } }] }));
  const ask = { messages: [{ role: "user" as const, content: "x" }] };
  const run = async (answers: Response[]) => { const w = with_(answers), was = globalThis.fetch; globalThis.fetch = w.f; try { return { text: await createProvider({ kind: "groq", apiKey: "k" })!.quick!(ask), models: w.models }; } finally { globalThis.fetch = was; } };
  it("a used-up model hands over to the next", async () => { const r = await run([new Response("{}", { status: 429, headers: { "retry-after": "9000" } }), ok()]); expect(r.text).toBe("hi"); expect(new Set(r.models).size).toBe(2); });
  it("says how long to wait when every model is used up", async () => {
    const used = (t: string) => new Response(JSON.stringify({ error: { message: `Rate limit reached on tokens per day (TPD). Please try again in ${t}. Need more?` } }), { status: 429 });
    await expect(run([used("14m24s"), used("6m49.536s"), used("2h1m0s")])).rejects.toThrow("Free AI is used up. Try again in 7 min");
    await expect(run([used("3h0m1s"), used("2h30m0s"), used("5h0m0s")])).rejects.toThrow("Try again in 3 h");
  });
  it("searching never uses the model kept for reading", async () => {
    const w = with_([new Response("{}", { status: 500 }), new Response("{}", { status: 429, headers: { "retry-after": "9000" } })]), was = globalThis.fetch;
    globalThis.fetch = w.f;
    try { await expect(createProvider({ kind: "groq", apiKey: "k" })!.search!(ask)).rejects.toThrow("Free AI is used up"); } finally { globalThis.fetch = was; }
    expect(w.models).toEqual(["openai/gpt-oss-20b", "openai/gpt-oss-20b"]);
  });
  it("a background search leaves your own searches their model", async () => {
    const w = with_([ok()]), was = globalThis.fetch; globalThis.fetch = w.f;
    try { await createProvider({ kind: "groq", apiKey: "k" })!.search!({ ...ask, spare: true }); } finally { globalThis.fetch = was; }
    expect(w.models).toEqual(["openai/gpt-oss-120b"]);
  });
  it("a bad key stops at once", async () => { await expect(run([new Response("{}", { status: 401 }), ok()])).rejects.toThrow("Invalid key"); });
});

it("a share needs a figure that was on the page", async () => {
  const q = { text: "guitar players", area: "Texas", unit: "people", base: 1000, national: 10000, nation: "the US" };
  expect(await findShare(says("no idea", "page"), q)).toBeNull();
});
