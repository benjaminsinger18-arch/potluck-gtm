import type { Account, FieldValue } from "./types";
import { rootDomain } from "./match";

/** RFC 4180 CSV parser: quotes, escaped quotes, CRLF, embedded newlines, BOM. Auto-detects , ; or tab. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, "");
  const firstLine = src.split(/\r?\n/, 1)[0] ?? "";
  const counts = { ",": firstLine.split(",").length, ";": firstLine.split(";").length, "\t": firstLine.split("\t").length };
  const delim = (Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? ",") as string;
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    if (q) {
      if (ch === '"') { if (src[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += ch;
    } else if (ch === '"' && cell === "") q = true;
    else if (ch === delim) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}

/** Cells starting with = + - @ are prefixed with ' so spreadsheets don't run them as formulas (CSV injection). */
function safeCell(v: unknown): string {
  let s = v === null || v === undefined ? "" : String(v);
  if (typeof v !== "number" && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: unknown[][]): string {
  return rows.map((r) => r.map(safeCell).join(",")).join("\n") + "\n";
}

const NAME_KEYS = ["company", "company name", "account", "account name", "organization", "organisation", "org", "name"];
const DOMAIN_KEYS = ["domain", "website", "web", "url", "company domain", "site", "homepage"];

/** Columns read as lists, split on ";" or "|" (e.g. jobs: "Engineer; Designer"). */
export const LIST_KEYS = ["jobs", "tech", "mentions", "repos", "subdomains", "notes"];

export interface ColumnGuess { name: number; domain: number }

export function guessColumns(header: string[]): ColumnGuess {
  const h = header.map((x) => x.toLowerCase().trim());
  const find = (keys: string[]) => { for (const k of keys) { const i = h.indexOf(k); if (i >= 0) return i; } for (const k of keys) { const i = h.findIndex((x) => x.includes(k)); if (i >= 0) return i; } return -1; };
  return { name: find(NAME_KEYS), domain: find(DOMAIN_KEYS) };
}

function coerce(v: string): FieldValue {
  const t = v.trim();
  if (t === "") return "";
  if (/^-?\d+(\.\d+)?$/.test(t.replace(/,/g, "")) && t.length < 16) return Number(t.replace(/,/g, ""));
  return t;
}

export function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "x";
}

export function accountsFromCsv(text: string, guess?: Partial<ColumnGuess>): { accounts: Account[]; header: string[]; columns: ColumnGuess } {
  const rows = parseCsv(text);
  const header = (rows.shift() ?? []).map((h) => h.trim());
  const g = { ...guessColumns(header), ...guess };
  if (g.name < 0 && g.domain < 0) throw new Error("Could not find a company name or domain column. Add a header like 'company' or 'domain'.");
  const accounts: Account[] = [];
  for (const r of rows) {
    const domain = g.domain >= 0 ? rootDomain(r[g.domain]) : undefined;
    const name = (g.name >= 0 ? r[g.name]?.trim() : "") || domain || "";
    if (!name) continue;
    const fields: Account["fields"] = {};
    const lists: Record<string, string[]> = {};
    header.forEach((h, i) => {
      if (i === g.name || i === g.domain || !h) return;
      const key = h.toLowerCase();
      if (LIST_KEYS.includes(key)) { const l = (r[i] ?? "").split(/\s*[;|]\s*/).map((x) => x.trim()).filter(Boolean); if (l.length) lists[key] = l; }
      else fields[h] = coerce(r[i] ?? "");
    });
    accounts.push({ id: domain || `n-${slug(name)}`, name, domain: domain || undefined, fields, ...(Object.keys(lists).length ? { lists } : {}) });
  }
  return { accounts, header, columns: g };
}

/** Domains pasted one per line (or comma separated) → accounts. */
export function accountsFromDomains(text: string): Account[] {
  return [...new Set(text.split(/[\s,;]+/).map((d) => rootDomain(d)).filter((d) => /\.[a-z]{2,}$/.test(d)))]
    .map((d) => ({ id: d, name: d.split(".")[0]!.replace(/^\w/, (c) => c.toUpperCase()), domain: d, fields: {} }));
}
