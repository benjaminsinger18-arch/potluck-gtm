import { norm, rootDomain } from "@potluck/core";
import { cachedJson, type Source } from "./types";
import { cleanPhone, politely, withRetry } from "./discover/util";
import { deskName } from "./contacts";

type Spot = { name?: string; display_name?: string; extratags?: Record<string, string> | null };
const plain = (n: string) => norm(n.replace(/,?\s+(?:national association|n\.?\s?a\.?|inc|llc|ltd|corp|co|s\.?s\.?b\.?)\.?$/i, "").replace(/^the\s+/i, ""));
/** acme.com and acme.bank are one company; acme.no and acme.se are two offices in two countries. */
const sameSite = (x?: string, y?: string) => { const [a, b] = [rootDomain(x), rootDomain(y)]; return !!a && !!b && (a === b || (a.split(".")[0] === b.split(".")[0] && !/\.[a-z]{2}$/.test(a) && !/\.[a-z]{2}$/.test(b))); };

/** The number on the public map, for a company whose own site gives none. Has to be the same name, and the same website or town. */
export const mapPhoneSource: Source = {
  id: "mapphone", label: "Map listing", emoji: "🗺️", late: 1.1,
  blurb: "The phone number and email on OpenStreetMap, used as a backup when their own website gives none.",
  sends: "The company's name and town, to nominatim.openstreetmap.org. Companies that already have a number are skipped.",
  hosts: ["nominatim.openstreetmap.org"], browser: true,
  async run(a, ctx) {
    const f = a.fields, town = String(f.city ?? "").trim(), state = String(f.state ?? "").trim();
    if (f.phone && f._src_phone !== "mapphone") return {};
    if (plain(a.name).length < 4 || (!town && !a.domain)) return {};
    const rows = ((await cachedJson(withRetry(politely(ctx)), `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent([a.name.replace(/,.*$/, ""), town, state].filter(Boolean).join(", "))}&format=jsonv2&extratags=1&limit=10&accept-language=en`)) ?? []) as Spot[];
    for (const r of rows) {
      const t = r.extratags ?? {}, phone = cleanPhone(t.phone ?? t["contact:phone"]), mail = (t.email ?? t["contact:email"] ?? "").split(";")[0]!.trim().toLowerCase(), web = t.website ?? t["contact:website"];
      if (!phone || plain(r.name ?? "") !== plain(a.name)) continue;
      const same = web && a.domain ? sameSite(web, a.domain) : !!town && norm(r.display_name ?? "").includes(norm(town));
      if (same) return { fields: { phone, phone_for: "Map listing", ...(/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(mail) ? { email: mail, email_for: deskName(mail) || "Shared inbox" } : {}) } };
    }
    return {};
  },
};
