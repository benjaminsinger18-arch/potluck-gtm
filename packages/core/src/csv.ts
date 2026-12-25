import type { Account, FieldValue } from "./types";
import { validDomain } from "./match";

export type Delimiter = "," | ";" | "\t";

/** The delimiter of a CSV text: whichever of , ; or tab splits the first line most. Those inside quotes don't count. */
export function detectDelimiter(text: string): Delimiter {
  const line = (text.replace(/^\uFEFF/, "").split(/\r?\n/, 1)[0] ?? "").replace(/"[^"]*"/g, "");
  const parts = (d: Delimiter) => line.split(d).length;
  return ([",", ";", "\t"] as Delimiter[]).sort((a, b) => parts(b) - parts(a))[0]!;
}

/** RFC 4180 CSV parser: quotes, escaped quotes, CRLF, embedded newlines, BOM. Auto-detects , ; or tab. */
export function parseCsv(text: string, delimiter?: Delimiter): string[][] {
  const src = text.replace(/^﻿/, "");
  const delim = delimiter ?? detectDelimiter(src);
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

/** Cells starting with = + - @ tab or CR are prefixed with ' so spreadsheets don't run them as formulas (CSV injection). Import undoes it. */
function safeCell(v: unknown): string {
  let s = v === null || v === undefined ? "" : String(v);
  if (typeof v !== "number" && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: unknown[][]): string {
  return rows.map((r) => r.map(safeCell).join(",")).join("\n") + "\n";
}

/** Undo the export's formula guard: "'=x" -> "=x". */
export function unguard(s: string): string {
  return /^'[=+\-@\t\r]/.test(s) ? s.slice(1) : s;
}

const NAME_KEYS = ["company", "company name", "account", "account name", "organization", "organisation", "organization name", "organisation name", "org", "name"];
const DOMAIN_KEYS = ["domain", "website", "web", "url", "company domain", "site", "homepage"];
const COMPANY_WORD = /\b(company|account|organi[sz]ation|business|employer)\b/;
const NOT_NAME = /\b(first|last|full|middle|contact|person|owner|id|size|type|website|domain|url|site|email|phone|industry|revenue|employees)\b/;

/** Columns read as lists, split on ";" or "|" (e.g. jobs: "Engineer; Designer"). Export writes them joined with "; ". */
export const LIST_KEYS = ["jobs", "tech", "mentions", "repos", "subdomains", "notes", "languages", "port_speeds", "role_emails", "keyword_hits", "filings"];

/** "# Employees" and "Total Assets USD" as "employees" and "total_assets_usd". */
export const fieldKey = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_+|_+$/g, "");
/** What CRMs call the columns the rules read. Any other column keeps its own name. */
const COLUMN_NAMES = new Map(Object.entries({
  employees: ["number_of_employees", "num_employees", "employee_count", "headcount", "company_size", "estimated_num_employees"],
  industry: ["company_industry", "primary_industry"],
  country: ["company_country", "country_region", "billing_country", "hq_country"],
  city: ["company_city", "billing_city", "hq_city"],
  state: ["company_state", "state_province", "state_region", "billing_state", "billing_state_province"],
}).flatMap(([name, also]) => [name, ...also].map((k): [string, string] => [k, name])));
/** The first real website in a cell. Some lists put two in one. */
const siteIn = (cell = "") => validDomain(cell) || cell.split(/[;,|\s]+/).map((d) => validDomain(d)).find(Boolean) || "";

/** Columns the app computes on export (group, score, ...). Import skips them so they don't come back as data. */
export const COMPUTED_PREFIX = "potluck_";

export interface ColumnGuess { name: number; domain: number }

export function guessColumns(header: string[]): ColumnGuess {
  const h = header.map((x) => x.toLowerCase().trim());
  const exact = (keys: string[]) => { for (const k of keys) { const i = h.indexOf(k); if (i >= 0) return i; } return -1; };
  const domainFuzzy = () => { for (const k of DOMAIN_KEYS) { const i = h.findIndex((x) => x.includes(k)); if (i >= 0) return i; } return -1; };
  // Fuzzy name: only company-like headers ("Company (legal)", "Account Name"), never "First Name" or "Company Website".
  const nameFuzzy = () => h.findIndex((x) => COMPANY_WORD.test(x) && !NOT_NAME.test(x));
  const name = exact(NAME_KEYS);
  const domain = exact(DOMAIN_KEYS);
  return { name: name >= 0 ? name : nameFuzzy(), domain: domain >= 0 ? domain : domainFuzzy() };
}

const NUM_PLAIN = /^-?\d+(\.\d+)?$/;
const NUM_US = /^-?\d{1,3}(,\d{3})+(\.\d+)?$/;
const NUM_EU = /^-?\d{1,3}(\.\d{3})+(,\d+)?$/;
const NUM_EU_DECIMAL = /^-?\d+,\d+$/;

/** Text to number where it clearly is one. In ";" files "1.200" is 1200 and "12,5" is 12.5. Leading zeros ("02138") stay text. */
export function coerce(v: string, delim: Delimiter = ","): FieldValue {
  const t = v.trim();
  if (t === "") return "";
  if (t.length >= 16 || /^-?0\d/.test(t)) return t;
  let n: string | null = null;
  if (delim === ";" && NUM_EU.test(t)) n = t.replace(/\./g, "").replace(",", ".");
  else if (NUM_US.test(t)) n = t.replace(/,/g, "");
  else if (NUM_PLAIN.test(t)) n = t;
  else if (delim === ";" && NUM_EU_DECIMAL.test(t)) n = t.replace(",", ".");
  return n === null ? t : Number(n);
}

export function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "x";
}

/** Short stable hash (FNV-1a, base 36). */
function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36);
}

/**
 * Id for a company without a domain. Latin names keep their old a-z0-9 slug. Names with other scripts
 * (Arabic, CJK, Korean...) keep their letters; names with no letters at all (emoji) get a hash.
 */
export function nameId(name: string): string {
  const n = name.normalize("NFKC").trim().toLowerCase();
  if (!/[\p{L}\p{N}]/u.test(n.replace(/[\p{Script=Latin}0-9]/gu, ""))) {
    const s = slug(name);
    if (s !== "x" || /x/i.test(name)) return `n-${s}`;
    return `n-${hash(n)}`;
  }
  const u = Array.from(n.replace(/[^\p{L}\p{N}\p{M}]+/gu, "-").replace(/^-|-$/g, "")).slice(0, 60).join("");
  return `n-${u}`;
}

export function accountsFromCsv(text: string, guess?: Partial<ColumnGuess>): { accounts: Account[]; header: string[]; columns: ColumnGuess } {
  const delim = detectDelimiter(text);
  const rows = parseCsv(text, delim).map((r) => r.map(unguard));
  const header = (rows.shift() ?? []).map((h) => h.trim());
  const g = { ...guessColumns(header), ...guess };
  if (g.name < 0 && g.domain < 0) throw new Error("Could not find a company name or domain column. Add a header like 'company' or 'domain'.");
  const accounts: Account[] = [];
  for (const r of rows) {
    const domain = g.domain >= 0 ? siteIn(r[g.domain]) : "";
    const name = (g.name >= 0 ? r[g.name]?.trim() : "") || domain || "";
    if (!name) continue;
    const fields: Account["fields"] = {};
    const lists: Record<string, string[]> = {};
    header.forEach((h, i) => {
      if (i === g.name || i === g.domain || !h) return;
      const key = h.toLowerCase();
      if (key.startsWith(COMPUTED_PREFIX)) return;
      if (LIST_KEYS.includes(key)) { const l = (r[i] ?? "").split(/[;|]/).map((x) => x.trim()).filter(Boolean); if (l.length) lists[key] = l; return; }
      const k = COLUMN_NAMES.get(fieldKey(h)) ?? h, had = fields[k];
      if (had === undefined || had === "") fields[k] = coerce(r[i] ?? "", delim); // of two columns for one thing, the first filled one counts
    });
    accounts.push({ id: domain || nameId(name), name, domain: domain || undefined, fields, ...(Object.keys(lists).length ? { lists } : {}) });
  }
  return { accounts, header, columns: g };
}

/** Domains pasted one per line (or comma separated) → accounts. */
export function accountsFromDomains(text: string): Account[] {
  return [...new Set(text.split(/[\s,;]+/).map((d) => validDomain(d)).filter(Boolean))]
    .map((d) => ({ id: d, name: d.split(".")[0]!.replace(/^\w/, (c) => c.toUpperCase()), domain: d, fields: {} }));
}
