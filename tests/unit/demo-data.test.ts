import { describe, expect, it } from "vitest";
import { PACKS, scoreAll } from "@potluck/core";
import { PACK_DEMOS } from "../../apps/web/src/lib/demo-data";
import { hintsFor, DEFAULT_HINTS } from "../../apps/web/src/lib/hints";

describe("per-pack demo data", () => {
  for (const p of PACKS.filter((x) => PACK_DEMOS[x.id])) {
    it(`${p.id}: shows groups A, B and C on fictional .example domains`, () => {
      const rows = PACK_DEMOS[p.id]!;
      const accounts = rows.map((a) => ({ ...a, id: a.domain! }));
      const tiers = new Set(scoreAll(accounts, p.scoring).map((s) => s.tier));
      expect([...tiers].sort()).toEqual(["A", "B", "C"]);
      expect(rows.every((a) => /^[a-z]+\.example$/.test(a.domain ?? ""))).toBe(true);
      expect(new Set(rows.map((a) => a.domain)).size).toBe(rows.length);
    });
  }
});

describe("setup hints", () => {
  it("every pack has its own hints, short and without em dashes", () => {
    for (const p of PACKS) {
      const h = hintsFor(p.id);
      expect(h).not.toBe(DEFAULT_HINTS);
      for (const v of Object.values(h)) { expect(v.length).toBeLessThanOrEqual(60); expect(v).not.toContain("—"); }
    }
  });
});
