import { stateByCode, stateByName } from "@potluck/core";
import type { SourceContext } from "../types";
import { cachedJson } from "../types";
import type { Place } from "./types";
import { politely, withRetry } from "./util";

type Feature = { properties: { name?: string; type?: string; osm_key?: string; osm_value?: string; city?: string; county?: string; state?: string; country?: string; countrycode?: string; postcode?: string }; geometry: { coordinates: [number, number] } };
export type PhotonJson = { features: Feature[] };

/** Either one can answer; the second is the backup. */
export const PLACE_HOSTS = ["photon.komoot.io", "nominatim.openstreetmap.org"];
type Found = Place & { zip: boolean };

/** Towns, ZIP codes and counties matching the text. US matches first, because every other source is US-heavy. */
export async function findPlaces(text: string, ctx: SourceContext): Promise<Place[]> {
  const q = text.trim();
  if (!q) return [];
  // A ZIP typed on its own should land on that ZIP, not on a town elsewhere with a similar code.
  const isZip = /^\d{5}$/.test(q);
  const usable = (l: Found[]) => l.filter((p) => (!isZip || (p.zip && p.country === "US")) && !!p.label);
  let found: Found[] = [];
  try { found = usable(await photonPlaces(q, withRetry(ctx, []))); }
  catch (e) { if (ctx.signal?.aborted || (e as Error).name === "BlockedError") throw e; }
  if (!found.length) found = usable(await nominatimPlaces(q, withRetry(politely(ctx))));
  const seen = new Set<string>();
  return found.filter((p) => !seen.has(p.label) && !!seen.add(p.label))
    .sort((a, b) => Number(b.country === "US") - Number(a.country === "US")).slice(0, 5).map(({ zip: _z, ...p }) => p);
}

const labelOf = (...parts: (string | undefined)[]) => [...new Set(parts.filter(Boolean))].join(", ");

async function photonPlaces(q: string, ctx: SourceContext): Promise<Found[]> {
  const j = (await cachedJson(ctx, `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=10&lang=en`)) as PhotonJson | null;
  if (!Array.isArray(j?.features)) throw new Error("Unexpected answer");
  return j.features.filter((f) => f.properties.osm_key === "place" || f.properties.osm_key === "boundary").map((f) => {
    const p = f.properties, us = p.countrycode === "US", zip = p.osm_value === "postcode";
    const state = us ? stateByName(p.state)?.code ?? (p.type === "state" ? stateByName(p.name)?.code : undefined) : p.state;
    const city = p.type === "city" ? p.name : p.city, county = p.type === "county" ? p.name : p.county;
    const [lon, lat] = f.geometry.coordinates;
    return { label: labelOf(p.name, zip ? p.city : undefined, state ?? p.county, us ? undefined : p.country), lat, lon, ...(city ? { city } : {}), ...(county ? { county } : {}), ...(state ? { state } : {}), country: us ? "US" : p.country ?? "", big: p.type === "state" || p.type === "country", zip };
  });
}

type NomPlace = { lat: string; lon: string; name: string; category: string; addresstype: string; address?: Record<string, string> };
async function nominatimPlaces(q: string, ctx: SourceContext): Promise<Found[]> {
  // "houston tx" is also the name of bus stops, so spell the state out and ask for places only.
  const full = q.replace(/[,\s]+([a-z]{2})$/i, (m, c: string) => { const st = stateByCode(c); return st ? `, ${st.name}` : m; });
  const rows = (await cachedJson(ctx, `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(full)}&layer=address&limit=10&format=jsonv2&addressdetails=1&accept-language=en`)) as NomPlace[] | null;
  if (!Array.isArray(rows)) throw new Error("Unexpected answer");
  return rows.filter((r) => r.category === "place" || r.category === "boundary").map((r) => {
    const a = r.address ?? {}, us = a.country_code === "us", zip = r.addresstype === "postcode";
    const state = us ? stateByName(a.state)?.code : a.state, city = a.city ?? a.town ?? a.village;
    return { label: labelOf(r.name, zip ? city : undefined, state ?? a.county, us ? undefined : a.country), lat: Number(r.lat), lon: Number(r.lon), ...(city ? { city } : {}), ...(a.county ? { county: a.county } : {}), ...(state ? { state } : {}), country: us ? "US" : a.country ?? "", big: r.addresstype === "state" || r.addresstype === "country", zip };
  });
}
