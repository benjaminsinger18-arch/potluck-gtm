import { groupOf, sayName, sortByGroup, type ScoredAccount } from "@potluck/core";

export type Metal = "gold" | "silver" | "copper";
/** 1 is worth the most. */
export type Grade = 1 | 2 | 3;
export interface Coin { id: string; metal: Metal; grade: Grade; score: number; name: string; domain?: string }

const METAL = { A: "gold", B: "silver", C: "copper" } as const;
export const GRADE_NAME: Record<Metal, Record<Grade, string>> = {
  gold: { 1: "24 karat", 2: "18 karat", 3: "14 karat" },
  silver: { 1: "Fine silver", 2: "Sterling", 3: "Coin silver" },
  copper: { 1: "Bright copper", 2: "Bronze", 3: "Rough copper" },
};

/** One coin per company, best first. Each group's scores are cut in three, so the best of the gold is 24 karat. Customers and excluded ones get no coin. */
export function coinsOf(list: ScoredAccount[]): Coin[] {
  const rows = sortByGroup(list.filter((s) => groupOf(s) in METAL)), span = new Map<string, [number, number]>();
  for (const s of rows) { const g = groupOf(s), [lo, hi] = span.get(g) ?? [s.fit, s.fit]; span.set(g, [Math.min(lo, s.fit), Math.max(hi, s.fit)]); }
  return rows.map((s) => {
    const g = groupOf(s) as keyof typeof METAL, [lo, hi] = span.get(g)!, down = hi === lo ? 0 : (hi - s.fit) / (hi - lo);
    return { id: s.account.id, metal: METAL[g], grade: down <= 1 / 3 ? 1 : down <= 2 / 3 ? 2 : 3, score: s.fit, name: sayName(s.account.name), domain: s.account.domain };
  });
}
export const lettersOf = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => [...w][0] ?? "").join("").toUpperCase();
