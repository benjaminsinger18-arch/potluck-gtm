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
    let answered = false, open = false; // a board was reached; a board of theirs exists
    for (const slug of slugGuesses(a).slice(0, 3)) {
      const boards: [string, () => Promise<string[] | undefined>][] = [
        ["greenhouse", async () => ((await cachedJson(ctx, `https://boards-api.greenhouse.io/v1/boards/${slug}/jobs`)) as Gh | null)?.jobs?.map((j) => j.title)],
        ["lever", async () => ((await cachedJson(ctx, `https://api.lever.co/v0/postings/${slug}?mode=json`)) as Lever | null)?.map((j) => j.text)],
        ["ashby", async () => ((await cachedJson(ctx, `https://api.ashbyhq.com/posting-api/job-board/${slug}`)) as Ashby | null)?.jobs?.map((j) => j.title)],
      ];
      // Companies leave old boards behind, so the fullest one counts, without its leftovers.
      const found = await Promise.all(boards.map(async ([board, get]) => {
        try {
          const titles = await get();
          answered = true;
          if (titles) open = true;
          return { board, titles: [...new Set((titles ?? []).map((t) => t.trim()))].filter((t) => t && !/^(copy of\b|test$)/i.test(t)).sort() };
        } catch { return { board, titles: [] }; }
      }));
      if (ctx.signal?.aborted) return {};
      const best = found.sort((x, y) => y.titles.length - x.titles.length)[0]!;
      if (best.titles.length) return { fields: { open_roles: best.titles.length, job_board: best.board }, lists: { jobs: best.titles } };
    }
    if (!answered && slugGuesses(a).length) throw new Error("Job boards did not answer");
    // No board on these three sites says nothing about whether they hire.
    return open ? { fields: { open_roles: 0 }, lists: { jobs: [] } } : {};
  },
};
