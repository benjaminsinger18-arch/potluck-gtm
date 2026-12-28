import { test, type Locator, type Page } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import gifenc from "gifenc";
import { PNG } from "pngjs";
import { addSample, TEST_PASSPHRASE } from "../e2e/fixtures";

const { GIFEncoder, quantize, applyPalette } = gifenc;
const OUT = "docs/img";
const W = 960, H = 600;

test.use({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });

/** A fake cursor, so viewers can follow the clicks (headless Chrome draws none). */
const CURSOR = `
  // A still background keeps the clips small (a style element would be stopped by the app's CSP).
  const still = new CSSStyleSheet(); still.replaceSync(".blob { animation: none !important }"); document.adoptedStyleSheets = [still];
  addEventListener("DOMContentLoaded", () => {
    const c = document.createElement("div");
    c.id = "pw-cursor";
    c.style.cssText = "position:fixed;z-index:2147483647;left:0;top:0;width:22px;height:22px;margin:-4px 0 0 -4px;pointer-events:none;transition:transform .05s";
    c.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M4 2l16 10-7 1.5L9.5 21z" fill="#14281d" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    document.body.appendChild(c);
    addEventListener("mousemove", (e) => { c.style.left = e.clientX + "px"; c.style.top = e.clientY + "px"; }, true);
    addEventListener("mousedown", (e) => {
      const r = document.createElement("div");
      r.style.cssText = "position:fixed;z-index:2147483646;pointer-events:none;width:36px;height:36px;margin:-18px 0 0 -18px;border-radius:50%;border:3px solid #0b7d47;left:" + e.clientX + "px;top:" + e.clientY + "px;transition:all .45s ease-out;opacity:1";
      document.body.appendChild(r);
      requestAnimationFrame(() => { r.style.transform = "scale(1.8)"; r.style.opacity = "0"; });
      setTimeout(() => r.remove(), 500);
    }, true);
  });`;

/** Grabs screenshots while the flow runs, then writes an animated GIF (repeated frames are merged). */
class Recorder {
  private frames: { png: Buffer; t: number }[] = [];
  private on = false;
  private loop?: Promise<void>;
  constructor(private page: Page) {}
  start() {
    this.on = true;
    this.loop = (async () => {
      while (this.on) {
        const png = await this.page.screenshot({ type: "png" }).catch(() => null);
        if (png) this.frames.push({ png, t: Date.now() });
      }
    })();
  }
  async stop(name: string, holdEnd = 1800) {
    this.on = false;
    await this.loop;
    const gif = GIFEncoder();
    let last: Buffer | null = null;
    const kept: { png: Buffer; ms: number }[] = [];
    for (let i = 0; i < this.frames.length; i++) {
      const f = this.frames[i]!;
      const ms = (this.frames[i + 1]?.t ?? f.t + holdEnd) - f.t;
      if (last && f.png.equals(last)) { kept[kept.length - 1]!.ms += ms; continue; }
      kept.push({ png: f.png, ms });
      last = f.png;
    }
    // Merge frames closer than 120 ms (about 8 per second).
    const paced: typeof kept = [];
    for (const k of kept) {
      const prev = paced[paced.length - 1];
      if (prev && prev.ms < 120) { prev.png = k.png; prev.ms += k.ms; } else paced.push({ ...k });
    }
    // One palette for the whole clip (stable colors), built from a sample of every frame.
    const decoded = paced.map((k) => PNG.sync.read(k.png));
    const step = 4 * 7;
    const sample = new Uint8Array(decoded.length * Math.ceil(decoded[0]!.data.length / step) * 4);
    let n = 0;
    for (const d of decoded) for (let p = 0; p < d.data.length; p += step) { sample.set(d.data.subarray(p, p + 4), n); n += 4; }
    const palette = quantize(sample.subarray(0, n), 255);
    const T = palette.length;
    palette.push([255, 0, 255]);
    let shown: Uint8Array | null = null;
    decoded.forEach((d, i) => {
      const index = applyPalette(d.data, palette);
      const out = Uint8Array.from(index);
      // Pixels that look the same as what's already on screen become transparent: much smaller files.
      if (shown) for (let j = 0; j < index.length; j++) if (index[j] === shown[j]) out[j] = T;
      gif.writeFrame(out, d.width, d.height, { palette: i === 0 ? palette : undefined, first: i === 0, delay: Math.max(60, Math.min(paced[i]!.ms, 4000)), transparent: !!shown, transparentIndex: T, dispose: 1 }); // 1 = keep the last frame on screen; the default for transparent frames wipes it
      shown = index;
    });
    gif.finish();
    await writeFile(`${OUT}/${name}.gif`, gif.bytes());
  }
}

async function move(page: Page, target: Locator) {
  const b = await target.boundingBox();
  if (!b) throw new Error("not visible");
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
  await page.waitForTimeout(150);
}
async function click(page: Page, target: Locator) {
  await target.scrollIntoViewIfNeeded();
  await move(page, target);
  await target.click();
  await page.waitForTimeout(500);
}
async function type(page: Page, target: Locator, text: string) {
  await click(page, target);
  await target.pressSequentially(text, { delay: 35 });
}

/** New vault with sample companies, tour closed. */
async function ready(page: Page) {
  await page.goto("/");
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
  await page.getByLabel("Repeat password").fill(TEST_PASSPHRASE);
  await page.getByRole("button", { name: "Create" }).click();
  const start = page.getByRole("button", { name: /^Start/ });
  await page.getByRole("button", { name: /^Next/ }).waitFor();
  for (let i = 0; i < 10 && !(await start.isVisible()); i++) await page.getByRole("button", { name: /^Next/ }).click();
  await start.click();
  await page.getByRole("button", { name: "Close tour" }).click();
  await addSample(page);
  await page.waitForTimeout(4000); // let the welcome confetti finish
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(CURSOR);
});

test("getting started", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/");
  await page.waitForTimeout(1500);
  const rec = new Recorder(page);
  rec.start();
  await page.mouse.move(W / 2, H / 2);
  await type(page, page.getByLabel("Password", { exact: true }), "correct horse battery");
  await type(page, page.getByLabel("Repeat password"), "correct horse battery");
  await click(page, page.getByRole("button", { name: "Create" }));
  const next = page.getByRole("button", { name: /^Next/ });
  await next.waitFor();
  await page.waitForTimeout(800);
  await click(page, page.getByRole("radio", { name: /College club/ }));
  await click(page, next);
  await type(page, page.getByLabel("Company"), "Robotics Club");
  await click(page, next);
  await click(page, next);
  await click(page, next);
  await page.waitForTimeout(600);
  await click(page, page.getByRole("button", { name: /^Start/ }));
  await page.waitForTimeout(1500);
  await click(page, page.getByRole("button", { name: "Close tour" }));
  await page.waitForTimeout(1200);
  await rec.stop("video-getting-started");
});

test("ranking", async ({ page }) => {
  test.setTimeout(120_000);
  await ready(page);
  await page.goto("/#/scoring");
  await page.waitForTimeout(1200);
  const rec = new Recorder(page);
  rec.start();
  const slider = page.getByLabel("Group A cutoff");
  await click(page, slider);
  for (let i = 0; i < 6; i++) { await page.keyboard.press("ArrowRight"); await page.waitForTimeout(350); }
  await page.waitForTimeout(600);
  for (let i = 0; i < 6; i++) { await page.keyboard.press("ArrowLeft"); await page.waitForTimeout(250); }
  const rule = page.getByLabel(/Target industry points/);
  await click(page, rule);
  for (let i = 0; i < 4; i++) { await page.keyboard.press("ArrowLeft"); await page.waitForTimeout(350); }
  await page.waitForTimeout(1200);
  await rec.stop("video-ranking");
});

test("drafts", async ({ page }) => {
  test.setTimeout(120_000);
  await ready(page);
  await page.goto("/#/drafts");
  await page.waitForTimeout(1200);
  const rec = new Recorder(page);
  rec.start();
  await click(page, page.getByRole("button", { name: /^Draft \d/ }));
  await page.waitForTimeout(1800);
  await click(page, page.getByRole("button", { name: /Northwind Robotics/ }).first());
  await page.waitForTimeout(1200);
  await click(page, page.getByRole("button", { name: "What the AI sees" }).first());
  await page.waitForTimeout(1800);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(600);
  await click(page, page.getByRole("tab", { name: "Templates" }));
  await page.waitForTimeout(1500);
  await rec.stop("video-drafts");
});

test("similar", async ({ page }) => {
  test.setTimeout(120_000);
  await ready(page);
  await page.goto("/#/lookalike");
  await page.waitForTimeout(1200);
  const rec = new Recorder(page);
  rec.start();
  await type(page, page.getByLabel("Customer domains"), "copperleaf-co.example\nnorthwind-co.example\norbitline-co.example");
  await click(page, page.getByRole("button", { name: "Add", exact: true }));
  await page.waitForTimeout(600);
  await click(page, page.getByRole("button", { name: "Find similar" }));
  await page.waitForTimeout(2500);
  await rec.stop("video-similar");
});

test("command palette", async ({ page }) => {
  test.setTimeout(120_000);
  await ready(page);
  await page.goto("/#/dashboard");
  await page.waitForTimeout(4500);
  const rec = new Recorder(page);
  rec.start();
  await page.mouse.move(W / 2, H / 2);
  await page.waitForTimeout(400);
  await page.keyboard.press("Meta+k");
  await page.waitForTimeout(700);
  await page.keyboard.type("draft", { delay: 90 });
  await page.waitForTimeout(700);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(2200);
  await rec.stop("video-palette");
});
