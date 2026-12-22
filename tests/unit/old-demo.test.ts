import { describe, expect, it } from "vitest";
import { PACKS } from "@potluck/core";
import { parseBackup } from "../../apps/web/src/lib/backup";
import { dropOldDemo } from "../../apps/web/src/lib/old-demo";
import { freshWorkspace } from "../../apps/web/src/lib/workspace";
import { hintsFor, DEFAULT_HINTS } from "../../apps/web/src/lib/hints";

describe("old demo companies", () => {
  const acc = (name: string, domain: string) => ({ id: domain, name, domain, fields: {}, lists: {} });
  it("go from a saved workspace with everything about them; real ones stay", () => {
    const [demo, mine, near] = [acc("Copperleaf Manufacturing", "copperleaf.example"), acc("Mine", "mine.com"), acc("Copperleaf", "copperleaf.com")];
    const ev = (id: string) => ({ at: "2026-12-22", accountId: id, accountName: id, kind: "changed" as const, detail: "" });
    const ws = { ...freshWorkspace(), accounts: [demo, mine, near], events: [ev(demo.id), ev(mine.id)], customers: [{ name: "Copperleaf", domain: "copperleaf.example" }, { name: "Mine" }], snapshots: [{ at: "2026-12-22", accounts: [demo, mine] }] };
    const out = dropOldDemo(ws);
    expect(out.accounts.map((a) => a.id)).toEqual(["mine.com", "copperleaf.com"]);
    expect(out.events.map((e) => e.accountId)).toEqual(["mine.com"]);
    expect(out.customers).toEqual([{ name: "Mine" }]);
    expect(out.snapshots[0]!.accounts.map((a) => a.id)).toEqual(["mine.com"]);
    expect(parseBackup(ws)!.accounts).toHaveLength(2);
  });
  it("leaves a workspace without them untouched", () => {
    const ws = { ...freshWorkspace(), accounts: [acc("Mine", "mine.com")] };
    expect(dropOldDemo(ws)).toBe(ws);
    expect(freshWorkspace().accounts).toEqual([]);
  });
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
