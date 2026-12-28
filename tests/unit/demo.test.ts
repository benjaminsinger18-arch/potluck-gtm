import { describe, expect, it } from "vitest";
import { demoWorkspace } from "../../apps/web/src/lib/demo";
import { scoreAll } from "../../packages/core/src/index";

const ws = demoWorkspace(new Date("2026-12-28T15:00:00Z"));

describe("the sample data", () => {
  it("can't reach a real person: made-up numbers, and email at the company's own unregistered address", () => {
    for (const a of ws.accounts) {
      expect(a.domain).toMatch(/^[a-z]+\.bank$/);
      if (a.fields.phone) expect(a.fields.phone).toMatch(/^\(\d{3}\) 555-01\d\d$/);
      if (a.fields.email) expect(String(a.fields.email).endsWith(`@${a.domain}`)).toBe(true);
    }
    expect(new Set(ws.accounts.map((a) => a.id)).size).toBe(ws.accounts.length);
  });

  it("adds up like a real bank's report", () => {
    for (const { fields: f, name } of ws.accounts) {
      const n = (k: string) => Number(f[k]);
      expect(n("deposits_usd"), name).toBeLessThan(n("total_assets_usd"));
      expect(n("business_loans_usd"), name).toBeLessThan(n("deposits_usd"));
      const perPerson = n("total_assets_usd") / n("employees") / 1e6;
      expect(perPerson, name).toBeGreaterThan(3);
      expect(perPerson, name).toBeLessThan(12);
    }
  });

  it("has good fits, poor fits, changes, and finished drafts", () => {
    const groups = scoreAll(ws.accounts, ws.config, { customers: ws.customers, excludes: [] }).filter((s) => s.account.prospect).map((s) => s.tier);
    for (const g of ["A", "B", "C"]) expect(groups.filter((x) => x === g).length, g).toBeGreaterThan(1);
    expect(ws.events.length).toBeGreaterThan(3);
    for (const d of ws.drafts) expect(d.subject + d.body, d.accountId).not.toMatch(/\{\{|\[verify|undefined|NaN/);
    expect(ws.drafts.some((d) => d.replied)).toBe(true);
  });
});
