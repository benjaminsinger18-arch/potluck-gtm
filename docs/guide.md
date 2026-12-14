# Potluck guide

Everything Potluck does, how it works, and how to get the most out of it. For a two-minute overview, open the app and press **Tour** in the sidebar.

- [1. What Potluck is](#1-what-potluck-is)
- [2. Getting started](#2-getting-started)
- [3. Your password and privacy](#3-your-password-and-privacy)
- [4. Setup wizard and packs](#4-setup-wizard-and-packs)
- [5. Companies](#5-companies)
- [6. Free data sources (Find info)](#6-free-data-sources-find-info)
- [7. Ranking](#7-ranking)
- [8. Similar](#8-similar)
- [9. Changes](#9-changes)
- [10. Draft studio](#10-draft-studio)
- [11. Playbook](#11-playbook)
- [12. AI providers](#12-ai-providers)
- [13. Settings reference](#13-settings-reference)
- [14. Command line](#14-command-line)
- [15. A weekly routine](#15-a-weekly-routine)
- [16. Troubleshooting](#16-troubleshooting)
- [17. Security model](#17-security-model)

---

## 1. What Potluck is

Potluck is a free, open-source go-to-market workbench. It helps you:

1. **Pick who to reach**: import a list of organizations, score them with rules that fit your world, and sort them into groups A, B and C (tiers).
2. **Spot when they're ready**: pull free public signals (hiring, tech stack, launches, network growth) and see what changed since last time.
3. **Write the first email**: draft emails or 5-step sequences from templates, with anything that needs a human check highlighted.

It works for any team that reaches out to organizations: startups, engineering teams, small businesses, public-sector teams, college clubs and nonprofits.

What it is not: Potluck never sends email, never posts anything, has no server and no account. Everything lives in your browser, encrypted.

## 2. Getting started

You have three ways to run Potluck. All three are the same app.

| Way | When to use it | How |
|:---|:---|:---|
| **Website** | Quickest. | Open https://potluck-gtm.vercel.app |
| **As an app** | You want it in your dock or on your phone's home screen. | Open the website, then "Install" in the address bar (Chrome/Edge) or Share → "Add to Home Screen" (Safari). Same vault as the website. |
| **On your computer** | You want the sources that need the local bridge (website scan, SEC EDGAR), or you want to work offline. | `npx potluck-gtm serve` (needs Node.js 20+) |
| **Command line only** | You live in the terminal, or you want to script it. | `npx potluck-gtm --help` (see [section 14](#14-command-line)) |

The website and the local app keep **separate vaults**, because a browser stores data per address. To move a workspace between them, use **Settings → Data → Export** and **Import**.

## 3. Your password and privacy

The first screen asks you to set a password. It creates an encrypted vault in this browser.

- **Encryption:** AES-GCM-256. The key comes from your password through PBKDF2 with 600,000 rounds. The key stays in memory only while the vault is unlocked.
- **The password can't be recovered.** No one can reset it, because no one else ever has it. Write it down.
- **Auto-lock:** the vault locks itself after a set number of idle minutes (Settings → Privacy). Press **Lock** in the top bar to lock it now.
- **Start over:** on the lock screen, "Forgot it? Start over" deletes the vault from this browser. Nothing can bring it back.
- **Saving:** every change is encrypted and saved as you go. There is no save button.

What leaves your device:
- **Nothing,** until you turn on a data source or pick a cloud AI provider.
- Every outbound request is listed in the **activity log** (the "sent" counter in the top bar, also under Settings → Privacy). Requests to hosts you haven't turned on are blocked, and shown as blocked.

## 4. Setup wizard and packs

The setup wizard runs after you create a vault. You can run it again from the command palette (**⌘K / Ctrl+K → Re-run setup**). It has six steps.

1. **Industry:** pick a pack. Packs come in two groups:
   - *Who are you?*: Startup or B2B company, Engineering or dev tools, College club or student org, Small or local business, Government or public-sector team, Nonprofit raising support.
   - *Industry you sell to*: Telecom/ISPs/data centers, Manufacturing, Healthcare providers, Life sciences, Banks/credit unions/insurers, Construction and real estate, Logistics, Retail and e-commerce, Education, Energy and utilities, Professional services, Hospitality, Nonprofits.
2. **What you sell:** your company, your product, and the one-line value you give. These fill the drafts.
3. **Who buys:** the role you reach out to and the trigger that makes them ready.
4. **AI:** pick an AI provider, or none. You can change this any time in Settings.
5. **Sender:** your name, your postal address (required by CAN-SPAM in the US), the opt-out line, and whether you email people in the EU or UK (adds a lawful-basis check to every draft).
6. **Go:** optionally load demo data (made-up companies on `.example` domains) so you can try everything right away.

**What a pack contains:**
- **Scoring rules** and tier cut-offs. Tier A starts at 55% of the highest possible score, tier B at 35%.
- **Email templates** and a 5-step sequence.
- **How deals happen** in that world: channels that work, the buyers to reach, rules to follow, and the free data sources worth turning on. All of this is on the **Playbook** screen.

Switching packs later replaces the scoring rules and templates; your accounts stay.

## 5. Companies

**Import** (Companies → Import, or ⌘K → Add companies):
- **CSV** from any CRM or spreadsheet. Potluck looks for a name column (`name`, `company`, `account`...) and a domain column (`domain`, `website`, `url`...). Every other column becomes a field you can score on.
- **A list of domains**, one per line.
- Duplicates are merged by domain.

**Special columns.** These are read as lists, split on `;` or `|`: `jobs`, `tech`, `mentions`, `repos`, `subdomains`, `notes`. Example: `tech` = `HubSpot;Slack;AWS`.

**The table** shows each account's tier, score and the top reasons. Click a row to see every rule that matched, with its points, and the lookalike percentile if you've run the lookalike lab.

**Export** gives you a CSV with tier, score and reasons. Cells that start with `=`, `+`, `-` or `@` are escaped so spreadsheets can't run them as formulas.

## 6. Free data sources (Find info)

Turn sources on in **Settings → Sources**. Each one lists exactly what it sends and to whom. Then press **Find info** on the Companies screen (or ⌘K → Find info). Results are cached, encrypted, for 24 hours.

| Source | What you get | Runs in |
|:---|:---|:---|
| DNS tech stack | Email provider and SaaS tools, from public DNS records (MX and TXT verification records) | Browser |
| Open roles | Open jobs from public Greenhouse, Lever and Ashby boards | Browser |
| GitHub activity | Public repos, languages, recent activity | Browser (60 lookups an hour without a key) |
| Hacker News mentions | Launches and mentions | Browser |
| Wikidata company facts | Industry, HQ, size, parent company | Browser |
| PeeringDB network footprint | Networks, exchange points, facilities (for telecom and infrastructure) | Browser |
| New subdomains (certificates) | New subdomains from certificate logs, often a sign of a launch | Browser (can be slow) |
| Website scan | Pages and keywords from the company's own site | Local bridge |
| SEC EDGAR | Facts on US public companies | Local bridge |

**The local bridge.** Browsers block some sites (CORS). Run `npx potluck-gtm serve` and the app opens already connected to a small bridge on your computer. Settings → Sources shows "Local bridge connected" when it works. See [section 17](#17-security-model) for how the bridge is locked down.

## 7. Ranking

The Ranking screen (the scoring studio). Every account gets points from rules. The total sets the tier.

- **Drag a weight** and every account re-scores right away. Tier counts animate as they change.
- **Turn rules on or off** with the switch next to each one.
- **Tier cut-offs** (A and B) are sliders.
- **Every change is logged with its date** in the Playbook log, so you can see later why a tier moved.

**Rule types** (for JSON editing):

| `op` | Matches when the field... | Example `value` |
|:---|:---|:---|
| `eq` / `neq` | equals / doesn't equal | `"US"` |
| `in` | is one of | `["US","CA"]` |
| `gte` / `lte` | is at least / at most | `50` |
| `between` | is within a range | `[10, 500]` |
| `exists` / `missing` | has a value / is empty | |
| `contains` | contains text | `"cloud"` |
| `truthy` | is yes/true/1 | |
| `listHas` | list includes an item | `"HubSpot"` |
| `listCount` | list has at least N items | `3` |

A rule looks like this:
```json
{ "id": "hiring-sales", "label": "Hiring sales", "field": "jobs", "op": "listHas", "value": "sales", "points": 15 }
```
Negative points push an account down.

**Override tiers** pull accounts out of A/B/C into their own lane:
- **Customer**: matches your customer list. Never drafted.
- **Check**: might be a customer (a fuzzy name match). A human decides.
- **Excluded**: on your exclude list. Never drafted.
- **Enterprise / Offshore**: set by pack rules, for accounts that need a different motion.

**Share rules:** the JSON box at the bottom copies your rules (no account data inside) or loads someone else's.

## 8. Similar

The Similar screen (lookalike lab). Learn which traits your existing customers share.

1. Paste your customers' domains (one per line), or a CSV with company and domain columns. They must also be in your account list.
2. Pick the traits to compare (fields and lists). Numbers are grouped into ranges automatically.
3. Press **Learn**. Potluck computes the lift of each trait: how much more common it is among customers than among everyone else. Traits with fewer than 3 customers are ignored.
4. Each account gets a **lookalike percentile**, and a **blend** score: `score + (percentile − 50) × weight`.

Keep in mind: this shows who *bought*, not who answers cold email. Use it as a tiebreaker.

## 9. Changes

The Changes screen (signals). It shows what changed between two points in time.

1. **Save today**: press it to save today's view of every account.
2. **Find info later**: in a few days or weeks, run Find info again.
3. **Compare**: every difference becomes a dated event: new account, removed, score up or down, new tier, new jobs, new tech, new subdomains.

The **Act now** tab lists new triggers on tier A and B accounts that don't have a draft yet. That's your best next batch.

## 10. Draft studio

Press **Draft batch** (or ⌘K → Draft batch). Potluck picks the next batch: tier A first, then B, one per domain, skipping customers, exclusions and anything already drafted, up to your emails-per-batch limit (Settings → Data).

**Each draft** is a letter you can edit in place (click the text). Highlighted bits need a human:
- `[verify: ...]` marks a fact Potluck couldn't confirm, like a missing field or your postal address.
- `[hypothesis: ...]` marks a guess the AI made.
The count at the top tells you how many are left to check.

**Templates and merge fields:**
- `{{name}}`: the account name. Any field works: `{{industry}}`, `{{city}}`.
- `{{list:jobs}}`: the first items of a list.
- `{{field | fallback}}`: use the fallback if the field is empty.
- A missing field with no fallback becomes `[verify: field]`, never a blank.
- The first template whose conditions match the account is used.

**Sequences:** turn on "5-step sequence" for an opener and four follow-ups.

**With AI:** press **Rewrite** to have your AI provider improve a draft. With the privacy shield on, emails, phone numbers, the company name and your name are swapped for tokens before the text leaves, and put back in the answer. In copy-paste mode, Potluck shows the exact prompt to paste into any chat app, and you paste the answer back.

**Export:** CSV, `.eml` files (open in any mail app as unsent drafts), or copy to clipboard. Potluck never sends anything.

**Compliance built in:** every draft ends with your name, company, postal address and opt-out line (CAN-SPAM). With the EU/UK option on, each draft carries a lawful-basis check.

## 11. Playbook

- **How deals happen** for your pack: channels, buyers, rules to follow, free data sources.
- **Log:** a dated record of decisions, weight changes and notes. Add your own as a Decision, Open item or Note.
- **Export** the playbook and log as Markdown (it drops straight into Obsidian or any notes app).

## 12. AI providers

AI is optional. Without it, everything works with rules and templates.

| Choice | Cost | Data goes to |
|:---|:---|:---|
| No AI | Free | Nowhere |
| Copy-paste | Free (use any free chat app) | Only what you paste yourself |
| Ollama / LM Studio | Free, runs on your computer | Your computer |
| Google Gemini | Free tier available | Google |
| OpenRouter, Groq | Some free models | That provider |
| Mistral, Anthropic Claude, OpenAI | Paid per use | That provider |
| Any OpenAI-compatible URL | Depends | Your URL (custom hosts need `serve --allow host`) |

**Set up** in Settings → AI:
1. Pick the provider.
2. Paste the key (the "Get a key" link opens the provider's key page). The key is tested right away.
3. On success: "Connected and saved", and the model is filled in. You can pick another model from the list.
4. On failure: the provider's error is shown (for example "API key not valid").

Keys are stored only in your encrypted vault and sent only to that provider, straight from your browser.

## 13. Settings reference

- **AI:** provider, key, model, Test & save.
- **Sources:** turn each data source on or off; shows if the local bridge is connected.
- **Privacy:** privacy shield, the security checklist, the live activity log, and **Delete everything** (type `nuke` to delete everything Potluck stored in this browser).
- **Data:** export or import the whole workspace as one encrypted file (share it with a teammate and tell them the password another way), and emails per batch.
- **Dark mode:** the switch at the top right.

**Keyboard:** ⌘K / Ctrl+K opens the command palette (jump to any screen, import, enrich, draft, lock). Esc closes dialogs.

## 14. Command line

Install nothing: `npx potluck-gtm <command>`. Or install it: `npm i -g potluck-gtm`, then use `potluck <command>`.

### `serve`
```sh
potluck serve [--port 4777] [--allow host]... [--origin url]... [--no-open]
```
Runs the app at `http://127.0.0.1:4777` plus the local bridge, and opens your browser already connected.
- `--allow host`: let the app reach another host (for example your own AI gateway).
- `--origin url`: let another copy of the app use this bridge.
- `--no-open`: don't open a browser.

### `packs`
Lists every pack with its id. Use the id with `--pack`.

### `score`
```sh
potluck score accounts.csv --pack saas -o scored.csv
potluck score domains.txt --customers won.csv --excludes skip.csv
potluck score accounts.csv --config my-rules.json
```
Output columns: `name, domain, tier, score, lookalike_pct, why`. Without `-o` it prints to the screen.

### `draft`
```sh
potluck draft accounts.csv --pack saas --profile me.json --cap 25 -o drafts.csv
potluck draft accounts.csv --profile me.json --sequence --eml drafts/
```
`me.json` is your sender profile:
```json
{ "company": "Acme", "product": "Acme Monitor", "valueProp": "catch outages before customers do",
  "senderName": "Sam Lee", "postalAddress": "1 Main St, Springfield, USA",
  "optOutLine": "Reply 'no' and I won't write again.", "euWarning": false }
```
`--eml dir` writes one unsent `.eml` file per email.

Add `--ai <provider>` to have your AI rewrite each draft (`anthropic`, `openai`, `gemini`, `openrouter`, `groq`, `mistral`, `ollama`, `lmstudio`, or `custom --base-url url`). Optional: `--model name`. Before anything goes to a cloud AI, company and sender names, emails and phone numbers are swapped for placeholders and put back in the answer (`--no-shield` turns that off). If a rewrite fails, the original draft is kept.

### `key`
```sh
potluck key set anthropic      # paste the key; nothing is shown as you type
potluck key list               # which providers have a key saved
potluck key test anthropic     # checks the key with the provider
potluck key remove anthropic
```
Keys are kept in your computer's own password store: macOS Keychain, the Secret Service on Linux (`secret-tool`, from libsecret-tools), or on Windows a file encrypted for your Windows user (DPAPI). They are never written to a plain file or passed on a command line. For scripts and CI, an environment variable such as `POTLUCK_ANTHROPIC_KEY` is used instead when set.

### `weekly`
```sh
potluck weekly accounts.csv --pack saas --profile me.json
potluck weekly accounts.csv --profile me.json --ai gemini
```
Does the weekly routine in one go and writes `weekly/<date>/`:
- `summary.md`: counts, **Act now** (companies in group A or B that changed since last time), the top 10;
- `scored.csv`, `changes.csv`, `drafts.csv` and `eml/` (unsent);
- a snapshot of this week's list. Next week's run compares against the newest earlier snapshot by itself (or pass `--last file`).

Companies under Act now are drafted first. Takes the same options as `draft` (`--pack`, `--config`, `--customers`, `--excludes`, `--profile`, `--cap`, `--sequence`, `--ai`), plus `--dir` for another folder.

### `signals`
```sh
potluck signals last-week.csv this-week.csv -o events.csv
```

### `lookalike`
```sh
potluck lookalike accounts.csv --customers won.csv -o lookalike.csv
```

Everything runs offline except bridge requests that you start from the app, and calls to the AI you name with `--ai` or `key test`.

### Releasing a new CLI version (maintainers)
```sh
npm run release -- 0.1.1
```
This sets the version, commits, tags `v0.1.1` and pushes. GitHub Actions (`.github/workflows/release.yml`) tests, builds and publishes to npm through trusted publishing: no token, no 2FA prompt. Pushing code without a tag only updates the website.

## 15. A weekly routine

1. **Monday:** import new accounts, press Find info, then Save today.
2. **Look at Changes → Act now**: these are the accounts with a fresh reason to talk.
3. **Draft batch**, check every highlight, export to your mail app.
4. **Friday:** look at what worked, adjust a weight or two, and add a note in the Playbook log about why.

From the command line, `potluck weekly accounts.csv` does steps 1 to 3 in one go.

## 16. Troubleshooting

| Problem | Fix |
|:---|:---|
| Forgot the password | It can't be recovered. "Start over" deletes the vault; import a backup if you exported one. |
| A source says it needs the CLI | Run `npx potluck-gtm serve` and use the app it opens. |
| "Local bridge not running" | The bridge token is in the link `serve` opens. Open the app from that link, not from a bookmark. |
| AI key fails | Check the error shown under Test & save. Gemini keys come from aistudio.google.com/apikey. |
| GitHub source stops | The free limit is 60 lookups an hour. Try again later. |
| Website and local app show different data | They are separate vaults. Use Export and Import in Settings → Data. |
| A request shows as blocked | Its host isn't turned on. Turn the source on, or use `serve --allow host`. |

## 17. Security model

- **No backend.** The website is static files. There's no account, database or analytics.
- **Content-Security-Policy** allows connections only to the hosts of the sources and AI provider you turned on. No third-party scripts or fonts; everything is bundled.
- **Activity log** records every attempt to reach the network, allowed or blocked.
- **Privacy shield** pseudonymizes personal data before it reaches a cloud AI.
- **CSV exports** are protected against formula injection.
- **The local bridge:**
  - listens on `127.0.0.1` only;
  - needs a random token that changes every run;
  - checks the `Host` header (blocks DNS rebinding) and only answers allowed origins;
  - accepts `GET` only;
  - fetches only public internet addresses: private, loopback, link-local and cloud-metadata addresses are refused, and the resolved IP is pinned for the connection;
  - follows at most 3 redirects, each checked again; responses are capped at 5 MB and 15 seconds.
- **Open source** (MIT): https://github.com/benjaminsinger18-arch/potluck-gtm
