import { useEffect, useSyncExternalStore } from "react";
import { rootDomain, type Account } from "@potluck/core";
import { linksFrom, robotsBlocks } from "@potluck/sources";
import { withFeature } from "./egress";
import { siteFetch } from "./site";
import * as vault from "./vault";

/** Photos of contacts: from the company's own pages, only when the page names the person in the picture, or pasted by you. Kept small and encrypted. */
const WEEK = 7 * 864e5, AT_ONCE = 2, SIZE = 112;
interface Face { i: string | null; at: number }
interface Ask { key: string; domain: string; name: string; from: string }
let all: Record<string, Face> = {}, loaded: Promise<void> | null = null, running = 0, gen = 0, pause = 0, timer = 0, queue: Ask[] = [];
const asked = new Set<string>(), subs = new Set<() => void>(), tell = () => subs.forEach((f) => f());
vault.onLock.add(() => { gen++; all = {}; loaded = null; queue = []; asked.clear(); running = 0; pause = 0; window.clearTimeout(timer); tell(); });
const ready = () => (loaded ??= vault.load<Record<string, Face>>("faces").then((x) => { all = { ...x, ...all }; tell(); }, () => undefined));
const keep = () => { window.clearTimeout(timer); timer = window.setTimeout(() => void vault.save("faces", all).catch(() => undefined), 1500); };

/** Cut to a square around the head, which is near the top of a portrait. */
async function crop(src: string): Promise<string | null> {
  const img = new Image(); img.src = src;
  try { await img.decode(); } catch { return null; }
  const w = img.naturalWidth, h = img.naturalHeight, side = Math.min(w, h), g = Object.assign(document.createElement("canvas"), { width: SIZE, height: SIZE }).getContext("2d");
  if (side < 60 || w / h > 2.2 || h / w > 2.2 || !g) return null; // a banner or a spacer
  g.fillStyle = "#fff"; g.fillRect(0, 0, SIZE, SIZE);
  g.drawImage(img, (w - side) / 2, (h - side) * 0.12, side, side, 0, 0, SIZE, SIZE);
  return g.canvas.toDataURL("image/jpeg", 0.85);
}

async function look({ domain, name, from }: Ask): Promise<string | null> {
  const page = async (path: string) => { const r = await siteFetch(`https://${domain}/${path}`); return r.ok ? r.text() : ""; };
  const [robots, home] = await Promise.all([page("robots.txt"), page("")]);
  if (!home || robotsBlocks(robots, "/")) return null;
  const own = [...new Set(linksFrom(home, `https://${domain}/`).filter((l) => rootDomain(l.url.hostname) === rootDomain(domain)).map((l) => l.url.pathname.replace(/^\/|\/$/g, "")))];
  const team = [/\b(?:team|leadership|our-people|people|management|officers|staff)\b/i, /\b(?:about|who-we-are|company)\b/i].flatMap((re) => own.filter((p) => re.test(p) && !/\.\w{2,4}$/.test(p)));
  for (const path of [...new Set([from, ...team])].filter((p) => p && !robotsBlocks(robots, `/${p}`)).slice(0, 4)) {
    const r = await fetch("/api/face", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ domain, path, name }) });
    if (r.status === 429) throw Object.assign(new Error("busy"), { name: "LimitError" });
    const { face } = r.ok ? ((await r.json()) as { face: string | null }) : { face: null }, small = face && await crop(face);
    if (small) return small;
  }
  return null;
}

async function next() {
  if (running >= AT_ONCE || Date.now() < pause) return;
  const a = queue.shift(); if (!a) return;
  const mine = gen; running++;
  try {
    const i = await withFeature("icons", () => look(a));
    if (mine !== gen) return;
    all = { ...all, [a.key]: { i, at: Date.now() } }; tell(); keep();
  } catch (e) { if (mine === gen && (e as Error).name === "LimitError") { pause = Date.now() + 36e5; queue = []; asked.clear(); } /* offline: tried again next time */ }
  finally { if (mine === gen) { running--; void next(); } }
}

const personOf = (a: Account) => String(a.fields.contact ?? "").trim();
const keyFor = (a: Account) => (personOf(a) ? `${rootDomain(a.domain) || a.id}|${personOf(a).toLowerCase()}` : "");

/** A photo you copied. It stays on this device, and no later lookup replaces it. False when it isn't a portrait. */
export async function pasteFace(a: Account, file: Blob): Promise<boolean> {
  const key = keyFor(a), mine = gen; if (!key) return false;
  const src = await new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = no; r.readAsDataURL(file); }).catch(() => ""), i = src && await crop(src);
  if (!i) return false;
  await ready(); if (mine !== gen) return false;
  all = { ...all, [key]: { i, at: Date.now() } }; tell(); keep();
  return true;
}

/** Their photo, or null. Looked up when pictures are on. */
export function useFace(a: Account, on: boolean): string | null {
  const name = personOf(a), domain = on && name ? rootDomain(a.domain) : "", key = keyFor(a);
  const face = useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => (key ? all[key]?.i ?? null : null));
  // The page their name came from is the best place to look.
  const source = String(a.fields.contact_source ?? "");
  useEffect(() => {
    if (!key) return;
    const mine = gen;
    void ready().then(() => {
      const have = all[key];
      if (mine !== gen || !domain || asked.has(key) || (have && (have.i || Date.now() - have.at < WEEK))) return;
      let from = ""; try { const u = new URL(source); if (rootDomain(u.hostname) === domain) from = u.pathname.replace(/^\/|\/$/g, ""); } catch { /* not a page */ }
      asked.add(key); queue.push({ key, domain: domain!, name, from }); void next();
    });
  }, [key, source, domain]); // eslint-disable-line react-hooks/exhaustive-deps
  return face;
}
