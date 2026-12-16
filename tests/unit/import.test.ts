import { describe, expect, it } from "vitest";
import { accountsFromCsv, accountsFromDomains, coerce, detectDelimiter, guessColumns, isHostname, nameId, rootDomain, toCsv, unguard, validDomain } from "@potluck/core";

describe("ids for names without a domain", () => {
  it("keeps Latin slugs unchanged", () => {
    expect(nameId("Kite Company")).toBe("n-kite-company");
    expect(nameId("Café Ünïcode, Inc.")).toBe("n-caf-n-code-inc");
    expect(nameId("🍀 Lucky Co")).toBe("n-lucky-co");
    expect(nameId("X")).toBe("n-x");
  });
  it("gives non-Latin and emoji names distinct, stable ids", () => {
    const names = ["漢字公司", "한국회사", "شركة الاختبار", "株式会社テスト", "Компания", "🍀", "🌵", "!!!"];
    const ids = names.map(nameId);
    expect(new Set(ids).size).toBe(names.length);
    expect(names.map(nameId)).toEqual(ids);
    expect(nameId("漢字公司")).toBe("n-漢字公司");
    expect(nameId("🍀")).toMatch(/^n-[0-9a-z]+$/);
  });
  it("import uses them", () => {
    const { accounts } = accountsFromCsv("company,domain\n漢字公司,\n한국회사,\n");
    expect(accounts.map((a) => a.id)).toEqual(["n-漢字公司", "n-한국회사"]);
  });
});

describe("numbers", () => {
  it("reads European thousands in ; files", () => {
    expect(detectDelimiter("a;b\n1;2")).toBe(";");
    const { accounts } = accountsFromCsv('﻿company;domain;employees;rate\nFjord;fjord.example;"1.200";"12,5"\nGale;gale.example;"1,200";1.5\n');
    expect(accounts[0]!.fields).toEqual({ employees: 1200, rate: 12.5 });
    expect(accounts[1]!.fields).toEqual({ employees: 1200, rate: 1.5 });
  });
  it("keeps decimals and US thousands in , files", () => {
    expect(coerce("12.5")).toBe(12.5);
    expect(coerce("1.200")).toBe(1.2);
    expect(coerce("1,200")).toBe(1200);
    expect(coerce("1,2,3")).toBe("1,2,3");
    expect(coerce("1.234.567,89", ";")).toBe(1234567.89);
  });
  it("leading zeros stay text, 0 and 0.5 are numbers", () => {
    expect(coerce("02138")).toBe("02138");
    expect(coerce("007")).toBe("007");
    expect(coerce("-007")).toBe("-007");
    expect(coerce("0")).toBe(0);
    expect(coerce("0.5")).toBe(0.5);
    expect(coerce("-50")).toBe(-50);
    expect(coerce("1e5")).toBe("1e5");
  });
});

describe("column guess", () => {
  it("never takes a person's name column as the company", () => {
    expect(guessColumns(["First Name", "Last Name", "Contact name", "Company Website"])).toEqual({ name: -1, domain: 3 });
    expect(guessColumns(["First Name", "Company Name (legal)", "Website"])).toEqual({ name: 1, domain: 2 });
    expect(guessColumns(["Account Owner", "Account Name"])).toEqual({ name: 1, domain: -1 });
    expect(guessColumns(["name", "domain"])).toEqual({ name: 0, domain: 1 });
  });
});

describe("domains", () => {
  it("drops values that aren't hostnames, keeps the company", () => {
    const { accounts } = accountsFromCsv("company,domain\nA,HTTP://WWW.UPPER.EXAMPLE/\nB,sub.deep.example.co.uk\nC,not a domain\nD,localhost\nE,192.168.1.1\nF,mailto:x@y.example\nG,ftp://files.example\nH,.example\n");
    expect(accounts.map((a) => a.domain ?? null)).toEqual(["upper.example", "example.co.uk", null, null, null, null, "files.example", null]);
    expect(accounts).toHaveLength(8);
  });
  it("strips userinfo and ports", () => {
    expect(rootDomain("https://user:pass@www.acme.example:8080/x")).toBe("acme.example");
    expect(rootDomain("user@acme.example")).toBe("acme.example");
    expect(validDomain("acme.example.")).toBe("acme.example");
  });
  it("validates hostnames", () => {
    for (const ok of ["acme.com", "münchen.de", "xn--mnchen-3ya.de", "a-b.co.uk"]) expect(isHostname(ok), ok).toBe(true);
    for (const bad of ["localhost", "1.1", "192.168.1.1", "not a domain", ".example", "a..b.com", "-a.com", "a.c0m"]) expect(isHostname(bad), bad).toBe(false);
  });
  it("Domains tab uses the same check", () => {
    expect(accountsFromDomains("acme.example\nlocalhost\n192.168.1.1\nmailto:x@y.example\nuser:pw@beta.example").map((a) => a.id)).toEqual(["acme.example", "beta.example"]);
  });
});

describe("export round trip", () => {
  it("undoes the formula guard on import", () => {
    expect(unguard("'=SUM(1) Co")).toBe("=SUM(1) Co");
    expect(unguard("'plain")).toBe("'plain");
    const csv = toCsv([["name", "domain", "employees"], ["=SUM(1) Co", "", 5], ["-Minus Co", "", 6], ["'Quoted", "", "-35"]]);
    const { accounts } = accountsFromCsv(csv);
    expect(accounts.map((a) => a.name)).toEqual(["=SUM(1) Co", "-Minus Co", "'Quoted"]);
    expect(accounts[2]!.fields.employees).toBe(-35);
  });
  it("reads lists back and skips computed columns", () => {
    const csv = toCsv([["name", "domain", "employees", "jobs", "tech", "potluck_tier", "potluck_score", "potluck_why"], ["Ember", "ember.example", 600, "Driver; Dispatcher", "sap", "A", 70, "+20 Size; +50 Fit"]]);
    const { accounts } = accountsFromCsv(csv);
    expect(accounts[0]).toEqual({ id: "ember.example", name: "Ember", domain: "ember.example", fields: { employees: 600 }, lists: { jobs: ["Driver", "Dispatcher"], tech: ["sap"] } });
  });
});
