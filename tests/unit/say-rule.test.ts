import { describe, expect, it } from "vitest";
import { pct, sayRule } from "../../apps/web/src/components/Fields";

const rule = (field: string, op: string, value: unknown) => sayRule({ id: "r", label: "r", points: 1, field, op, value } as never);

describe("percent traits read like a sentence", () => {
  it("the sign goes with the number", () => {
    expect(rule("loan_growth_pct", "gte", 10)).toBe("Loan growth, 1 year: 10% or more");
    expect(rule("loan_growth_pct", "between", [2, 8.5])).toBe("Loan growth, 1 year: 2% to 8.5%");
    expect(rule("loan_growth_pct", "exists", undefined)).toBe("Loan growth, 1 year: known");
  });
  it("ranges, open ends and words", () => {
    expect(pct("Late loans %", "8-14")).toEqual(["Late loans", "8-14%"]);
    expect(pct("Late loans %", "35+")).toEqual(["Late loans", "35%+"]);
    expect(pct("Late loans %", "unknown")).toEqual(["Late loans", "unknown"]);
    expect(pct("Branches", "10-19")).toEqual(["Branches", "10-19"]);
  });
});
