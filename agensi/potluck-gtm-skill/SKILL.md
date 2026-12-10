---
name: Potluck Prospect Ranker and Email Drafter
description: Ranks a list of companies or organizations by fit, finds who changed since last time, and writes first-draft outreach emails with every unchecked fact flagged. Runs locally with the free potluck-gtm command-line tool. Never sends email.
summary: Turn a spreadsheet of companies into a ranked A/B/C list and ready-to-check first emails, privately on your own computer.
version: 0.1.2
tags: [sales, prospecting, lead scoring, cold email, outreach, small business, nonprofit, college club, csv]
use_cases:
  - Rank a list of prospects and pick who to contact first
  - Draft first emails or 5-step sequences for the best accounts
  - Compare this week's list to last week's and list what changed
  - Learn which traits your past customers share
---

# Potluck: rank prospects and draft first emails

Use this skill when the user has a list of companies or organizations (a CSV export from a CRM or spreadsheet, or a plain list of domains) and wants to know **who to reach first** and **what to write**. It fits startups, small businesses, engineering teams, public-sector teams, nonprofits and college clubs.

Everything runs on the user's computer through the open-source `potluck-gtm` command-line tool from npm. No account, no API key, nothing is sent anywhere, and **no email is ever sent**: drafts are files for the user to review.

## Requirements

- Node.js 20 or newer (`node --version`). If it's missing, tell the user to install Node.js from its official site and stop.
- Run every command with `npx -y potluck-gtm@latest ...` so nothing needs to be installed first.

## Workflow

Follow these steps in order. Ask only for what you don't already have.

1. **Get the list.** Ask for the file path. A CSV needs a name column (`name`, `company` or `account`) and ideally a domain column (`domain`, `website` or `url`). Every other column becomes something you can rank on. Columns named `jobs`, `tech`, `mentions`, `repos`, `subdomains` or `notes` are read as lists split on `;` or `|`. A `.txt` with one domain per line also works.

2. **Pick a pack** (a ready-made set of ranking rules and email templates). Run `npx -y potluck-gtm@latest packs` and choose the closest match to who the user is or who they sell to. If unsure, ask with the 2-3 closest options. Common ones: `generic-b2b`, `saas`, `small-business`, `college-club`, `nonprofit-partners`, `public-sector`, and industry packs such as `manufacturing`, `healthcare`, `logistics`, `retail-ecommerce`, `education`, `energy`.

3. **Rank.**
   ```sh
   npx -y potluck-gtm@latest score <list.csv> --pack <pack-id> -o ranked.csv
   ```
   Add `--customers won.csv` to mark existing customers (they are never drafted) and `--excludes skip.csv` for companies to leave alone. Output columns: `name, domain, tier, score, lookalike_pct, why`. Tier A is the best fit, then B, then C.

4. **Show the result** as a short table: counts per tier, then the top 10 with their `why` reasons. Don't dump the whole file.

5. **Draft emails** only if the user wants them. First build a sender profile (see `templates/profile.json`): company, product, one-line value, sender name, postal address, opt-out line, and `euWarning: true` if they email people in the EU or UK. Save it as `me.json`, then:
   ```sh
   npx -y potluck-gtm@latest draft <list.csv> --pack <pack-id> --profile me.json --cap 25 -o drafts.csv
   ```
   - `--sequence` writes a 5-step sequence instead of one email.
   - `--eml drafts/` writes one unsent `.eml` file per email that opens in any mail app.
   - Drafts go tier A first, then B, one per domain, skipping customers and exclusions.

6. **Review the drafts with the user.** Every `[verify: ...]` marks a fact the tool could not confirm (a missing field, the postal address). Every `[hypothesis: ...]` is a guess. List how many each draft has and help fill them in. Never remove a flag by inventing a fact.

## Other commands

- **What changed:** `npx -y potluck-gtm@latest signals last-week.csv this-week.csv -o changes.csv` lists new accounts, removed ones, score and tier moves, new jobs, tech and subdomains. Suggest drafting for A/B accounts with a fresh change first.
- **Who looks like past customers:** `npx -y potluck-gtm@latest lookalike <list.csv> --customers won.csv -o similar.csv` adds a similarity percentile and a blended score. It shows who bought before, not who answers cold email, so treat it as a tiebreaker.
- **Custom rules:** pass `--config rules.json` instead of `--pack`. See `references/rules.md` for the format.
- **Full app in the browser:** `npx -y potluck-gtm@latest serve` opens the visual app on the user's computer (ranking sliders, drafts editor, free public data sources). Suggest it when the user wants to tweak weights by hand.

## Rules

- Never send, schedule or upload emails, and never paste the user's list into any online service. Everything stays on their computer.
- Keep `[verify]` and `[hypothesis]` flags until the user confirms the fact.
- US cold email needs the sender's postal address and an opt-out line; the profile fields cover both. For EU/UK recipients set `euWarning: true`, which adds a lawful-basis check to each draft.
- If a command fails, show the error line and fix the input (usually a missing column or a bad path) before retrying.
