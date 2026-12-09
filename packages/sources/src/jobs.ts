import type { Source } from "./types";
import { cachedJson, slugGuesses } from "./types";

type Gh = { jobs?: { title: string }[] };
type Lever = { text: string }[];
type Ashby = { jobs?: { title: string }[] };

/** Public job-board APIs (no key). Tries Greenhouse, Lever and Ashby board slugs guessed from the domain. */
export const jobsSource: Source = {
  id: "jobs",
  label: "Open roles",
  emoji: "💼",
  blurb: "Finds public job posts on Greenhouse, Lever and Ashby. Hiring = budget + pain.",
  sends: "A guessed company slug (like 'acme') to the public Greenhouse, Lever and Ashby job-board APIs.",
  hosts: ["boards-api.greenhouse.io", "api.lever.co", "api.ashbyhq.com"],
  browser: true,
  async run(a, ctx) {
    for (const slug of slugGuesses(a).slice(0, 3)) {
      const tries: [string, () => Promise<string[]>][] = [
        ["greenhouse", async () => ((await cachedJson(ctx, `https://boards-api.greenhouse.io/v1/boards/${slug}/jobs`)) as Gh | null)?.jobs?.map((j) => j.title) ?? []],
        ["lever", async () => (((await cachedJson(ctx, `https://api.lever.co/v0/postings/${slug}?mode=json`)) as Lever | null) ?? []).map((j) => j.text)],
        ["ashby", async () => ((await cachedJson(ctx, `https://api.ashbyhq.com/posting-api/job-board/${slug}`)) as Ashby | null)?.jobs?.map((j) => j.title) ?? []],
      ];
      for (const [board, fn] of tries) {
        try {
          const titles = await fn();
          if (titles.length) {
            const uniq = [...new Set(titles.map((t) => t.trim()))].sort();
            return { fields: { open_roles: uniq.length, job_board: board }, lists: { jobs: uniq } };
          }
        } catch { /* try next */ }
      }
    }
    return { fields: { open_roles: 0 }, lists: { jobs: [] } };
  },
};
