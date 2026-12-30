import { norm, type Account } from "@potluck/core";
import type { Source } from "./types";
import { cachedJson, slugGuesses } from "./types";

type Gh = { jobs?: { title: string }[] };
type Lever = { text: string }[];
type Ashby = { jobs?: { title: string }[] };
type Smart = { totalFound?: number; content?: { name: string; company?: { name?: string } }[] };
type Workable = { name?: string; jobs?: { title: string }[] };

/** These two boards print the company's name, so a guess that lands on somebody else is dropped. */
const sameName = (theirs: string | undefined, a: Account, slug: string) => { const n = norm(theirs ?? ""), flat = n.replace(/ /g, ""); return !!n && (n === norm(a.name) || flat === slug.replace(/-/g, "")); };

/** Public job-board APIs (no key). Tries Greenhouse, Lever, Ashby, SmartRecruiters and Workable board slugs guessed from the domain. */
export const jobsSource: Source = {
  id: "jobs",
  label: "Open jobs",
  emoji: "💼",
  blurb: "Finds public job posts on Greenhouse, Lever, Ashby, SmartRecruiters and Workable. Hiring = budget + pain.",
  sends: "A guessed company slug (like 'acme') to the public Greenhouse, Lever, Ashby, SmartRecruiters and Workable job-board APIs.",
  hosts: ["boards-api.greenhouse.io", "api.lever.co", "api.ashbyhq.com", "api.smartrecruiters.com", "apply.workable.com"],
  browser: true,
  async run(a, ctx) {
    let total = 0; // a board that sends its jobs a hundred at a time says how many there are
    let answered = false, open = false; // a board was reached; a board of theirs exists
    for (const slug of slugGuesses(a).slice(0, 3)) {
      const boards: [string, () => Promise<string[] | undefined>][] = [
        ["greenhouse", async () => ((await cachedJson(ctx, `https://boards-api.greenhouse.io/v1/boards/${slug}/jobs`)) as Gh | null)?.jobs?.map((j) => j.title)],
        ["lever", async () => ((await cachedJson(ctx, `https://api.lever.co/v0/postings/${slug}?mode=json`)) as Lever | null)?.map((j) => j.text)],
        ["ashby", async () => ((await cachedJson(ctx, `https://api.ashbyhq.com/posting-api/job-board/${slug}`)) as Ashby | null)?.jobs?.map((j) => j.title)],
        ["smartrecruiters", async () => {
          // It answers "none" for names it doesn't know, so only real jobs say anything.
          const j = (await cachedJson(ctx, `https://api.smartrecruiters.com/v1/companies/${slug}/postings?limit=100`)) as Smart | null;
          return j?.content?.length && sameName(j.content[0]!.company?.name, a, slug) ? ((total = j.totalFound ?? 0), j.content.map((x) => x.name)) : undefined;
        }],
        ["workable", async () => { const j = (await cachedJson(ctx, `https://apply.workable.com/api/v1/widget/accounts/${slug}`)) as Workable | null; return j && sameName(j.name, a, slug) ? j.jobs?.map((x) => x.title) : undefined; }],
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
      if (best.titles.length) return { fields: { open_roles: best.board === "smartrecruiters" ? Math.max(total > 100 ? total : 0, best.titles.length) : best.titles.length, job_board: best.board }, lists: { jobs: best.titles } };
    }
    if (!answered && slugGuesses(a).length) throw new Error("Job boards did not answer");
    // An empty board is often one they left behind, and no board says nothing about whether they hire.
    // So "none open" is only news for a company that had some.
    return open && Number(a.fields.open_roles) > 0 ? { fields: { open_roles: 0 }, lists: { jobs: [] } } : {};
  },
};
