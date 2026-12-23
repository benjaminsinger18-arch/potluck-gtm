import { describe, expect, it } from "vitest";
import { getPack, scoreAll } from "@potluck/core";
import { fillFrom, loadNetworks, matchOwn, networkAccounts, type PdbData } from "@potluck/sources";

const net = (id: number, org_id: number, o = {}) => ({ id, org_id, name: `Net ${id}`, asn: 64500 + id, website: "", info_type: "Cable/DSL/ISP", info_traffic: "", info_prefixes4: 50, ix_count: 2, fac_count: 1, ...o });
const data: PdbData = {
  nets: [net(1, 1, { ix_count: 1 }), net(2, 1, { ix_count: 9, website: "https://www.valley.example/about" }), net(3, 2, { info_type: "Route Server" }), net(4, 3, { info_type: "", info_prefixes4: 1 }), net(5, 5, { ix_count: 90, fac_count: 60 })],
  orgs: [{ id: 1, name: "Valley Fiber, LLC", website: "", city: "Fresno, ", state: "california" }, { id: 2, name: "Some IX", website: "", city: "", state: "" }, { id: 3, name: "Jane Doe", website: "", city: "", state: "ZZ" }, { id: 5, name: "Mega Carrier", website: "mega.example", city: "", state: "NY" }],
  facs: [{ org_id: 4, org_name: "Colo\u0000 Barn", website: "http://colobarn.example", city: "Reno", state: "NV" }, { org_id: 4, org_name: "Colo Barn", website: "", city: "Reno", state: "NV" }],
  fast: [{ net_id: 2, speed: 400000, created: "2020-01-01T00:00:00Z" }],
  fresh: [{ net_id: 1, speed: 10000, created: "2026-12-01T00:00:00Z" }, { net_id: 2, speed: 100000, created: "2026-12-01T00:00:00Z" }],
};

describe("networks", () => {
  const list = networkAccounts(data), by = (n: string) => list.find((a) => a.name === n)!;
  it("one row per owner, with its best port, new ports and place", () => {
    expect(list.map((a) => a.name).sort()).toEqual(["Colo Barn", "Jane Doe", "Mega Carrier", "Valley Fiber, LLC"]);
    expect(by("Valley Fiber, LLC")).toMatchObject({ domain: "valley.example", fields: { net_type: "Cable/DSL/ISP", city: "Fresno", state: "CA", asn: 64502, footprint: 10, max_port_g: 400, new_ports: 2 } });
    expect(by("Colo Barn").fields).toMatchObject({ net_type: "Data center", footprint: 2, state: "NV" });
    expect(by("Jane Doe").fields.personal).toBe(true);
    expect(by("Jane Doe").fields).not.toHaveProperty("state");
    expect(by("Valley Fiber, LLC").fields).not.toHaveProperty("personal");
  });
  it("ranks an upgrading network over a hobby one, and sets the huge ones apart", () => {
    const s = scoreAll(list, getPack("infra-network").scoring), tier = (n: string) => s.find((x) => x.account.name === n)!.tier;
    expect(tier("Valley Fiber, LLC")).toBe("A");
    expect(tier("Jane Doe")).toBe("C");
    expect(tier("Mega Carrier")).toBe("ENTERPRISE");
  });
  it("finds yours by website or exact name only, and never overwrites what you typed", () => {
    const at = "", own = [{ id: "a", name: "VALLEY FIBER INC", fields: { city: "Clovis", state: "" }, updatedAt: at }, { id: "b", name: "Other", domain: "www.colobarn.example", fields: {}, updatedAt: at }, { id: "c", name: "Mega", fields: {}, updatedAt: at }];
    const m = matchOwn(list, own);
    expect([...m]).toEqual([["pdb-1", "a"], ["pdb-4", "b"]]);
    expect(fillFrom(own[0]!, by("Valley Fiber, LLC"))).toMatchObject({ id: "a", name: "VALLEY FIBER INC", domain: "valley.example", fields: { city: "Clovis", state: "CA", max_port_g: 400 } });
    expect(matchOwn(list, []).size).toBe(0);
  });
  it("asks for US lists only, and fails loudly on a bad answer", async () => {
    const urls: string[] = [];
    const ok = (async (u: string) => { urls.push(u); return Response.json({ data: [] }); }) as unknown as typeof fetch;
    expect(await loadNetworks({ fetch: ok }, Date.UTC(2026, 11, 22))).toEqual([]);
    expect(urls).toHaveLength(5);
    expect(urls.some((u) => u.includes("created__gte=2026-06-01"))).toBe(true);
    await expect(loadNetworks({ fetch: (async () => Response.json({ meta: {} })) as unknown as typeof fetch })).rejects.toThrow("no list");
  });
});
