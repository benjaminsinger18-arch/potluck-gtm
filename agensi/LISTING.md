# Agensi listing: Potluck

Copy each field into agensi.io/dashboard/submit. No links anywhere (Agensi rule).

**Name:** Potluck Prospect Ranker and Email Drafter

**Summary:** Turn a spreadsheet of companies into a ranked A/B/C list and first emails you can check and send yourself, all privately on your own computer.

**What it does:**
- Ranks every company in your list as A, B or C, with the reasons
- Writes first emails or 5-step follow-up sequences for your best matches
- Flags every fact it could not confirm, so nothing made-up gets sent
- Shows what changed since your last list, like new job openings
- Finds which companies look like your past customers

**Who it's for:**
| Who | What they get | A request to try |
|:---|:---|:---|
| Small business owners | Know which local businesses to approach first | "Rank this list of restaurants and draft an intro for the top 5" |
| College club leaders | A sponsor list sorted by fit, with first emails | "Which of these companies should we ask to sponsor our hackathon?" |
| Startup founders | A ranked target list and a 5-step sequence | "Score my prospect CSV and write sequences for the A accounts" |
| Nonprofit teams | Likely partners and donors, ranked | "Rank these foundations and draft a first note to the best ones" |

**Description (About this skill):**

You have a list of companies and no idea who to contact first, or what to say. This skill ranks the list, explains each ranking in plain words and writes first drafts you review before anything goes out.

**How it works.** Your agent runs Potluck, a free open-source tool, on your own computer. You pick a ready-made playbook (20 to choose from, like small business, college club, nonprofit, manufacturing or healthcare). Each company gets points for things like size, industry and hiring, and lands in group A, B or C. For the best ones, it writes emails from proven templates and marks anything it couldn't check.

**Frameworks & tools.** Fit scoring with clear rules, A/B/C grouping, lookalike matching against past customers, change tracking between two lists, and US cold-email basics (postal address and opt-out line in every draft).

**Why this beats prompting it yourself.** The same list gives the same ranking every time, every score comes with its reasons, and drafts never invent facts: gaps are flagged for you to fill. Your list never leaves your computer.

**Use cases.** Pick this week's outreach list. Find sponsors. Plan a sales push into a new industry. Re-rank after you learn what works.

**Known limitations.** It needs Node.js on your computer. It writes drafts but never sends email. Rankings are only as good as the columns in your list.

**Technical details:** Runs the potluck-gtm npm package with npx (Node.js 20+). Commands: packs, score, draft (CSV or .eml files), signals, lookalike, serve. Writes files only in the folder you choose. No network access needed except npm downloading the package.

**Compatibility note:** Requires Node.js 20+.

**Pricing:** Free.

**Categories:** Sales, Marketing, Productivity (pick the closest Agensi offers).

**Tags:** sales, prospecting, lead scoring, cold email, outreach, small business, nonprofit, college club, CSV

**Permissions → Requires:** Node.js 20 or newer

**Logo:** logo-512.png
