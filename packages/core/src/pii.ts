import { sayName } from "./drafts";

/** PII shield: swap emails, phones, bank and card numbers and the names given with tokens before text leaves for an AI provider, restore after. */
export interface Shielded { text: string; map: Record<string, string>; counts: Record<string, number> }

const PATTERNS: [string, RegExp][] = [
  ["EMAIL", /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.\p{L}{2,}/gu],
  ["PHONE", /(?<![\w.])(?:\+|00(?=[1-9]\d[\s.]))[1-9][\d\s().-]{6,18}\d(?!\w)/g], // written the international way: +33 6 12 34 56 78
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
  // Names and company names are matched literally, in any script. A boundary check is only added at an edge that is a
  // letter or digit of a script written with spaces (against letters of such scripts), so "Acme" doesn't match inside "Acmes", while
  // "株式会社テスト", "Harbor, Inc." and "🍀 Lucky Co" are still found. Existing tokens are never rewritten.
  const SPACED = "\\p{Script=Latin}\\p{Script=Greek}\\p{Script=Cyrillic}\\p{Script=Armenian}\\p{Script=Georgian}\\p{Script=Hebrew}\\p{Script=Arabic}\\p{N}_";
  const spaced = new RegExp(`[${SPACED}]`, "u");
  const literal = (kind: string, list?: string[]) => {
    const vals = [...new Set((list ?? []).map((x) => (x ?? "").replace(/\s+/g, " ").trim()))].filter((x) => x.length > 1 || /[^\x00-\x7f]/.test(x));
    for (const v of vals.sort((a, b) => b.length - a.length)) {
      const body = v.split(" ").map((w) => w.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")).join("\\s+");
      const chars = [...v];
      const pre = spaced.test(chars[0]!) ? `(?<![${SPACED}\\p{M}])` : "";
      const post = spaced.test(chars[chars.length - 1]!) ? `(?![${SPACED}\\p{M}])` : "";
      const re = new RegExp(`${pre}${body}${post}`, "giu");
      text = text.split(/(⟦[A-Z]+_\d+⟧)/u).map((part, i) => (i % 2 ? part : part.replace(re, (m) => tok(kind, m)))).join("");
    }
  };
  for (const [kind, re] of PATTERNS) text = text.replace(re, (m) => tok(kind, m));
  literal("PERSON", opts.names);
  // Drafts say "Harbor" for "Harbor, Inc.", so both are hidden.
  literal("COMPANY", opts.companies?.flatMap((c) => [c, sayName(c ?? "")]));
  return { text, map, counts };
}

export function unshield(text: string, map: Record<string, string>): string {
  return text.replace(/⟦[A-Z]+_\d+⟧/g, (t) => map[t] ?? t);
}
