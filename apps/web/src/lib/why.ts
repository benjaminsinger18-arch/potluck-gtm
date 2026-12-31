const parse = (w: string) => { const m = /^\+([\d.]+) (.*)$/.exec(w); return m ? { n: Number(m[1]), t: m[2]! } : null; };
const SMALL = /^(?:of|or|and|the|a|an|is|are|to|in|on|at|for|with|by|from|than|last|over|under|more)$/i;

/** One reason in five words or fewer. */
export function shortWhy(label: string): string {
  const w = label.replace(/\s*\([^)]*\)/g, "").replace(/\b(?:the|a|an) /gi, "").trim().split(/\s+/);
  if (w.length <= 5) return w.join(" ");
  const cut = w.slice(0, 5);
  while (cut.length > 1 && SMALL.test(cut.at(-1)!)) cut.pop();
  return cut.join(" ").replace(/[,;:]$/, "");
}

/** The one reason to show for each company: what sets it apart from the rest of the list, since a reason every row shares says nothing. Reasons that fit whole come first. */
export function whyPicker(rows: { why: string[] }[]): (s: { why: string[] }) => string {
  const seen = new Map<string, number>();
  for (const r of rows) for (const w of r.why) { const p = parse(w); if (p) seen.set(p.t, (seen.get(p.t) ?? 0) + 1); }
  const long = (t: string) => (shortWhy(t).split(" ").length < t.replace(/\s*\([^)]*\)/g, "").replace(/\b(?:the|a|an) /gi, "").trim().split(/\s+/).length ? 1 : 0);
  return (s) => { const best = s.why.flatMap((w) => parse(w) ?? []).sort((a, b) => long(a.t) - long(b.t) || seen.get(a.t)! - seen.get(b.t)! || b.n - a.n)[0]; return best ? shortWhy(best.t) : ""; };
}
