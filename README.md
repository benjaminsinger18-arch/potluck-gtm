# Potluck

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

## Develop
```sh
npm install
npm run dev      # web app
npm test         # unit tests
npm run build    # production build in apps/web/dist
```

Layout: `packages/core` (scoring, drafts, crypto, packs), `packages/ai` (providers), `packages/sources` (free data sources), `apps/web` (React app). Research behind the packs: `docs/industry-research.md`.

## License
MIT
