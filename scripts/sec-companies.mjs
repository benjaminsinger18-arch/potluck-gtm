// Writes apps/web/public/sec-companies.json from SEC's public list of listed companies: number, ticker, name.
// Run it now and then: node scripts/sec-companies.mjs
import fs from "node:fs";
const r = await fetch("https://www.sec.gov/files/company_tickers.json", { headers: { "user-agent": "potluck-gtm" } });
if (!r.ok) { console.error(`SEC said ${r.status}. The old list stays.`); process.exit(1); }
const seen = new Set(), rows = [];
for (const c of Object.values(await r.json())) if (!seen.has(c.cik_str)) { seen.add(c.cik_str); rows.push([c.cik_str, c.ticker, c.title]); }
if (rows.length < 5000) throw new Error(`Only ${rows.length} companies. The old list stays.`);
fs.writeFileSync("apps/web/public/sec-companies.json", JSON.stringify({ date: new Date().toISOString().slice(0, 10), rows }));
console.log(rows.length, "companies");
