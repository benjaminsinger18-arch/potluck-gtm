# Potluck

[![CI](https://github.com/benjaminsinger18-arch/potluck-gtm/actions/workflows/ci.yml/badge.svg)](https://github.com/benjaminsinger18-arch/potluck-gtm/actions/workflows/ci.yml) [![npm](https://img.shields.io/npm/v/potluck-gtm)](https://www.npmjs.com/package/potluck-gtm) [![license](https://img.shields.io/badge/license-MIT-green)](LICENSE)

**Use it:** [in your browser](https://potluck-gtm.vercel.app) (nothing to install; install it as an app from the address bar) · on your computer: `npx potluck-gtm serve` · [read the guide](docs/guide.md)

Free, open-source go-to-market for everyone: startups, engineering teams, small businesses, public-sector teams, college clubs and nonprofits.

Find who to reach, spot when they're ready, and write the first email. Your data stays on your device.

**Live:** https://potluck-gtm.vercel.app

## What it does
- **Packs** for who you are and the industry you sell to (20 in total): scoring rules, email templates, channels, buyers, rules to follow and free data sources.
- **Scoring studio**: drag weights, watch accounts re-tier, every change logged with its date.
- **Lookalike lab**: learn which traits your customers share.
- **Signals**: compare snapshots to catch changes worth acting on.
- **Draft studio**: first drafts from templates, with anything to check highlighted. Potluck never sends email.
- **Any AI or none**: Claude, OpenAI, Gemini, OpenRouter, Groq, Mistral, Ollama, LM Studio, any OpenAI-compatible URL, copy-paste, or rules only.

## Privacy
- No server, no account, no tracking. Everything is stored in your browser, encrypted with AES-GCM-256 (PBKDF2, 600k iterations).
- Nothing leaves the device until you turn on a data source or an AI provider. An egress monitor lists every request; anything not allowed is blocked.
- PII shield swaps emails, phones and names for tokens before text reaches a cloud AI.
- Found a security problem? See [SECURITY.md](SECURITY.md).

## Command line
```sh
npx potluck-gtm serve                  # run the app locally + a bridge for sources browsers can't reach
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
