# Find and Market Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a Find screen (free business discovery) and a Market screen (market size and channels) to Potluck.

**Architecture:** Pure tables and math in `packages/core`; network code in `packages/sources`; two React screens in `apps/web`; the CLI reuses both packages. Browser-first; sources without CORS go through the existing helper.

**Tech Stack:** TypeScript 7, React, Vitest 5, Playwright. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-22-find-and-market-design.md`

**Execution (chosen by Ben):** built in-session; free Grok/Gemini swarm reviews plan and code. No Claude subagents.

## Global Constraints
- $0: no paid API, no card, no key required for a first result.
- UI text is labels, verbs and numbers only. Explanations go in `docs/guide.md` behind the info link.
- New sources are off until the user turns them on. Any request to a host not turned on stays blocked.
- Never show an invented number as data. Every share carries low, high, year and source URL, or is marked as the user's or AI's guess.
- Every Data USA query pins one year.
- Nominatim: at most 1 request a second, only on submit.
- Health results never contain an official's name or a mailing address.
- Existing vaults and backups must open.
- Local branch `find-market`; no push without Ben's yes.

## Review Focus
1. Two businesses with the same name in different towns: both survive Find and import into Companies.
2. A place typed as a ZIP code, a bare state, or a typo: works, or says "Place not found"; never searches the wrong country silently.
3. A source returns HTML or an error with status 200: shown as "busy", others still list.
4. Market text with no place, or a place and no known segment: whole US, or an empty share box.
5. Changing inputs or leaving the screen during a search: old results never replace newer ones.

## Task 1: Core tables and parsing
Files: create `packages/core/src/{categories,regions,segments,channels,market}.ts`; export from `index.ts`; test `tests/unit/market.test.ts`.

Produces:
- `Category {id,label,words[],osm[],naics?,nppes?,special?,ntee?}`; `matchCategory(text): {hit?: Category; close: Category[]}`
- `STATES {code,name,fips}[]`; `parseRegion(text): {states: string[]; label: string; rest: string}`; `states` holds every state when no US place is named
- `Segment {id,label,words[],unit,base,share?,kind,serves[]}` with `share {low,high,year,source,url}`
- `parseMarket(text): MarketQuery {text,segment?,category?,states,place,age?,income?,country?,close[]}`
- `sizeMarket(rows: {state,value}[], share: {low,high}): {base,low,high,byState[]}`
- `channelsFor(q: MarketQuery): Channel[]` (exactly 3 of `{name,why,first}`)

- [ ] Failing tests: "pet owners in New England" gives segment `pet-owners` and CT ME MA NH RI VT; "vets", "a dentist", "hair salons" match categories; "Washington DC" is DC and "Washington" is WA; "West Virginia" is not Virginia; "Kansas" is not Arkansas; "women over 50 in Texas" gives age 50+; "homeowners over $100k" gives income; "xyzzy lovers in Ohio" gives no segment; 6,028,879 households x 50-60% gives 3,014,440 to 3,617,327; every share has 0 < low <= high <= 1, a year and an https URL; every `serves` id exists.
- [ ] Implement, run `npx vitest run tests/unit/market.test.ts`, commit.

## Task 2: Discovery sources
Files: create `packages/sources/src/discover/{types,place,osm,registries,merge,index}.ts`; test `tests/unit/discover.test.ts` with trimmed real responses.

Produces:
- `Target {id,name,phone?,website?,address?,city?,state?,zip?,lat?,lon?,miles?,brand?,sources[]}`
- `Place {label,lat,lon,city?,state?,country}`; `findPlace(text, ctx): Promise<Place | null>`
- `Discoverer {id,label,hosts[],browser,supports(c),find(q,ctx): Promise<Target[]>}`; `DISCOVERERS`
- `discover(q, list, ctxFor, onStatus): Promise<Target[]>` with status `ok | busy | none` and count
- `mergeTargets(lists)`, `fitOf(t, weights, miles): {score, why[]}`, `isIndependent(t, all)`, `targetToAccount(t): Account`

- [ ] Failing tests: Review Focus 1 to 3; Photon at the cap of 50 splits into smaller circles, at most 9 calls; Nominatim fills phone and website and waits 1 s between calls; closed breweries dropped; FDIC asks for ACTIVE:1 and drops banks outside the radius; NPPES keeps the LOCATION address only and no official's name; one failing source doesn't reject the rest; two retries before "busy"; abort stops at once.
- [ ] Implement, test, commit.

## Task 3: Market data
Files: create `packages/sources/src/market-data.ts`; test `tests/unit/market-data.test.ts`.

Produces: `fetchBase(q: MarketQuery, ctx): Promise<{rows,unit,year,source,url}>`, `busiestMonth(article, ctx)`, `worldPopulation(country, ctx)`.

- [ ] Failing tests: every Data USA URL contains one `Year:`; age sums only matching ages; income sums only matching buckets; business counts use the NAICS code.
- [ ] Implement, test, commit.

## Task 4: Workspace, hosts, routes
Files: modify `workspace.ts`, `store.tsx`, `csp.ts`, `router.ts`, `Shell.tsx`, `meta.ts`, `Settings.tsx`; `packages/core/src/scoring.ts` (`dedupe`).

- `Workspace` gains `finders: string[]`, `searches: SavedSearch[]`, `fit: FitWeights`.
- `dedupe` keeps same-named rows apart when both have different addresses.

- [ ] Failing tests: a workspace and a backup without the new keys open with defaults; `allowedHosts` has no new host until a finder is on; same name with two addresses stays two rows; same name without addresses still merges.
- [ ] Implement, run the full unit suite, commit.

## Task 5: Find screen
Files: create `apps/web/src/screens/Find.tsx`; test `tests/e2e/find.spec.ts` with faked responses.
- [ ] Browser tests: turn on, search, filter, tick, add to Companies; one source down; all down shows Retry; unknown type offers close matches; saved search reruns and marks new; 390 px has no sideways scroll; no request before "Turn on".
- [ ] Implement, test, live check, commit.

## Task 6: Market screen
Files: create `apps/web/src/screens/Market.tsx`; test `tests/e2e/market.spec.ts`.
- [ ] Browser tests: "pet owners in New England" shows a range, source links, six bars, three channels; editing the share changes the size; unknown segment shows an empty share box and no size; "Find targets" opens Find filled in; 390 px.
- [ ] Implement, test, live check, commit.

## Task 7: Website scan, CLI, docs
Files: modify `packages/sources/src/bridge.ts` (phone from `tel:` links and JSON-LD; robots.txt), `packages/cli/src/cli.ts`, `docs/guide.md`, `README.md`, `tests/docs/shots.spec.ts`.
- [ ] Failing tests: phone read from `tel:` and JSON-LD; a disallowed path is not fetched; `potluck find dentists --near "Providence, RI"` writes CSV; `potluck market "pet owners in New England"` prints range and sources.
- [ ] Implement, docs and screenshots, full checks, swarm code review, fix, commit.

## Status (2026-12-22)

All seven tasks built on branch `find-market`. See "Changes while building" in the design for differences from this plan.
