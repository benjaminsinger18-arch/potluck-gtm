/** Fuzzy company matching (customers, exclusions). Ported from the original Python matcher. */
const LEGAL = /\b(inc|incorporated|llc|l\.l\.c|ltd|limited|corp|corporation|co|company|gmbh|ag|sa|s\.a|sas|bv|b\.v|plc|pty|oy|ab|as|srl|spa|kk|nv|lp|llp|holdings?|group|the)\b/g;
const GENERIC = new Set(["networks", "network", "communications", "communication", "technologies", "technology", "tech", "solutions", "systems", "services", "global", "international", "digital", "software", "labs", "data", "cloud", "telecom", "media", "partners", "consulting", "america", "usa", "us"]);

export function norm(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .replace(/\bas\d+\b/g, " ")
    .replace(/\b(?:[a-z]\.){2,}/g, (m) => `${m.replace(/\./g, "")} `) // L.L.C. is LLC
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/[ ]+(?:na|national association) *$/, "") // a US bank's "Inc."
    .replace(LEGAL, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Host part of a URL-ish string: no scheme, userinfo, port, path or www. */
export function hostOf(d?: string): string {
  if (!d) return "";
  return (d.toLowerCase().trim().replace(/^[a-z][a-z0-9+.-]*:\/\//, "").split(/[/?#]/)[0] ?? "")
    .replace(/^.*@/, "").replace(/:\d*$/, "").replace(/\.$/, "").replace(/^www\./, "");
}

export function rootDomain(d?: string): string {
  const host = hostOf(d);
  const parts = host.split(".").filter(Boolean);
  if (parts.length <= 2) return parts.join(".");
  const sld = parts[parts.length - 2] ?? "";
  // co.uk, com.au, etc.
  if (sld.length <= 3 && (parts[parts.length - 1] ?? "").length === 2) return parts.slice(-3).join(".");
  return parts.slice(-2).join(".");
}

const LABEL = /^[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?$/u;
const TLD = /^(?:\p{L}{2,}|xn--[a-z0-9-]+)$/u;

/** True for a real hostname with a TLD: no spaces, IPs, localhost, mailto: or empty labels. */
export function isHostname(host: string): boolean {
  if (!host || host.length > 253) return false;
  const parts = host.split(".");
  return parts.length >= 2 && parts.every((p) => p.length <= 63 && LABEL.test(p)) && TLD.test(parts[parts.length - 1]!);
}

/** Root domain of a value, or "" when it isn't a valid hostname (used for imports). */
export function validDomain(d?: string): string {
  if (!d || /^\s*mailto:/i.test(d)) return "";
  return isHostname(hostOf(d)) ? rootDomain(d) : "";
}

export function distinctive(n: string): string[] {
  return n.split(" ").filter((t) => t.length >= 3 && !GENERIC.has(t));
}

const numbers = (n: string) => n.split(" ").filter((t) => /^\d+$/.test(t)).join(" ");

export interface MatchEntry { name: string; domain?: string; aliases?: string[] }
export interface MatchResult { kind: "exact" | "likely"; entry: MatchEntry }

/** Build a matcher. "A / B" names are split into aliases. */
export function buildMatcher(entries: MatchEntry[]) {
  const byNorm = new Map<string, MatchEntry>();
  const byDomain = new Map<string, MatchEntry>();
  const tokens: { toks: string[]; nums: string; entry: MatchEntry }[] = [];
  for (const e of entries) {
    const names = [e.name, ...(e.aliases ?? [])].map((n) => n.replace(/\s+/g, " ")).flatMap((n) => {
      const whole = norm(n); // "A / B" also matches itself
      if (whole && !byNorm.has(whole)) byNorm.set(whole, e);
      return n.split(" / ");
    });
    for (const n of names) {
      const k = norm(n);
      if (!k) continue;
      if (!byNorm.has(k)) byNorm.set(k, e);
      const d = distinctive(k);
      if (d.length) tokens.push({ toks: d, nums: numbers(k), entry: e });
    }
    const rd = rootDomain(e.domain);
    if (rd) byDomain.set(rd, e);
  }
  return (name: string, domain?: string): MatchResult | null => {
    const rd = rootDomain(domain);
    if (rd && byDomain.has(rd)) return { kind: "exact", entry: byDomain.get(rd)! };
    const k = norm(name);
    if (k && byNorm.has(k)) return { kind: "exact", entry: byNorm.get(k)! };
    const mine = distinctive(k), nums = numbers(k);
    if (!mine.length) return null;
    for (const t of tokens) {
      // likely: every distinctive token of the shorter side appears in the other
      if (nums && t.nums && nums !== t.nums) continue; // "Local 42" is not "Local 43"
      const [a, b] = t.toks.length <= mine.length ? [t.toks, mine] : [mine, t.toks];
      if (a.length && a.every((x) => b.includes(x)) && a.join("").length >= 5) return { kind: "likely", entry: t.entry };
    }
    return null;
  };
}
