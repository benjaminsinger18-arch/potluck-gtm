// Turns the NCUA's quarterly call report files into apps/web/public/credit-unions.json.
// Usage: node scripts/credit-unions.mjs <folder with the unzipped files>. The zip is free at ncua.gov, "Call Report Quarterly Data".
import fs from "node:fs";
import path from "node:path";

const dir = process.argv[2];
if (!dir) { console.error("Give the folder with the unzipped files."); process.exit(1); }

function rows(file) {
  const t = fs.readFileSync(path.join(dir, file), "latin1"), out = [];
  let row = [], cell = "", q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell.replace(/\r$/, "")); out.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) out.push([...row, cell]);
  const head = out.shift().map((h) => h.toUpperCase());
  return out.filter((r) => r.length === head.length).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i].trim()])));
}
const by = (file) => new Map(rows(file).map((r) => [r.CU_NUMBER, r]));
const nice = (s) => (s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s.'/&-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()).replace(/'S\b/g, "'s") : s);

const main = new Map(rows("Credit Union Branch Information.txt").filter((r) => r.MAINOFFICE === "Yes").map((r) => [r.CU_NUMBER, r]));
const [a, b, c, l] = ["FS220.txt", "FS220A.txt", "FS220C.txt", "FS220L.txt"].map(by), trade = new Map();
for (const r of rows("TradeNames.txt")) trade.set(r.CU_NUMBER, [...(trade.get(r.CU_NUMBER) ?? []), r.TRADENAME]);
const units = rows("FOICU.txt"), num = (r, k) => { const n = Number(r?.[k]); return Number.isFinite(n) ? n : 0; };
const [m, d, y] = units[0].CYCLE_DATE.split(" ")[0].split("/");
const out = units.map((u) => {
  const k = u.CU_NUMBER, o = main.get(k), loans = num(a.get(k), "ACCT_025B");
  // Other names it goes by, only when they differ from the registered one.
  const names = [...new Set([o?.SITENAME, ...(trade.get(k) ?? [])].filter((n) => n && n.toLowerCase() !== u.CU_NAME.toLowerCase() && !/^(?:main|corporate|head)?\s*(?:office|branch|hq)$/i.test(n)))];
  return [Number(k), u.CU_NAME, names.join("|"), nice(o?.PHYSICALADDRESSCITY || u.CITY), u.STATE, o?.PHONENUMBER.replace(/\D/g, "") ?? "", Number(u.YEAR_OPENED) || 0,
    num(a.get(k), "ACCT_083"), num(a.get(k), "ACCT_010"), num(a.get(k), "ACCT_018"), loans, num(a.get(k), "ACCT_041B"), num(l.get(k), "ACCT_400T1"),
    num(b.get(k), "ACCT_564A") + num(b.get(k), "ACCT_564B"), num(c.get(k), "ACCT_566"), num(b.get(k), "ACCT_661A")];
});
const file = new URL("../apps/web/public/credit-unions.json", import.meta.url);
fs.writeFileSync(file, JSON.stringify({ date: `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`, rows: out }).replace(/\],\[/g, "],\n["));
console.log(out.length, "credit unions,", out.filter((r) => r[5].length === 10).length, "with a phone,", Math.round(fs.statSync(file).size / 1024), "KB");
