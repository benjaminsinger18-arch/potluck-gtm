# Potluck

[![CI](https://github.com/benjaminsinger18-arch/potluck-gtm/actions/workflows/ci.yml/badge.svg)](https://github.com/benjaminsinger18-arch/potluck-gtm/actions/workflows/ci.yml) [![npm](https://img.shields.io/npm/v/potluck-gtm)](https://www.npmjs.com/package/potluck-gtm) [![license](https://img.shields.io/badge/license-MIT-green)](LICENSE)

**Potluck finds companies worth selling to, shows who to call first, and writes the first email.** Free, open source and private: your data stays on your device.

### [Look around with sample data](https://potluck-gtm.vercel.app/#demo)

No password, no signup. Or [start your own](https://potluck-gtm.vercel.app), run it on your computer with `npx potluck-gtm serve`, or [read the guide](docs/guide.md).

![Dashboard: seven companies worth a call, best first](docs/img/demo-dashboard.png)

| Why this one | What to say |
|:---|:---|
| ![One company: the score, the reasons behind it, and who to ask for](docs/img/demo-company.png) | ![An email that opens with a real fact about them](docs/img/demo-email.png) |

The banks and people in these pictures are made up.

## What you can use it for

| You are | Use Potluck to |
|:---|:---|
| A startup or B2B company | Rank a lead list, spot companies that just started hiring or changed tools, draft first emails |
| An engineering or dev-tools team | Find companies whose public GitHub, tech stack or new subdomains fit your product |
| A small or local business | Turn a list of nearby businesses into a short list worth calling |
| A government or public-sector team | Rank vendors, partners or agencies to engage, from public data only |
| A college club or student org | Pick sponsors and partners worth asking, and draft the ask |
| A nonprofit | Find funders and corporate partners most likely to give |

Plus packs for 13 industries you might sell to. More in the [guide's About section](docs/guide.md#about).

## What it does

| | |
|:---|:---|
| **Size a market** | "Guitar players in Houston", in any wording: how many, from which sources, and where to reach them. [Market](docs/guide.md#market) |
| **Find** | Companies that would buy from you, each checked on its own website. Also local businesses by town, and US networks and resellers if you sell to them. Free public sources. [Find](docs/guide.md#find) |
| **Who to reach** | A name, a phone number and an email for each company, and whose each one is: the person, their department, or the main line as a backup. From their website, official registers, Wikidata and the map. [Who to reach](docs/guide.md#free-data-sources-find-info) |
| **Rank** | Score companies with rules that fit your world and sort them into groups A, B and C. [Ranking](docs/guide.md#ranking) |
| **Playbook** | Have one? Paste it or drop the file, and it fills in the app. No playbook? Potluck helps you make one. [Playbook](docs/guide.md#playbook) |
| **Your style** | Your voice, words to never use, logo and color, used in every draft and across the app. [Your style](docs/guide.md#your-style) |
| **Spot** | Pull free public facts (hiring, tools, launches, people, bank figures, federal contracts, app ratings, recalls, trials) and see what changed. [Changes](docs/guide.md#changes) |
| **Draft** | Emails, LinkedIn messages and call scripts. Say how they should sound in plain words. Anything to check is highlighted. Never sent. [Drafts](docs/guide.md#drafts) |
| **Any AI or none** | Claude, OpenAI, Gemini, OpenRouter, Groq, Mistral, Ollama, LM Studio, any OpenAI-compatible URL, copy-paste, or rules only. [AI](docs/guide.md#ai-providers) |

![Changes: who just started hiring loan staff](docs/img/demo-changes.png)

▶ [Watch it from the start](docs/guide.md#getting-started): from password to ranked list in under 20 seconds.

## Privacy
- No account, no tracking, no database. Everything is stored in your browser, encrypted with AES-GCM-256 (PBKDF2, 600k iterations).
- Nothing leaves the device until you turn on a data source or an AI provider. Setup turns on the sources that fit your field; they send only when you press Find info or Find, or open a company while "Their website" is on. An egress monitor lists every request; anything not allowed is blocked.
- PII shield swaps emails and phone numbers for tokens before text reaches a cloud AI, and names too in drafts.
- Found a security problem? See [SECURITY.md](SECURITY.md).

## Command line
```sh
npx potluck-gtm serve                  # run the app locally + a bridge for sources browsers can't reach
npx potluck-gtm market "pet owners in New England"
npx potluck-gtm find dentists --near "Dayton, OH" -o dentists.csv
npx potluck-gtm packs                  # list playbook packs
npx potluck-gtm score accounts.csv --pack saas -o scored.csv
npx potluck-gtm draft accounts.csv --profile me.json --eml drafts/   # unsent .eml files
npx potluck-gtm signals last-week.csv this-week.csv
npx potluck-gtm lookalike accounts.csv --customers won.csv
npx potluck-gtm weekly accounts.csv --profile me.json      # rank, compare with last week, draft, summary
npx potluck-gtm key set gemini                              # AI key into your OS keychain
npx potluck-gtm draft accounts.csv --ai gemini              # AI rewrite, names swapped for placeholders first
```
The bridge listens on 127.0.0.1 only, needs a random token that changes every run, answers only its own host name, and fetches only public internet addresses (no private, loopback or cloud-metadata IPs), up to 5 MB per response.

From this repo: `npm run build`, then `npm run potluck -- --help`.

## Develop
```sh
npm install
npm run dev      # web app
npm test         # unit tests
npm run e2e      # browser tests (Playwright; fails on any request off the app's origin)
npm run build    # production build in apps/web/dist
```

Layout: `packages/core` (scoring, drafts, crypto, packs), `packages/ai` (providers), `packages/sources` (free data sources), `apps/web` (React app). Research behind the packs: `docs/industry-research.md`.

## License
MIT
