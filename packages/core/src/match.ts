/** Fuzzy company matching (customers, exclusions). Ported from the original Python matcher. */
const LEGAL = /\b(inc|incorporated|llc|l\.l\.c|ltd|limited|corp|corporation|co|company|gmbh|ag|sa|s\.a|sas|bv|b\.v|plc|pty|oy|ab|as|srl|spa|kk|nv|lp|llp|holdings?|group|the)\b/g;
const GENERIC = new Set(["networks", "network", "communications", "communication", "technologies", "technology", "tech", "solutions", "systems", "services", "global", "international", "digital", "software", "labs", "data", "cloud", "telecom", "media", "partners", "consulting", "america", "usa", "us"]);

export function norm(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .replace(/\bas\d+\b/g, " ")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(LEGAL, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function rootDomain(d?: string): string {
  if (!d) return "";
  const host = d.toLowerCase().trim().replace(/^[a-z]+:\/\//, "").replace(/^www\./, "").split(/[/?#:]/)[0] ?? "";
  const parts = host.split(".").filter(Boolean);
  if (parts.length <= 2) return parts.join(".");
  const sld = parts[parts.length - 2] ?? "";
  // co.uk, com.au, etc.
  if (sld.length <= 3 && (parts[parts.length - 1] ?? "").length === 2) return parts.slice(-3).join(".");
  return parts.slice(-2).join(".");
}

export function distinctive(n: string): string[] {
  return n.split(" ").filter((t) => t.length >= 3 && !GENERIC.has(t));
}

export interface MatchEntry { name: string; domain?: string; aliases?: string[] }
export interface MatchResult { kind: "exact" | "likely"; entry: MatchEntry }

/** Build a matcher. "A / B" names are split into aliases. */
export function buildMatcher(entries: MatchEntry[]) {
  const byNorm = new Map<string, MatchEntry>();
  const byDomain = new Map<string, MatchEntry>();
  const tokens: { toks: string[]; entry: MatchEntry }[] = [];
  for (const e of entries) {
    const names = [e.name, ...(e.aliases ?? [])].flatMap((n) => n.replace(/\s+/g, " ").split(" / "));
    for (const n of names) {
      const k = norm(n);
      if (!k) continue;
      if (!byNorm.has(k)) byNorm.set(k, e);
      const d = distinctive(k);
      if (d.length) tokens.push({ toks: d, entry: e });
    }
    const rd = rootDomain(e.domain);
    if (rd) byDomain.set(rd, e);
  }
  return (name: string, domain?: string): MatchResult | null => {
    const rd = rootDomain(domain);
    if (rd && byDomain.has(rd)) return { kind: "exact", entry: byDomain.get(rd)! };
    const k = norm(name);
    if (k && byNorm.has(k)) return { kind: "exact", entry: byNorm.get(k)! };
    const mine = distinctive(k);
    if (!mine.length) return null;
    for (const t of tokens) {
      // likely: every distinctive token of the shorter side appears in the other
      const [a, b] = t.toks.length <= mine.length ? [t.toks, mine] : [mine, t.toks];
      if (a.length && a.every((x) => b.includes(x)) && a.join("").length >= 5) return { kind: "likely", entry: t.entry };
    }
    return null;
  };
}
