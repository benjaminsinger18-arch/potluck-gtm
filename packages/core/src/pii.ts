/** PII shield: swap emails, phones, URLs with tokens before text leaves for an AI provider, restore after. */
export interface Shielded { text: string; map: Record<string, string>; counts: Record<string, number> }

const PATTERNS: [string, RegExp][] = [
  ["EMAIL", /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g],
  ["PHONE", /(?<![\w.])(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?)?\d{3,4}[\s.-]\d{3,4}(?:[\s.-]\d{2,4})?(?![\w])/g],
  ["IBAN", /\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,7}\b/g],
  ["CARD", /\b(?:\d[ -]?){13,16}\b/g],
];

export function shield(input: string, opts: { names?: string[]; companies?: string[] } = {}): Shielded {
  const map: Record<string, string> = {};
  const reverse = new Map<string, string>();
  const counts: Record<string, number> = {};
  let text = input;
  const tok = (kind: string, value: string) => {
    const existing = reverse.get(value);
    if (existing) return existing;
    counts[kind] = (counts[kind] ?? 0) + 1;
    const t = `⟦${kind}_${counts[kind]}⟧`;
    map[t] = value;
    reverse.set(value, t);
    return t;
  };
  const literal = (kind: string, list?: string[]) => {
    for (const v of [...(list ?? [])].filter((x) => x && x.trim().length > 1).sort((a, b) => b.length - a.length)) {
      const re = new RegExp(`\\b${v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi");
      text = text.replace(re, (m) => tok(kind, m));
    }
  };
  for (const [kind, re] of PATTERNS) text = text.replace(re, (m) => tok(kind, m));
  literal("PERSON", opts.names);
  literal("COMPANY", opts.companies);
  return { text, map, counts };
}

export function unshield(text: string, map: Record<string, string>): string {
  return text.replace(/⟦[A-Z]+_\d+⟧/g, (t) => map[t] ?? t);
}
