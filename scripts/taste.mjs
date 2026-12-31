// The taste agent: looks at every page of the sample, in light, dark and on a phone, and says what looks bad.
// Usage: GEMINI_API_KEY=... node scripts/taste.mjs http://127.0.0.1:4330 [out-dir]
// It opens the made-up sample only, so no real company or person is ever in a picture it sends.
import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

const base = process.argv[2] ?? "http://127.0.0.1:4330", out = process.argv[3] ?? "qa-out/taste", key = process.env.GEMINI_API_KEY, MODEL = process.env.TASTE_MODEL ?? "gemini-3.5-flash-lite";
if (!key) throw new Error("Set GEMINI_API_KEY");
fs.mkdirSync(out, { recursive: true });
const PAGES = ["dashboard", "find", "market", "lookalike", "prospects", "makers", "accounts", "signals", "drafts", "settings", "playbook", "scoring"];
const LOOKS = [{ id: "dark", w: 1440, h: 900, dark: true }, { id: "light", w: 1440, h: 900 }, { id: "phone", w: 390, h: 844, dark: true }];

const RULES = `You are the design director for Potluck, a tool that finds companies worth selling to. Theme: gold prospecting, quiet and corporate, never a game.
The owner's taste, which outranks yours:
- LOVES: the front page. One strong golden painting, one short line, one gold button, calm everywhere else.
- Paintings only on the front page and the Dashboard. Working pages stay plain, and that is on purpose: never ask for art, gradients or decoration there.
- HATES: cartoonish or game-like things, clashing colors, clutter, a picture on everything, blurry backgrounds, too many words, uneven spacing, cut-off text.
- Gold is for one main button, the active item and group A. Groups are gold, silver and bronze.
- Bar: Linear, Attio, Mercury. Dense but calm tables, clear order of importance, things lined up.
Judge only what you can see. Name the exact element and a concrete fix (size, color, spacing, alignment, words). Do not invent problems: an empty list is a good answer. The bar at the top about sample data is expected.
Answer as JSON: {"score": 1-10, "verdict": "one sentence", "problems": [{"where": "", "problem": "", "fix": "", "severity": "high|medium|low"}]}`;

const pic = (f) => ({ inline_data: { mime_type: "image/png", data: fs.readFileSync(f).toString("base64") } });
async function ask(parts) {
  for (let i = 0; i < 5; i++) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, { method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key }, body: JSON.stringify({ contents: [{ parts }], generationConfig: { temperature: 0.2, responseMimeType: "application/json" } }) });
    if (r.ok) { const j = await r.json(); try { return JSON.parse(j.candidates[0].content.parts.map((p) => p.text ?? "").join("")); } catch { continue; } }
    if (r.status !== 429 && r.status < 500) throw new Error(`${r.status} ${(await r.text()).slice(0, 200)}`);
    await new Promise((s) => setTimeout(s, 15000 * (i + 1)));
  }
  throw new Error("No answer");
}

const b = await chromium.launch(), shots = [];
for (const l of LOOKS) {
  const p = await b.newPage({ viewport: { width: l.w, height: l.h }, reducedMotion: "reduce" });
  if (l.dark) await p.addInitScript(() => localStorage.setItem("potluck-theme", "dark"));
  const snap = async (n) => { const f = path.join(out, `${n}-${l.id}.png`); await p.screenshot({ path: f }); shots.push({ n, look: l.id, f }); };
  await p.goto(base); await p.getByRole("button", { name: "See the sample" }).waitFor(); await p.waitForTimeout(1200); await snap("front-page");
  await p.getByRole("button", { name: "See the sample" }).click(); await p.waitForTimeout(2500); await p.keyboard.press("Escape");
  for (const r of PAGES) { await p.goto(`${base}/#/${r}`); await p.waitForTimeout(1500); await snap(r); }
  await p.goto(`${base}/#/prospects`); await p.waitForTimeout(800);
  for (const [n, name] of [["call-popup", /^Call Penobscot/], ["email-popup", /^Email Penobscot/]]) { await p.getByRole("button", { name }).first().click(); await p.waitForTimeout(900); await snap(n); await p.keyboard.press("Escape"); await p.waitForTimeout(400); }
  await p.getByRole("row", { name: /^Penobscot/ }).click({ position: { x: 20, y: 20 } }); await p.waitForTimeout(1200); await snap("company-panel"); await p.close();
}
await b.close();

// The owner's own calls, so it grades the way they do.
const good = path.join(out, "front-page-dark.png"), bad = (process.env.TASTE_BAD ?? "").split(",").filter((f) => f && fs.existsSync(f));
const teach = [{ text: RULES }, { text: "The owner said this one looks good (about a 9):" }, pic(good), ...bad.flatMap((f) => [{ text: "The owner rejected this one (about a 3):" }, pic(f)])];
const all = [];
for (const s of shots) {
  try { const a = await ask([...teach, { text: `Now judge this one: ${s.n}, ${s.look === "phone" ? "on a phone" : `${s.look} mode, on a computer`}.` }, pic(s.f)]); all.push({ ...s, ...a }); console.log(`${a.score}  ${s.n} ${s.look}: ${a.verdict}`); }
  catch (e) { console.log(`?  ${s.n} ${s.look}: ${e.message}`); }
  await new Promise((r) => setTimeout(r, 4500)); // the free plan's pace
}
all.sort((a, b2) => a.score - b2.score);
fs.writeFileSync(path.join(out, "report.json"), JSON.stringify(all, null, 1));
const n = { high: 0, medium: 1, low: 2 };
console.log("\nWhat to fix, worst first");
for (const a of all) for (const p of (a.problems ?? []).filter((x) => x.severity !== "low").sort((x, y) => n[x.severity] - n[y.severity])) console.log(`[${p.severity}] ${a.n} ${a.look} | ${p.where}: ${p.problem} -> ${p.fix}`);
console.log(`\nAverage ${(all.reduce((t, a) => t + a.score, 0) / all.length).toFixed(1)} over ${all.length} of ${shots.length} pictures`);
