/** How the user or their company sounds and looks. Every part is optional. */
export interface Brand {
  /** Things they wrote themselves: emails, posts, a style guide. */
  samples: string;
  /** How it should sound, in plain words. */
  sound: string;
  /** Words never to use, one per line or with commas. */
  avoid: string;
  /** True things they may say about themselves, like "SOC 2 certified". */
  say: string;
  /** "#1d4ed8", or empty for Potluck's own gold. */
  color: string;
  /** "on": buttons and links in that color. Empty: Potluck's own look. */
  paint: string;
  /** A small PNG as a data URL, or empty. */
  logo: string;
}
export const NO_BRAND: Brand = { samples: "", sound: "", avoid: "", say: "", color: "", paint: "", logo: "" };

const listOf = (t: string) => [...new Set(t.split(/[\n,;]/).map((x) => x.trim().replace(/^[-*•]\s*/, "").replace(/^["“'‘]|["”'’]$/g, "").trim()).filter((x) => x.length > 1))].slice(0, 60);
export const avoidList = (b: Pick<Brand, "avoid">) => listOf(b.avoid);

const letters = /[\p{L}\p{N}]/u;
/** The words to avoid that are in a text, as whole words: "leverage" is not in "leveraged". */
export function wordsToAvoid(text: string, b: Pick<Brand, "avoid">): string[] {
  const t = text.toLowerCase().replace(/[’]/g, "'");
  return avoidList(b).filter((w) => {
    const x = w.toLowerCase().replace(/[’]/g, "'");
    for (let i = t.indexOf(x); i >= 0; i = t.indexOf(x, i + 1)) {
      const before = t[i - 1] ?? " ", after = t[i + x.length] ?? " ";
      if (!(letters.test(before) && letters.test(x[0]!)) && !(letters.test(after) && letters.test(x.at(-1)!))) return true;
    }
    return false;
  });
}

/** What someone's own writing looks like, measured, so it works with no AI. Empty until there is enough of it. */
export function writingHabits(samples: string): string[] {
  const words = samples.match(/[\p{L}\p{N}'’]+/gu) ?? [];
  if (words.length < 40) return [];
  const lines = samples.split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter((s) => /[\p{L}]{2}/u.test(s)), per = words.length / lines.length;
  const rate = (re: RegExp) => (samples.match(re) ?? []).length / lines.length;
  const starts = lines.filter((l) => /^\p{L}/u.test(l));
  return [
    `${per < 10 ? "Short" : per < 18 ? "Medium" : "Long"} sentences, about ${Math.round(per)} words`,
    rate(/\b\p{L}+['’](?:s|t|re|ve|ll|d|m)\b/giu) > 0.15 ? "Says \"it's\" and \"don't\"" : "Writes words out in full",
    starts.length > 4 && starts.filter((l) => /^\p{Ll}/u.test(l)).length / starts.length > 0.5 ? "Starts lines in lower case" : "",
    rate(/!/g) > 0.2 ? "Uses exclamation marks" : /!/.test(samples) ? "" : "No exclamation marks",
    /\p{Extended_Pictographic}/u.test(samples) ? "Uses emoji" : "No emoji",
    rate(/\?/g) > 0.15 ? "Asks questions" : "",
    /—/.test(samples) ? "" : "No long dashes",
  ].filter(Boolean);
}

/** The voice as a few lines for an AI, or empty when nothing is set. */
export function voiceText(b: Brand): string {
  const avoid = avoidList(b), habits = writingHabits(b.samples), say = b.say.trim();
  const parts = [
    b.sound.trim() && `How it should sound: ${b.sound.trim().slice(0, 600)}`,
    habits.length && `Habits in my writing: ${habits.join("; ")}.`,
    avoid.length && `Never use these words: ${avoid.join(", ")}`,
    say && `True things you may say about us, only where they fit:\n${say.slice(0, 1000)}`,
    b.samples.trim() && `Things I wrote. Copy the rhythm and word choice, not the content, and never repeat facts from them:\n<samples>\n${b.samples.trim().slice(0, 5000)}\n</samples>`,
  ].filter(Boolean);
  return parts.length ? `My voice. It wins over any general style advice:\n${parts.join("\n")}` : "";
}
