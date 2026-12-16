import { describe, expect, it } from "vitest";
import { accountsFromCsv } from "../../packages/core/src/csv";
import { diffSnapshots } from "../../packages/core/src/diff";

describe("Gemini leads, confirmed in core", () => {
  it("keeps leading zeros in ZIP-like codes", () => {
    const { accounts } = accountsFromCsv("company,zip,code,n,half\nFake Zip Co,02138,007,0,0.5\n");
    expect(accounts[0]!.fields).toEqual({ zip: "02138", code: "007", n: 0, half: 0.5 });
  });
  it("does not take a person's 'First Name' column as the company", () => {
    const { columns } = accountsFromCsv("First Name,Company Website\nAva,fakeco.example\n");
    expect(columns.name).toBe(-1);
    expect(accountsFromCsv("Contact name,Last Name,Company,Website\nAva,Doe,Fake Co,fakeco.example\n").columns).toEqual({ name: 2, domain: 3 });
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
