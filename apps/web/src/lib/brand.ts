import { withFeature } from "./egress";
import { shrink } from "./icons";

/** Puts the brand color on the page. The stylesheet makes light and dark shades of it that stay readable. */
export function applyBrand(color: string) {
  const el = document.documentElement, ok = /^#[0-9a-f]{6}$/i.test(color);
  if (ok) { el.style.setProperty("--brand", color); el.dataset.brand = "on"; }
  else { el.style.removeProperty("--brand"); delete el.dataset.brand; }
}

/** The strongest color in a picture. Null when it is only black, white and grey. */
export async function mainColor(src: string): Promise<string | null> {
  const img = new Image(), c = document.createElement("canvas"), n = 48;
  img.src = src;
  try { await img.decode(); } catch { return null; }
  c.width = c.height = n;
  const g = c.getContext("2d");
  if (!g) return null;
  g.drawImage(img, 0, 0, n, n);
  return strongest(g.getImageData(0, 0, n, n).data);
}

/** Groups like colors and picks the group with the most color in it, so a white background never wins. */
export function strongest(px: ArrayLike<number>): string | null {
  const bins = new Map<number, { w: number; r: number; g: number; b: number }>();
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i]!, g = px[i + 1]!, b = px[i + 2]!, hi = Math.max(r, g, b), lo = Math.min(r, g, b), w = hi - lo;
    if (px[i + 3]! < 128 || w < 40) continue;
    const hue = (hi === r ? (g - b) / w + 6 : hi === g ? (b - r) / w + 2 : (r - g) / w + 4) % 6, k = Math.floor(hue * 3), x = bins.get(k) ?? { w: 0, r: 0, g: 0, b: 0 };
    x.w += w; x.r += r * w; x.g += g * w; x.b += b * w;
    bins.set(k, x);
  }
  const top = [...bins.values()].sort((a, b) => b.w - a.w)[0];
  return top ? `#${[top.r, top.g, top.b].map((v) => Math.round(v / top.w).toString(16).padStart(2, "0")).join("")}` : null;
}

/** A logo file, made small. */
export async function readLogo(f: File): Promise<string | null> {
  if (f.size > 5_000_000) throw new Error("Use a picture under 5 MB");
  const url = URL.createObjectURL(f);
  try { return await shrink(url, 128); } finally { URL.revokeObjectURL(url); }
}

/** The logo and color from a company's own website, through Potluck's server. */
export async function brandFrom(domain: string): Promise<{ logo: string; color: string } | null> {
  const r = await withFeature("icons", () => fetch("/api/icon", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ domain }) }));
  if (!r.ok) throw new Error(r.status === 429 ? "Too many lookups. Try again in an hour." : "Can't reach that website");
  const { icon } = (await r.json()) as { icon: string | null }, logo = icon ? await shrink(icon, 128) : null;
  return logo ? { logo, color: (await mainColor(logo)) ?? "" } : null;
}
