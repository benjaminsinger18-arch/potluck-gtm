// The taste agent: looks at every page of the sample, in light, dark and on a phone, and says what looks bad.
// Usage: GEMINI_API_KEY=... node scripts/taste.mjs http://127.0.0.1:4330 [out-dir]
// It opens the made-up sample only, so no real company or person is ever in a picture it sends.
import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

const base = process.argv[2] ?? "http://127.0.0.1:4330", out = process.argv[3] ?? "qa-out/taste", key = process.env.GEMINI_API_KEY, MODELS = (process.env.TASTE_MODEL ?? "gemini-3.5-flash,gemini-3.5-flash-lite").split(",");
if (!key) throw new Error("Set GEMINI_API_KEY");
fs.mkdirSync(out, { recursive: true });
const PAGES = ["dashboard", "find", "market", "lookalike", "prospects", "makers", "accounts", "signals", "drafts", "settings", "playbook", "scoring"];
const LOOKS = [{ id: "dark", w: 1440, h: 900, dark: true }, { id: "light", w: 1440, h: 900 }, { id: "phone", w: 390, h: 844, dark: true }];

const RULES = `You are a strict design director looking at ONE screenshot of a web app that helps salespeople find companies. The bar is Linear, Attio and Mercury.
Report only flaws you can point at in this picture: text cut off or overlapping, things not lined up, uneven gaps, text too small or too faint to read, clashing colors, two things fighting for attention, big empty areas that look unfinished, words that repeat or confuse, anything childish.
Known and fine, never report: light and dark mode both exist; the strip on top about sample data; names cut with "…" in narrow table cells; gold, silver and bronze marks for groups; content that continues below the edge of the screen; plain pages without pictures.
For each flaw quote the words nearest to it, exactly as printed. No flaw is a good answer. Give 10 for something Linear would ship, 7 for fine but ordinary, 4 for amateur.
Answer as JSON: {"score": 1-10, "verdict": "one sentence", "problems": [{"near": "exact words on screen", "problem": "", "fix": "concrete change", "severity": "high|medium|low"}]}`;
const CHECK = (p) => `Look closely at this screenshot. Someone claims, near the words "${p.near}": "${p.problem}". Is it plainly true in the picture, and would a designer care? Default to no when unsure. Answer as JSON: {"real": true|false, "why": "short"}`;

const pic = (f) => ({ inline_data: { mime_type: "image/png", data: fs.readFileSync(f).toString("base64") } });
async function ask(parts) {
  let why = "";
  for (let i = 0; i < 6; i++) {
    const model = MODELS[i % MODELS.length];
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { method: "POST", signal: AbortSignal.timeout(60000), headers: { "content-type": "application/json", "x-goog-api-key": key }, body: JSON.stringify({ contents: [{ parts }], generationConfig: { temperature: 0.2, responseMimeType: "application/json" } }) });
      if (r.ok) return JSON.parse((await r.json()).candidates[0].content.parts.map((p) => p.text ?? "").join(""));
      why = `${model} ${r.status}`;
    } catch (e) { why = `${model} ${e.message}`; }
    await new Promise((s) => setTimeout(s, 6000));
  }
  throw new Error(why);
}

const rest = () => new Promise((r) => setTimeout(r, Number(process.env.TASTE_PAUSE ?? 4500))); // the free plan's pace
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

const all = [];
for (const s of shots) {
  try { const a = await ask([{ text: RULES }, pic(s.f), { text: `This is "${s.n}", ${s.look === "phone" ? "on a phone" : `${s.look} mode on a computer`}.` }]), real = [];
    // Every complaint has to survive a second look, or it is dropped.
    for (const p of (a.problems ?? []).filter((x) => x.severity !== "low")) { await rest(); if ((await ask([pic(s.f), { text: CHECK(p) }])).real) real.push(p); }
    a.problems = real; all.push({ ...s, ...a }); console.log(`${a.score}  ${s.n} ${s.look}: ${a.verdict}`); }
  catch (e) { console.log(`?  ${s.n} ${s.look}: ${e.message}`); }
  await rest();
}
all.sort((a, b2) => a.score - b2.score);
fs.writeFileSync(path.join(out, "report.json"), JSON.stringify(all, null, 1));
const n = { high: 0, medium: 1, low: 2 };
console.log("\nWhat to fix, worst first");
for (const a of all) for (const p of (a.problems ?? []).filter((x) => x.severity !== "low").sort((x, y) => n[x.severity] - n[y.severity])) console.log(`[${p.severity}] ${a.n} ${a.look} | "${p.near}": ${p.problem} -> ${p.fix}`);
console.log(`\nAverage ${(all.reduce((t, a) => t + a.score, 0) / all.length).toFixed(1)} over ${all.length} of ${shots.length} pictures`);
