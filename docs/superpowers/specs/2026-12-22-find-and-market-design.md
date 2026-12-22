# Find and Market: design

Status: waiting for approval. Endpoints checked 2026-12-22.

## Intent
Potluck ranks and enriches companies the user already has. It can't yet find them or say whether a market is worth chasing. Two new screens fix that:

- **Find**: customer type + place in, list of real businesses out, ready for Companies.
- **Market**: a plain description in ("pet owners in New England"), market size and best ways to reach it out.

The first user is a small company or solo owner. Both screens must also adapt to other industries and segments.

## Goals
- First useful result with no install, no account and no API key.
- Several free sources per search, merged into one list.
- Very few words on screen. Explanations live in the guide, behind the existing info links.
- Every number shows where it came from.

## Non-goals
- No server. No paid or card-required API. No sending.
- No scraping of Google Maps, Yelp, LinkedIn or anything behind a login.
- No lists of private individuals. Market describes consumers as totals only.
- Market size outside the US: population only in this version.

## Anti-goals
- An invented number that looks like data.
- An empty list with no reason when a source is down.
- A screen that needs instructions.

## Approaches
- **A. In the browser, helper optional (picked by Ben, 2026-12-22).** Works on the website and keeps the privacy promise. Some sources need the helper.
- **B. Add a server.** Every source for everyone, but it breaks "no server" and pools all users into one free quota.
- **C. Require the helper.** Deepest scraping, but shop owners won't run a terminal command.

## Find
Inputs: customer type, place, radius (5, 10, 25, 50 miles; default 25).

Flow:
1. Turn the type into categories through a built-in table (for example "vet" gives OSM `amenity=veterinary` and NPPES/NAICS equivalents where they exist). With AI connected, unknown types are mapped to the same allowed categories. Without AI, show the closest matches to pick from.
2. Turn the place into coordinates, state and county.
3. Query every enabled source that fits the category, in parallel. One failure never blocks the rest.
4. Merge duplicates, fill in phone and website, score, show.
5. "Add" sends ticked rows to Companies, where Find info, Ranking and Drafts already work.

Filters: has phone, has website, independent only, source. Searches can be saved, rerun and deleted; a rerun marks new rows.

**Independent only** is a best guess: drop rows with an OSM `brand` tag or a name that appears 3 or more times in the results.

**Fit** (0-100) uses only visible facts: phone, website, distance, independent, seen in 2+ sources. Weights are adjustable. Hovering shows the reasons.

**Scan websites**: with the helper running, read each site for a missing phone, role inbox and hiring hints. Extends the existing `website` source; keeps its public-IP guard; respects robots.txt.

### Sources
| Source | Gives | Runs in | Check on 2026-12-22 |
|---|---|---|---|
| Photon (OSM) | Businesses by category and radius | Browser | 36 vets within 40 km of Providence, 0.9 s; max 50 asked |
| Nominatim (OSM) | Places; phone and website by OSM id | Browser | 36 ids in one call, 0.2 s; 11 had a phone, 11 a website |
| Overpass (OSM) | Fuller lists and tags | Browser | Main server overloaded in 4 of 4 tries: use as a bonus only |
| Open Brewery DB | Breweries | Browser | OK |
| FDIC | Banks | Browser | OK; must filter to active banks |
| College Scorecard | Colleges | Browser | OK with the shared demo key; low limits |
| USAspending | Federal contractors | Browser | OK |
| GLEIF | Registered legal entities | Browser | OK |
| NPPES | Health practices, with phone | Helper | OK, no CORS |
| ProPublica | Nonprofits | Helper | OK, no CORS |

Plumbers returned only 3 results, so trades are thin in OSM. The screen shows the count per source rather than hiding this. Restaurants and hairdressers hit the 50 cap: split the circle into smaller ones and merge, up to 9 calls.

Limits: Nominatim gets at most 1 request a second and never search-as-you-type. Results are cached 24 h with the existing encrypted source cache. OpenStreetMap credit is shown under results (license requirement).

## Market
Input: one text box. Output, top to bottom:
1. **Size**: low to high, with the unit (households, adults, businesses).
2. **How**: base number x share, each with source and year. The share is editable and the size updates at once.
3. **By place**: bar per state.
4. **Reach them**: top 3 channels, each with one short reason and a first step.
5. **Find targets**: opens Find filled in with businesses that serve this market.
6. Copy and download.

Numbers:
- Base from Data USA (Census ACS and County Business Patterns): households, people by age, income, business counts. Six New England states gave 6,028,879 households for 2023.
- Share from a built-in segment table. Every row holds low, high, unit, year and source URL, and is checked against its source page while building. A row that can't be verified is left out.
- Region names (New England, Midwest, Tri-state) come from a built-in table.
- World Bank for non-US population. Wikipedia page views for the busiest month, labelled as worldwide interest.

Rules:
- Unknown segment, no AI: show the base and an empty share box. Never fill in a number.
- Unknown segment, AI connected: AI may suggest a share, marked "AI guess" until the user edits or accepts it.
- Overlapping filters (age and income, say) are multiplied only with an "assumes independent" mark.
- Data USA adds up all years when no year is given (Alabama came back as 58.9M people). Every query must pin one year; a test covers this.

Channels come from a built-in table by segment type (local consumers, online consumers, local businesses, larger businesses), adjusted by age, urban share and segment. With AI connected, it can reword and reorder but gets the same facts and can't add statistics.

## How it fits the code
- `packages/sources/src/discover/`: a `Discoverer` interface (`id, label, hosts, browser, supports(category), find(query, ctx)`) beside the existing `Source`, one file per source, plus merge.
- `packages/core/src/`: `categories.ts`, `regions.ts`, `segments.ts`, `channels.ts`, `market.ts`. Pure and unit-tested.
- `apps/web/src/screens/Find.tsx`, `Market.tsx`; routes, nav and command palette entries; Market sits next to Find under Work.
- `Workspace` gains `searches`, `markets` and `finders` with defaults, so existing vaults and backups still open.
- `apps/web/csp.ts` and `allowedHosts()` gain the new hosts. New sources are off by default. The first Find or Market shows one "Turn on" button listing the hosts.
- `dedupe()` joins rows by name when one side has no website. For Find that would merge two different "Animal Hospital" rows, so Find merges by OSM id, website, phone, or name plus street/ZIP, and import into Companies must keep such rows apart.
- CLI: `potluck find` and `potluck market` reuse the same packages.

## Errors
Each source shows a count or a short state: "busy", "helper needed", "off". Retry twice with growing waits, then move on. All sources failing shows Retry and keeps the inputs.

## Testing
- Unit: category, region and segment parsing; market math; year pinning; merging; old workspace upgrade; each source against saved responses.
- Browser: both flows with faked responses, one source down, all down, no AI, 390 px wide. The existing "zero outside requests" test still passes until sources are turned on.
- Live, before calling it done: 6 varied searches (dentists, hairdressers, breweries, nonprofits, plumbers, vets) and 6 markets, checked by eye against the source sites.

## Order
1. Shared tables and place lookup. 2. Find. 3. Market. 4. CLI, guide sections and screenshots. Find ships before Market starts.

## Calls made without asking
- US first for market size.
- Miles, 25 by default.
- Health results use the practice address and phone only, never the mailing address or official's name.
- Overpass servers other than the main one are left out: two returned errors, one is hosted by a Russian company.
- Names on screen: "Find" and "Market".

## Left to the builder
Layout details within the current look, exact Fit weights, the segment list (aim for about 25), and wording within the minimal-words rule.

## Changes while building (2026-12-22)

- GLEIF dropped: it rejected the filters needed. "Busiest month" dropped: Wikipedia's peak month moves every year, so it would mislead.
- Towns are sized by county; when the county can't be matched (all of Connecticut), by state. The screen shows which.
- FDIC ranges ignore decimals, so the app asks for a wider box and cuts by distance.
- Federal contractors, Health providers and Nonprofits search by town, not by distance.
- Incomes above $200,000 share one Census group; the screen says so.
- Saved searches remember which sources had answered, so a source that was busy last time doesn't make old businesses look new.
