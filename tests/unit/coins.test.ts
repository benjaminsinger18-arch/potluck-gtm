import { expect, it } from "vitest";
import type { ScoredAccount } from "../../packages/core/src/index";
import { coinsOf } from "../../apps/web/src/lib/coins";

const s = (name: string, tier: string, fit: number) => ({ account: { id: name, name, fields: {}, lists: {}, updatedAt: "" }, tier, grade: undefined, fit, score: fit, why: [] }) as unknown as ScoredAccount;

it("gives better scores better coins, inside each group, best first", () => {
  const c = coinsOf([s("Low", "A", 80), s("Top", "A", 95), s("Mid", "A", 87), s("Only", "B", 60), s("Out", "EXCLUDED", 99), s("Dull", "C", 1), s("Bright", "C", 30)]);
  expect(c.map((x) => [x.name, x.metal, x.grade])).toEqual([["Top", "gold", 1], ["Mid", "gold", 2], ["Low", "gold", 3], ["Only", "silver", 1], ["Bright", "copper", 1], ["Dull", "copper", 3]]);
});
