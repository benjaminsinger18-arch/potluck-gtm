import { describe, expect, it } from "vitest";
import { accountsFromCsv } from "../../packages/core/src/csv";
import { diffSnapshots } from "../../packages/core/src/diff";

describe("Gemini leads, confirmed in core", () => {
  it.fails("keeps leading zeros in ZIP-like codes", () => {
    const { accounts } = accountsFromCsv("company,zip\nFake Zip Co,02138\n");
    expect(accounts[0]!.fields.zip).toBe("02138");
  });
  it.fails("does not take a person's 'First Name' column as the company", () => {
    const { columns } = accountsFromCsv("First Name,Company Website\nAva,fakeco.example\n");
    expect(columns.name).toBe(-1);
  });
});

describe("Changes: values that differ only in form", () => {
  const acc = (v: unknown) => [{ id: "fake.example", name: "Fake", domain: "fake.example", fields: { flag: v as never } }];
  it("reports true → false as changed, not 'decreased'", () => {
    const ev = diffSnapshots(acc(true), acc(false), "2026-12-15");
    expect(JSON.stringify(ev)).not.toMatch(/decreas/i);
    expect(ev.map((e) => e.kind)).toEqual(["changed"]);
  });
  it("does not hide '05' → '5'", () => {
    expect(diffSnapshots(acc("05"), acc("5"), "2026-12-15").map((e) => e.kind)).toEqual(["changed"]);
  });
});
