import { beforeEach, describe, expect, it, vi } from "vitest";
import { DISCOVERERS, MARKET_HOSTS, PLACE_HOSTS } from "@potluck/sources";
import { channelsFor, parseMarket } from "@potluck/core";

const reply = vi.hoisted(() => ({ text: "" }));
vi.mock("../../apps/web/src/lib/ai", () => ({ runPrompt: async () => reply.text }));
import { aiCategories, aiChannels, aiShare } from "../../apps/web/src/lib/marketAi";
import { parseBackup } from "../../apps/web/src/lib/backup";
import { freshWorkspace } from "../../apps/web/src/lib/workspace";
import { CONNECT_HOSTS } from "../../apps/web/csp";

const ws = freshWorkspace();
beforeEach(() => { reply.text = ""; });

describe("AI help stays inside the lines", () => {
  it("keeps only business types Find knows", async () => {
    reply.text = 'Sure:\n```json\n["vet","made-up","vet",7]\n```';
    expect((await aiCategories(ws, "animal people")).map((c) => c.id)).toEqual(["vet"]);
    reply.text = "I can't"; expect(await aiCategories(ws, "x")).toEqual([]);
  });
  it("accepts only a sane share", async () => {
    reply.text = '{"low": 5, "high": 12}'; expect(await aiShare(ws, "x", "households")).toEqual({ low: 5, high: 12 });
    for (const bad of ["{}", '{"low": 20, "high": 5}', '{"low": 5, "high": 500}', '{"low": "a", "high": 5}', '{"low": null, "high": null}', "no idea"]) { reply.text = bad; expect(await aiShare(ws, "x", "households"), bad).toBeNull(); }
  });
  it("keeps the same channels and drops invented numbers", async () => {
    const q = parseMarket("pet owners in Ohio"), ch = channelsFor(q);
    reply.text = JSON.stringify([{ name: ch[1]!.name, first: "Visit the dog park on Saturday" }, { name: ch[0]!.name, first: "Reach 90000 buyers" }, { name: "TikTok", first: "x" }]);
    const out = await aiChannels(ws, q, ch);
    expect(out.map((c) => c.name)).toEqual([ch[1]!.name, ch[0]!.name, ch[2]!.name]);
    expect(out[0]!.first).toBe("Visit the dog park on Saturday");
    expect(out[1]).toEqual(ch[0]);
    reply.text = "sorry"; expect(await aiChannels(ws, q, ch)).toEqual(ch);
  });
});

describe("workspace", () => {
  it("opens a backup made before Find and Market, with every new source off", () => {
    const { finders: _f, searches: _s, fit: _w, ...old } = freshWorkspace();
    expect(parseBackup(JSON.parse(JSON.stringify(old)))).toMatchObject({ finders: [], searches: [], fit: { phone: 30 } });
  });
  it("drops broken saved searches", () => {
    const good = { id: "a", what: "vets", place: { label: "X", lat: 1, lon: 2, country: "US", big: false }, miles: 5, at: "2026-12-22", seen: [], from: [] };
    expect(parseBackup({ ...freshWorkspace(), searches: [good, { id: "b" }] })!.searches).toEqual([good]);
  });
  it("the page's own rules allow every browser source", () => {
    for (const h of [...PLACE_HOSTS, ...MARKET_HOSTS, ...DISCOVERERS.filter((d) => d.browser).flatMap((d) => d.hosts)]) expect(CONNECT_HOSTS.join(" "), h).toContain(h);
  });
});
