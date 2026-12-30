import { useEffect, useSyncExternalStore } from "react";
import { rootDomain } from "@potluck/core";
import { withFeature } from "./egress";
import * as vault from "./vault";

/**
 * Company icons, read from each company's own website through Potluck's server.
 * Kept encrypted in the vault as small PNGs. A site without one is asked again after a week.
 */
const WEEK = 7 * 864e5, AT_ONCE = 6;
interface Icon { i: string | null; at: number }
let all: Record<string, Icon> = {}, loaded: Promise<void> | null = null, running = 0, gen = 0, pause = 0;
let queue: string[] = [];
const asked = new Set<string>(), subs = new Set<() => void>();
let timer = 0;
const tell = () => subs.forEach((f) => f());

export function clearIcons() { gen++; all = {}; loaded = null; queue = []; asked.clear(); running = 0; pause = 0; window.clearTimeout(timer); tell(); }

vault.onLock.add(clearIcons);

const ready = () => (loaded ??= vault.load<Record<string, Icon>>("icons").then((x) => { all = { ...x, ...all }; tell(); }, () => undefined));
const keep = () => { window.clearTimeout(timer); timer = window.setTimeout(() => void vault.save("icons", all).catch(() => undefined), 1500); };

/** Redrawn small: one format, a few KB, and nothing left of the original file. */
export async function shrink(src: string, SIZE = 64): Promise<string | null> {
  const img = new Image();
  img.src = src;
  try { await img.decode(); } catch { return null; }
  const w = img.naturalWidth || SIZE, h = img.naturalHeight || SIZE, k = SIZE / Math.max(w, h), c = document.createElement("canvas");
  c.width = c.height = SIZE;
  const g = c.getContext("2d");
  if (!g) return null;
  g.drawImage(img, (SIZE - w * k) / 2, (SIZE - h * k) / 2, w * k, h * k);
  const d = g.getImageData(0, 0, SIZE, SIZE).data; let seen = 0, white = 0;
  for (let n = 0; n < d.length; n += 4) if (d[n + 3]! > 40) { seen++; if (Math.min(d[n]!, d[n + 1]!, d[n + 2]!) > 225) white++; }
  if (!seen) return null; // see-through
  // A white logo made for a dark page can't be seen on our white tile, so it gets a dark ground.
  if (white > seen * 0.97 && seen < SIZE * SIZE * 0.95) { g.globalCompositeOperation = "destination-over"; g.fillStyle = "#1f3a30"; g.fillRect(0, 0, SIZE, SIZE); }
  return c.toDataURL("image/png");
}

async function next() {
  if (running >= AT_ONCE || Date.now() < pause) return;
  const d = queue.shift();
  if (!d) return;
  const mine = gen;
  running++;
  try {
    const r = await withFeature("icons", () => fetch("/api/icon", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ domain: d }) }));
    if (r.status === 429) { pause = Date.now() + 36e5; queue = []; asked.clear(); return; }
    if (!r.ok) return;
    const { icon } = (await r.json()) as { icon: string | null };
    const i = icon ? await shrink(icon) : null;
    if (mine !== gen) return;
    all = { ...all, [d]: { i, at: Date.now() } };
    tell(); keep();
  } catch { /* offline: tried again next time */ }
  finally { if (mine === gen) { running--; void next(); } }
}

function want(d: string) {
  const mine = gen;
  void ready().then(() => {
    const have = all[d];
    if (mine !== gen || asked.has(d) || (have && (have.i || Date.now() - have.at < WEEK))) return;
    asked.add(d); queue.push(d); void next();
  });
}

/** Icons for a whole list, best first. Only the first ones are looked up, so a long list doesn't ask for thousands. */
export function useIcons(list: { domain?: string }[], on: boolean, max = 200): (domain?: string) => string | null {
  const now = useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => all);
  useEffect(() => { if (on) for (const x of list.slice(0, max)) { const d = rootDomain(x.domain); if (d) want(d); } }, [list, on, max]);
  return (domain) => (on && domain ? now[rootDomain(domain) ?? ""]?.i ?? null : null);
}

/** The icon for a website, or null. Looks it up when icons are on. */
export function useIcon(domain: string | undefined, on: boolean): string | null {
  const d = on ? rootDomain(domain) : "";
  const icon = useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => (d ? all[d]?.i ?? null : null));
  useEffect(() => {
    if (!d) return;
    want(d);
  }, [d]);
  return icon;
}
