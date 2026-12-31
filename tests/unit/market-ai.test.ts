import { describe, expect, it } from "vitest";
import { DISCOVERERS, MARKET_HOSTS, PLACE_HOSTS } from "@potluck/sources";

import { parseBackup } from "../../apps/web/src/lib/backup";
import { freshWorkspace } from "../../apps/web/src/lib/workspace";
import { CONNECT_HOSTS } from "../../apps/web/csp";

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
