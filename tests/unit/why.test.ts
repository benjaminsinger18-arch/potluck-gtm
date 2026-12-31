import { describe, expect, it } from "vitest";
import { shortWhy, whyPicker } from "../../apps/web/src/lib/why";

describe("why, in five words", () => {
  const size = "+20 $250M–$10B in assets", biz = "+15 Half or more of lending is to businesses", roa = "+8 ROA under 0.5% (cost pressure)", merger = "+10 Merger in the last 2 years";
  it("never runs past five words", () => {
    for (const w of [size, biz, roa, merger]) expect(shortWhy(w.replace(/^\+\d+ /, "")).split(" ").length).toBeLessThanOrEqual(5);
    expect(shortWhy("Merger in the last 2 years")).toBe("Merger in last 2 years");
    expect(shortWhy("Half or more of lending is to businesses")).toBe("Half or more of lending");
  });
  it("shows what sets a company apart", () => {
    const rows = [{ why: [size, biz, merger] }, { why: [size, biz, roa] }, { why: [size, biz] }, { why: ["-5 Too far"] }], pick = whyPicker(rows);
    expect(rows.map(pick)).toEqual(["Merger in last 2 years", "ROA under 0.5%", "$250M–$10B in assets", ""]);
  });
});
