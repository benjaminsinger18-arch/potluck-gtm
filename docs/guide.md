# Potluck guide

Everything Potluck does and how it works. To watch it work, open the [live demo](https://potluck-gtm.vercel.app/#demo/guide) or press **Guide** in the sidebar: Potluck runs on made-up companies while a mouse uses it. **Tour** next to it shows you around your own. The ⓘ next to each title in the app opens its section here.

- [About](#about)
- [Getting started](#getting-started)
- [Your password and privacy](#your-password-and-privacy)
- [Setup wizard and packs](#setup-wizard-and-packs)
- [Market](#market)
- [Find](#find)
- [Prospects](#prospects)
- [Companies](#companies)
- [Free data sources (Find info)](#free-data-sources-find-info)
- [Ranking](#ranking)
- [Similar](#similar)
- [Changes](#changes)
- [Decision makers](#decision-makers)
- [Drafts](#drafts)
- [Playbook](#playbook)
- [AI providers](#ai-providers)
- [Settings](#settings)
- [Your style](#your-style)
- [Command line](#command-line)
- [A weekly routine](#a-weekly-routine)
- [Troubleshooting](#troubleshooting)
- [Security model](#security-model)
- [Paintings](#paintings)

---

## About

**Potluck helps anyone who reaches out to organizations decide who to contact, when, and what to say.** It's free, open source and private: no account, nothing sent unless you turn it on.

![Landing page](img/gate.png)

### What you can use it for

| You are | Use Potluck to |
|:---|:---|
| A startup or B2B company | Rank a lead list against your ideal customer, spot companies that just started hiring or changed tools, and draft first emails. |
| An engineering or dev-tools team | Find companies whose public GitHub, tech stack or new subdomains match your product. |
| A small or local business | Turn a list of nearby businesses into a short list worth calling, with a first message ready. |
| A government or public-sector team | Rank vendors, partners or agencies to engage, using public data only. |
| A college club or student org | Pick sponsors and partners worth asking, and draft the ask. |
| A nonprofit | Find funders and corporate partners most likely to give, and write the first note. |

It also has industry packs for telecom, manufacturing, healthcare, life sciences, banks, construction, logistics, retail, education, energy, agencies, hospitality and nonprofits.

### What it does

1. **Sizes a market.** Type who you want to reach and where, and get a sourced size and the best ways to reach them. See [Market](#market).
2. **Finds companies.** Every US network and data center, ranked, or local businesses by type and town, from free public sources. See [Find](#find).
3. **Ranks your list.** Import companies, score them with rules that fit your world, and sort them into groups A, B and C. See [Ranking](#ranking).
4. **Spots who's ready.** Pull free public signals (hiring, tech stack, launches) and see what changed since last time. See [Free data sources](#free-data-sources-find-info) and [Changes](#changes).
5. **Drafts the first email.** Emails or 5-step sequences from templates, with anything that needs a human check highlighted. See [Drafts](#drafts).

### Finding your way around

The menu has five parts. The other pages are tabs at the top of the page they belong to.

| Menu | Pages |
|:---|:---|
| **Dashboard** | Who is worth a call, the numbers, and what to do next |
| **Find** | Find, [Market](#market), [Similar](#similar) |
| **Prospects** | Prospects, [Companies](#companies), [Changes](#changes) |
| **Drafts** | Email, LinkedIn, Call |
| **Settings** | Settings, [Playbook](#playbook), [Ranking](#ranking) |

On a phone the five parts sit at the bottom of the screen. **Ctrl+K** (⌘K on a Mac) opens any page by name.

### What it doesn't do

Potluck never emails your prospects or posts anything, and there is no account. Your data stays in your browser, encrypted. (The hosted site can send you a password reset code, if you turn that on.)

## Getting started

You have three ways to run Potluck. All three are the same app.

| Way | When to use it | How |
|:---|:---|:---|
| **Website** | Quickest. | Open https://potluck-gtm.vercel.app |
| **As an app** | You want it in your dock or on your phone's home screen. | Open the website, then "Install" in the address bar (Chrome/Edge) or Share → "Add to Home Screen" (Safari). Same vault as the website. |
| **On your computer** | You want your own computer to ask the sources instead of Potluck's server, or you want to work offline. | `npx potluck-gtm serve` (needs Node.js 20+) |
| **Command line only** | You live in the terminal, or you want to script it. | `npx potluck-gtm --help` (see [Command line](#command-line)) |

▶ **From password to dashboard in under 20 seconds:**

![Video: getting started](img/video-getting-started.gif)

After setup you land on the dashboard: your best companies, what changed, the next step. **Open the pot** shows a coin for each company, by group.

![Dashboard](img/dashboard.png)

On a phone it's the same app, one column:

<img src="img/phone.png" alt="Potluck on a phone" width="300">

The website and the local app keep **separate vaults**, because a browser stores data per address. To move a workspace between them, use **Backup** and **Restore** in Settings → Backup & data.

## Your password and privacy

The first screen asks you to set a password. It creates an encrypted vault in this browser.

- **Encryption:** AES-GCM-256. The key comes from your password through PBKDF2 with 600,000 rounds. The key stays in memory only while the vault is unlocked.
- **Reset by email** (hosted site, optional): add an email when you set your password, or later in Settings → Privacy. "Forgot it?" on the lock screen then emails you a code, and the code lets you set a new password. Your data stays.
  - It works only in the browser where your data is. The code opens nothing on its own: the other half of the key never leaves your browser.
  - Anyone who can use both your browser and your email can get in.
  - Clearing the browser's data deletes your companies too. A backup is the only way to get those back.
- **Without a reset email, the password can't be recovered.** Write it down.
- **Auto-lock:** the vault locks itself after a set number of idle minutes (Settings → Privacy). Press **Lock** in the top bar to lock it now.
- **Backup reminder:** your work is saved only in this browser. Once you have contacted someone or have 25 companies, the Dashboard reminds you to download a backup, and again 30 days after the last one. **Later** hides it for a week.
- **Start over:** on the lock screen, "Forgot it?", type `delete`, then **Delete everything** deletes the vault from this browser. Nothing can bring it back.
- **One tab at a time:** opening the vault in a new tab closes it in the old one ("Open in another tab"). **Use here** takes it back after your password.
- **Saving:** every change is encrypted and saved within a moment, and again when you close or hide the tab. There is no save button.

What leaves your device:
- **Nothing,** until you turn on a data source or pick a cloud AI provider. Setup turns on the sources that fit your field. They send only when you press **Find info**, **Find contacts**, **Find**, or the call or email icon of a company you have nobody at, or open a company while **Their website** is on (it reads that company's own site).
- Every outbound request is listed in the **activity log** (the "lookups" counter in the menu, also under Settings → Privacy). Requests to hosts you haven't turned on are blocked, and shown as blocked.

## Setup wizard and packs

The setup wizard runs after you create a vault. You can run it again from the command palette (**⌘K / Ctrl+K → Redo setup**). It has five steps, all optional: **Skip setup** takes you straight in, and you can fill things in later in Settings. Use the arrow keys to move between choices, Space or Enter to pick. If you reload in the middle, setup picks up at the same step.

![Setup: pick your field](img/setup.png)

1. **Field:** pick a pack. Pick just one, from either group:
   - *What you are*: Startup or B2B company, Engineering or dev tools, College club or student org, Small or local business, Government or public-sector team, Nonprofit raising support.
   - *Or who you sell to*: Telecom/ISPs/data centers, Manufacturing, Healthcare providers, Life sciences, Banks/credit unions/insurers, Construction and real estate, Logistics, Retail and e-commerce, Education, Energy and utilities, Professional services, Hospitality, Nonprofits.
2. **Product:** your company, your product, and **What it does**. These fill the drafts. Drafts say "{product} {what it does}.", so write it as a verb phrase that finishes that sentence, for example "closes month-end in 3 days, not 10".
3. **Buyer:** the role you reach out to and the trigger that makes them ready.
4. **AI:** pick an AI provider, or none. **Free key** ones need no card. Paste the key in Settings → AI, where you can also change this any time.
5. **You:** your name, the opt-out line, and whether you email people in the EU or UK (adds a lawful-basis check to every draft).

| Product | Buyer |
|:---:|:---:|
| ![Setup: product](img/setup-product.png) | ![Setup: buyer](img/setup-buyer.png) |
| **AI** | **You** |
| ![Setup: AI](img/setup-ai.png) | ![Setup: you](img/setup-you.png) |

**Have a playbook?** Press **Have a playbook? Skip the questions**. Potluck reads who you sell to and picks the field for you; change it at the top if it guessed wrong. Then see [Playbook](#playbook).

After setup, a short tour points at the five parts of the menu, and at **Decision makers**, where the job titles decide which contact comes up:

![Tour](img/tour.png)

**What a pack contains:**
- **Scoring rules** and group cut-offs. Group A starts at 55% of the highest score one company can reach, group B at 35%. Only rules that are on count, and number ranges that can't both match (say 10-49 and 50-1,000 staff) count once. Picking a pack sets the cut-offs; after that they stay where you put them.
- **Email templates** and a 5-step sequence.
- **How deals happen** in that world: channels that work, the buyers to reach, rules to follow, and the free data sources worth turning on. All of this is on the **Playbook** screen.

Switching packs later replaces the scoring rules and templates; your accounts stay. Each pack also turns on its own free data sources (the default pack too). If you changed the data sources by hand, a pack switch leaves them as you set them.

## Market

![Market](img/market.png)

Type customers and a place in your own words, then press **Count them**. Examples: `guitar players in houston tx`, `moms with toddlers in brooklyn`, `wedding photographers london uk`, `tesla owners bay area`, `dentists in Ohio`. With no place, it sizes the whole US.

**Connect a free AI** to size any group. Press **Get a free Groq key** (no card), paste it, press **Connect**. Any other provider from [AI](#ai-providers) works too, but only Groq searches the web here. Without an AI, Market still counts the place, and sizes the groups it has published surveys for (pet owners, renters, runners and so on).

**What happens with an AI**
1. It reads your sentence: who, where, ages, income. Potluck checks each part, so a made-up place or group is dropped.
2. An answer shows within seconds: a real count for the place × the AI's first estimate, plus ways to reach the group.
3. **Checking the web**: Groq looks for a published figure, and for clubs, shops and events in the area. A figure is used only if it is on a page it opened, and a place is listed only if it was on one.

Groq's free plan covers roughly 5 to 10 web checks a day. They have their own allowance, so step 2 still works after that. The limits count per Groq account, not per key. **Free AI is used up** shows how long to wait; the allowance comes back bit by bit. Answers are kept for a day, so asking again costs nothing.

**How the number is made:** a count × a share.

- **The count** comes from the US Census. Households and people use the American Community Survey (5-year, 2024). Businesses use County Business Patterns (2022), which counts places with employees, so solo businesses without staff are missing. A town is sized by its county, and the label shows which one. A metro area adds up its counties. If no county can be matched, the state is used.
- **The share** comes from published national surveys, a page found on the web, or the AI's estimate. The first two are linked next to it. Two surveys that disagree give a range. The same share is used everywhere, so local differences aren't captured. Type your own numbers to change it.
- **Counted directly:** homeowners, renters, age groups, veterans, people working from home and business types need no share.

**Marks**
- **AI guess**: no published figure was found, so treat it as a rough size. **Estimate**: built from a survey share. **Your estimate**: you changed the share.
- **At most**: the figure found covers a wider group than yours.
- **"..." not counted**: words the count leaves out. Connect an AI to include them.
- **Assumed unrelated**: two filters (such as income and owning a home) were multiplied as if one doesn't affect the other. In real life they often do.
- **Age not counted** (or income, sex): the filter couldn't be applied, so the size ignores it. The Census groups all incomes from $200,000 up, so a higher cutoff counts everyone from there.

**Other countries** use the population of the country (World Bank) or of the city or region (Wikidata). There is no free count of businesses there, so the AI estimates that number.

**Reach them** lists places and people this group already goes to, each with a first step. Linked names are real places, found on the web or on OpenStreetMap. Check opening times before you go.

**Find targets** opens [Find](#find) with a business type that serves this market. **Copy** and **Download** give you the result with every source.

## Find

![Find](img/find.png)

Find looks for companies that would buy from you, checks each one, and ranks them with your own [rules](#ranking).

1. **Who**: the kind of company, like *regional hospitals* or *daycares*. Several work too, with commas between them. With an AI connected, an empty box offers **Pick for me**.
2. **Where**: a town or ZIP, a state, a country, or the whole United States.
3. Press **Find**. The first time, it shows the sites it will ask and waits for your **Turn on**.

A town or ZIP searches maps and public registers ([Local businesses](#local-businesses)). Anything bigger, or a kind the map doesn't know, searches the web.

What happens then:

- **Web search** works with any connected AI. Groq searches state by state, and Potluck takes the websites from the real search results. Gemini searches with Google and also names companies it knows; on a free key the search is sometimes busy, and then you get the ones it knows. Any other AI names companies it knows, and the source is called **AI**. Either way only companies whose own website answers and matches are listed. A new press tries other states.
- **News** looks for recent headlines about such companies growing or building. The headline, its date and its link become **Why now**. The free news service is often busy; the other sources don't wait for it.
- **Networks** and **Resellers** add the best matches from public records, when you sell to networks (the *Telecom, ISPs & data centers* pack).
- **Every company found is checked on its own website.** Ones that don't exist, are for sale, are about someone else, or show no need for what you sell are dropped. Potluck reads the homepage and the team, about and contact pages, respects robots.txt, and keeps the phone, LinkedIn page and place.
- **Contact** is filled in only when the name and job title stand together on that website. Potluck never guesses an email address.

Companies you already have, your customers and excluded ones never show up. Click a row for the facts, tick the good ones and press **Add to Prospects**. You can leave the screen while it searches; results stay until you lock the app or start again.

**Proof, 0 to 4** counts what held up: the website was read, it shows a clear need, there is a dated reason, and a person is named. Use the field `strength` in a ranking rule to reward it.

**No AI connected?** Press **Find**, pick a chat app, let it search, and paste its answer. Those companies go through the same website check.

Groq's free plan allows about 100 requests a day per model. One search uses about 4 per kind of customer. Websites are read by Potluck's own server on the live site, or by the helper app if you run Potluck yourself. Without either, Groq's finds are listed but not checked, and the other AIs can't be used here.

| Source | What you get | What it sends, and where | Runs in |
|:---|:---|:---|:---|
| Web search | Company websites | What you sell, the kinds of customer and the place, to your AI | Browser |
| Website check | Contact, phone, place, need | The website's address, to Potluck's server; then the public text of that site, to your AI | Browser |
| News | Dated headlines | Search words and the place, to api.gdeltproject.org | Browser |
| Networks | Networks and data centers | Only a request for the US lists, to www.peeringdb.com | Browser |
| Resellers | Who sells IT gear to US schools | The product, the years and seller names from the records, to datahub.usac.org | Browser |

### Networks

Shows when you sell to networks (the *Telecom, ISPs & data centers* pack). Every US network and data center on [PeeringDB](https://www.peeringdb.com), best first: ISPs, carriers, cloud, enterprises, universities, data centers and government.

- **Narrow it down** by name, city, ASN, state, type or group. **New ports** means exchange ports added in about the last six months. **100G** and **400G** go by the fastest exchange port.
- **Companies you already have** never show up, and neither do your customers. They are matched by website or exact name, on your device.
- **Click a row** to see its type, exchanges, ports and the reasons behind its score.
- **Most like yours** appears once five of your companies are matched. It moves up networks that share their type, size, port speed and state.
- **Fill in** adds the website and network details to companies you already have. What you entered stays.
- **Rank companies** replaces your ranking rules with the network ones, so Companies uses the same scores. Your templates stay.
- **Huge** means 100 or more sites, or 2 Tbps or more of fast ports. A site is an exchange or a data center.

One row is one owner, even with several networks. PeeringDB is filled in by the networks themselves, so smaller ones can be missing or out of date. Its contacts are for network operations, so Potluck doesn't load them; never use them for marketing. The list is kept, encrypted, and refreshed after 24 hours. PeeringDB gives out each list about once an hour per internet connection; if you hit that, Potluck uses its last list, up to a week old, or says how long to wait.

### Resellers

Shows with the same pack. Everyone who sold a product to US schools through the federal E-Rate program, from [USAC open data](https://opendata.usac.org): how many schools buy from them, how much they sold, the contact they registered, and where they sell. For transceivers it also counts how many of their buyers accept third-party ones. Choose another product, such as switches or cabling, at the top. A website is shown only when the contact's address clearly belongs to the company.

### Local businesses

Shops and offices around a town. Type the kind in **Who** and a town or ZIP in **Where**. Results appear as each source answers. Change the distance above the list. If several towns share the name, choose the right one next to the count.

| Source | What you get | What it sends, and where | Runs in |
|:---|:---|:---|:---|
| OpenStreetMap | Local businesses, phones, websites | The place, business type and distance, to photon.komoot.io and nominatim.openstreetmap.org | Browser |
| OpenStreetMap, full | More of the same, when its busy server answers | The same, to overpass-api.de | Browser |
| Federal contractors | Businesses paid by federal contracts | The town and industry code, to api.usaspending.gov | Browser |
| Open Brewery DB | Breweries, skipping closed ones | The location, to api.openbrewerydb.org | Browser |
| FDIC banks | Insured banks, by main office | A box around the place, to api.fdic.gov | Browser |
| College Scorecard | Colleges | The location, to api.data.gov | Browser |
| Health providers | Registered practices (organizations only, never people) | The town and specialty, to npiregistry.cms.hhs.gov | Helper app |
| State and city registers | Licensed contractors in Washington and Oregon, child care centers in Texas, New York City restaurants, New York nursing homes and clinics. Phone, and often the person in charge | The town and trade, to data.wa.gov, data.oregon.gov, data.texas.gov, data.cityofnewyork.us and health.data.ny.gov | Browser |
| Nonprofits | Nonprofits that file with the IRS | The town, to projects.propublica.org | Helper app |

Federal contractors, Health providers, Nonprofits and most registers search the town only, whatever the distance. Only the sources that fit the business type are asked. A source that doesn't answer is left out. The ones marked *Helper app* run only with `npx potluck-gtm serve`.

**Fit** is 0 to 100: has a phone, has a website, is nearby, looks independent, and appears in several sources. Hover a score to see why. Pick **Change score** in the sort menu to change what matters. **Independent** means the map doesn't tag it as a chain and the name shows up fewer than three times nearby. It's a good hint, not proof.

**Scan websites** (helper app only) reads up to 40 of the sites found, for a published phone and role inboxes such as `info@`. It follows each site's `robots.txt`.

**Save** keeps a search. Run it again later and anything not seen before is marked **New**. Answers are kept for 24 hours, so check back the next day or later.

**Add to Prospects** copies the ticked rows to [Prospects](#prospects), ready to [rank](#ranking) and [draft](#drafts) for. Same-named businesses in different towns stay separate. Unsaved results clear when Potluck locks.

**Good to know:** free maps miss some businesses, especially trades that work from a van. Check a phone number before you rely on it, and follow the calling and email rules where you live.

## Prospects

![Prospects](img/prospects.png)

Companies you want to win: everything you save from [Find](#find), plus lists you add here with **Add**. They are scored and drafted like the rest, but stay out of [Companies](#companies).

The four stacks are your groups: gold for A (**High potential targets**), silver for B (**Contact next**), copper for C (**Not a fit yet**) and rock for **Other**. Press one to see only that group. Press it again, or **Show all**, to go back.

Won one? Open it and press **Mark as customer**. It moves to Companies and gets no more drafts. A company on your customer list is never shown as a prospect.

## Companies

Your own companies.

![Companies](img/accounts.png)

**Add** (Companies → **Add**, or ⌘K → Add companies):
- **CSV, Excel (.xlsx, or .xml from Excel) or PDF** from any CRM or spreadsheet, read on your device. Excel uses the first sheet with data; save an old `.xls` as `.xlsx` first. A PDF needs a table or list with real text (not a scan), so check the rows before you add them. Potluck looks for a name column (`name`, `company`, `account`...) and a domain column (`domain`, `website`, `url`...). Wrong column? Change **Company column**. Every other column becomes a field you can score on. Rows with the same company become one company, so an order export with 27 orders from one customer adds 1.
- **A list of domains**, one per line, on the **Domains** tab.
- Duplicates are merged by domain, or by name when one copy has no domain. Importing a company again updates it with the newer values.

**Special columns.** These are read as lists, split on `;` or `|`: `jobs`, `tech`, `mentions`, `repos`, `subdomains`, `notes`. Example: `tech` = `HubSpot;Slack;AWS`.

**Icons** (hosted site) shows each company's own icon, read from its website through Potluck's server. A company with no logo anywhere gets a drawing of what it does, like a bank, a truck or a shop. Turn it off in Settings → Data sources.

**The table** shows each account's group and score. Click a website to open it in a new tab. Click **Group**, **Company** or **Score** to sort; click again to reverse, a third time to go back to the default order. Click a row to see who to reach and how, then every rule that matched, with its points, and how close it is to your customers if you've used [Similar](#similar).

**Work through the list:** **Start with ...** on the Dashboard opens the best company you haven't contacted. The arrows at the top of the panel, or the **J** and **K** keys, move to the next and previous company in the list behind it, in the order and filter you see.

**Edit or delete one company:** open it, then **Edit** (name, domain and fields; Save) or **Delete** (click twice). **Exclude** keeps it but never drafts it. **Undo** shows for a few seconds after deleting or excluding.

![One company opened](img/company.png)

**Export** gives you a CSV with group, score and reasons for the companies on screen: the open group, type, search and sort. Clear them to export everything. Cells that start with `=`, `+`, `-` or `@` are escaped so spreadsheets can't run them as formulas.

## Free data sources (Find info)

Press **Find info** on Companies or Prospects (or ⌘K → Find info), switch on the sources you want, or **Turn all on**, and press **Find info** again. **More places to look** shows the rest. It looks up the companies on that screen only. To look up one company, open it and press **Find info** there. The message at the end says how many got something new, and why a source failed. What you typed yourself is never changed.

The table says exactly what each source sends, and to whom. Results are cached, encrypted, for 24 hours.

| Source | What you get | What it sends, and where | Runs in |
|:---|:---|:---|:---|
| Their website | The person who holds the job you sell to, with the number and address printed for them, what they do, LinkedIn page, careers page, news, shared inboxes, and the people named on their team page, unless its `robots.txt` says no | The company's web address, to Potluck's server, which reads the pages and keeps nothing. With `npx potluck-gtm serve`, your computer reads them instead | Browser, or helper app |
| Map listing | A phone number and email, as a backup when their own website gives none | The company's name and town, to nominatim.openstreetmap.org | Browser |
| US bank facts (FDIC) | Assets, deposits, profit, late loans, business loans, staff, growth, branches opened and closed, and banks they bought, for US banks | Up to four words of the name, to api.fdic.gov. Only for companies that look like banks | Browser |
| US credit union facts (NCUA) | Head office phone, members, staff, assets, deposits, late loans and branches, for US credit unions | Nothing. The official list comes with Potluck and is searched on your device | Browser |
| US health care register | Phone number, the official in charge with their title, and the kind of care, for US hospitals, clinics, dentists and pharmacies | The company name and state, to npiregistry.cms.hhs.gov, through Potluck's server | Browser, or helper app |
| Vehicle and parts makers | Who runs it, a phone number, an email and what they build | The company name, to vpic.nhtsa.dot.gov. Only for companies that make things | Browser |
| Companies with trucks | A named officer, phone number, work email, trucks and drivers, for any US company that runs its own trucks | The company's name, state and web address, to data.transportation.gov | Browser |
| Open jobs | Open jobs from public job boards | A guessed company slug (like `acme`), to the public Greenhouse, Lever, Ashby, SmartRecruiters and Workable APIs | Browser |
| Tools they use | Email provider and SaaS tools, from public DNS records | The company domain, to Cloudflare's public DNS-over-HTTPS resolver | Browser |
| Size and industry | Industry, HQ, size, parent company, head office phone and email, and the chief executive | The company domain, to the public Wikidata SPARQL endpoint | Browser |
| Legal name and parent | Registered name, head office, parent company | The company name, to GLEIF, the public register of legal entities | Browser |
| News headlines | Recent headlines that name the company | The company name, to the free GDELT news search (slow: one question every 8 seconds, asked last) | Browser |
| iPhone app | Rating, number of ratings, last update | The company name, to Apple's public App Store search. Only an app that names the company's own website counts | Browser |
| Government contracts | US federal contracts of the last two years, and which agencies | The company name, to api.usaspending.gov | Browser |
| Factories and plants | Where the plants are, inspections and pollution fines of the last five years | The company name, to the US EPA (echodata.epa.gov). Only for companies that make, grow or move things | Browser |
| Research grants | National Science Foundation grants of the last five years: how many, how much, and for what | The company name, to api.nsf.gov | Browser |
| Website age | The year the web address was registered | The company domain, to the public registry for .com, .net and .org | Browser |
| Website rank | How busy the website is, and if that is going up or down | The company domain, to Tranco | Browser |
| Wikipedia interest | How many people read about them last month, and if that jumped | The company domain, to Wikidata, then the article's name, to Wikipedia's page counts | Browser |
| French companies | Who runs it, staff size, yearly sales, founding year, open offices | The company name, to the French register, only for companies in France | Browser |
| Norwegian companies | Who runs it, phone, email, exact number of employees, founding year, town | The company name, to the Norwegian register, only for companies in Norway | Browser |
| Finnish companies | Line of business, founding year, town | The company name, to the Finnish register, only for companies in Finland | Browser |
| Czech companies | Founding year, town | The company name, to the Czech register, only for companies in Czechia | Browser |
| FDA recalls | Drug, device and food recalls of the last three years | The company name, to api.fda.gov. Only for health and food companies | Browser |
| Product recalls | US recalls of consumer products of the last three years | The company name, to saferproducts.gov | Browser |
| Clinical trials | Trials running now | The company name, to ClinicalTrials.gov. Only for health companies | Browser |
| Nonprofit money | Yearly income and assets of US nonprofits | The name, to ProPublica's nonprofit search. Others are skipped. Goes through Potluck's server | Browser, or helper app |
| GitHub | Public repos, languages, recent activity | A guessed org name, to the public GitHub API (60 lookups an hour) | Browser |
| Developer packages | Packages on npm, and weekly downloads of the top one | The company's web name (like `acme`), to npm's public search | Browser |
| AI models | AI models and datasets on Hugging Face, and the most used one | The company's web name (like `acme`), to huggingface.co | Browser |
| Hacker News | Launches and mentions | The company domain, to the public HN Algolia search API | Browser |
| Networks (PeeringDB) | Network type, exchanges, data centers, fast ports, and each new port with its place and month | Only a request for PeeringDB's public lists; your companies are matched in your browser | Browser |
| New web pages | New subdomains, often a sign of a launch | The company domain, to crt.sh (slow: one company at a time, asked last) | Browser |
| US public companies (SEC) | Head office phone and facts on US public companies | SEC's number for the company, to data.sec.gov. The name is matched on your device, against a list that comes with Potluck. Goes through Potluck's server | Browser, or helper app |

Sources that search by name skip names too common to trust, like "First State Bank", and count a match only when the name is the same. When you know the state, it has to agree too.

**Who to reach.** Press **Find contacts** above your prospects. Potluck looks in this order and stops trusting a weaker place once a better one has the answer: their own website, official registers (health care, vehicles, credit unions, Norway, France, SEC), Wikidata, then the public map. Every number and address says whose it is:

- **Direct** is the person's own.
- **Lending team**, **Sales team** and so on is that department's.
- **Main line**, **Head office**, **Shared inbox** and **Map listing** are backups. Ask for the person by name.
- **Likely address, not confirmed** is made from how a colleague's address is written.
- **The web**, last: with an AI that can search, Potluck looks for a person when their website names nobody.
- Found someone on LinkedIn yourself? Press the LinkedIn button at a company without a name, and paste the name or the profile link into the box that shows up.
- **People** on a company's panel: press a name to open that person on LinkedIn.
- **Photos** come by themselves only from the company's own team page, and only when the page ties the photo to that name. Else you see initials. LinkedIn lets no program read its photos: open the profile, right-click the photo, copy it, and press Ctrl+V in Potluck. It stays on your device.
- **No contact found** shows only when every place answered and none had anything.

Some websites turn automated visits away. Potluck doesn't work around that, so those rely on the registers and the map.

**People:** the top person on the team page becomes **Contact**, with their title and a link to the page. The rest are kept under **People**. Pages can be out of date, so check before you write.

![Settings: Data sources](img/settings-data-sources.png)

**The helper app (local bridge).** Browsers block some sites (CORS). Run `npx potluck-gtm serve` and the app opens already connected to a small bridge on your computer. Settings → Data sources shows whether the helper app is running. See [Security model](#security-model) for how the bridge is locked down.

## Ranking

![Ranking](img/scoring.png)

Every account gets points from rules. The total sets the group.

The **score** in Companies, Dashboard and Find runs from 0 to 99: A is 80 to 99, B is 50 to 79, C is below 50. It starts from the points. Companies with the same points are then told apart by the amounts behind your rules, such as how many sites or staff, and by how much is known about them, and placed against each other. Two companies with the same facts get the same score. Adding companies can move a score by a few, never the group. Open a company to see its points and the reasons.

### Companies fill in by themselves

Rules can only score what Potluck knows. Press **Find contacts** once and Potluck keeps looking in the background from then on, best companies first. There is nothing to press again.

- With a free [Groq](#ai-providers) key it also searches the web for each company with something missing: who to ask for, website, staff and industry.
- A person counts only when the search results name them at that company, in that town or state. Otherwise the company stays without a name.
- When the free limit is used up it waits ten minutes and goes on. Your own searches have a separate limit.
- **Telecom, ISPs & data centers:** turn on PeeringDB under Settings, Data sources. Matching happens on your device, so no company name is sent.

**What is sent to the AI:** company name, town, state and the job title you look for. Not contacts, money or anything else from your file.

**Apollo** (hosted site only): press **Apollo** on Companies or Prospects, paste your own API key and pick how many companies. Apollo takes 1 credit for each company it finds, from your account; the button shows the most it can use. Potluck never asks Apollo about the same company twice. Apollo doesn't answer browsers, so your key and the company names and websites pass through Potluck's server, which doesn't store or log them. The key is kept encrypted in your browser.

AI answers can be wrong. Potluck fills blanks only, never changes what you entered, and keeps the page the AI used under **source**. Check it before you rely on it.

### Rules by AI

Say what a good customer looks like and let an AI write the rules. Leave the box empty to use your answers from setup.

1. Type what you want, for example "100G ports in the US, no universities".
2. If an AI is connected in [Settings](#settings), press **Make rules**. If not, pick ChatGPT, Claude, Copilot, Perplexity, Grok or Le Chat: it opens with the request filled in, and a copy is on your clipboard in case it opens empty.
3. Paste the answer back. The rules and cutoffs change at once. **Undo**, at the top of the page, puts the old ones back, even if you left the page in between. The same goes for **Reset**, which brings back the usual rules for your field. Undo lasts until you lock Potluck or close the tab.

With 20 or more companies, the cutoffs fit your list: about the top 10% go in A and the next 30% in B. **Auto**, next to How they score, does the same after you change rules or companies yourself.

To adjust, ask again: "count new ports more". The other rules stay.

**What the AI sees:** the text you type, your setup answers, your current rules, and totals for each column, such as "country: US (40), DE (12)". It never sees company names, contacts or rows. Columns about people, contact details, tax ids, balances or payments are left out, and a value shows only when at least two companies share it. With a chat app, this text goes to that app under its own terms.

If you picked **Telecom, ISPs & data centers** in setup, [Find](#find) ranks networks with these rules too.

### Change rules by hand

- **Drag a weight** and every account re-scores right away. Group counts animate as they change.
- **Turn rules on or off** with the switch next to each one.
- **Group cut-offs** (A and B) are sliders.
- **Every change is logged with its date** in the Playbook log, so you can see later why a company moved.

▶ **Move a cut-off or a rule's points and watch companies change group:**

![Video: ranking](img/video-ranking.gif)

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

**Override groups** pull accounts out of A/B/C into their own lane:
- **Customer**: matches your customer list. Listed in A, B or C by score, with a tag. Never drafted.
- **Check**: might be a customer (a fuzzy name match). Also listed by score. A human decides.
- **Excluded**: on your exclude list. Never drafted.
- **Enterprise / Offshore**: set by pack rules, for accounts that need a different motion.

**Share rules:** **Import / export** copies your rules (no account data inside) or loads someone else's.

## Similar

![Find similar](img/lookalike.png)

Learn which traits your existing customers share.

1. Paste your customers' domains (one per line), or a CSV with company and domain columns. New ones are added to Companies too.
2. Under **Match on**, pick the traits to compare (fields and lists). Numbers are grouped into ranges automatically. The ones in use come first, and **+N more** shows the rest.
3. Press **Find similar**. It needs at least 2 customers. Potluck computes the lift of each trait: how much more common it is among customers than among everyone else. Traits that fewer than 3 companies have are ignored.
4. **Weight in ranking** sets how much this counts. Each account gets a **lookalike percentile**, and a **blend** score: `points + (percentile − 50) × weight`. The 0 to 99 score moves too, but stays in its group's range.

**Most similar** lists the ten closest companies and what each one shares with your customers. **% alike** is how much of what your customers have in common that company has too: 100% means the best match on every trait you picked. Rarer traits count for more. Click a company to open it.

Nothing can be deleted here. Press one of **Your customers** to open it; **Not a customer** is at the bottom of its panel.

![Similar with results](img/lookalike-results.png)

▶ **Add customers, then Find similar:**

![Video: similar](img/video-similar.gif)

Keep in mind: this shows who *bought*, not who answers cold email. Use it as a tiebreaker.

## Changes

![Changes](img/signals.png)

It shows what changed between two points in time.

1. **Save today**: press it to save today's view of every account.
2. **Find info later**: in a few days or weeks, run Find info again.
3. **Compare**: every difference becomes a dated event: new account, removed, score up or down, new group, new jobs, new tech, new subdomains. Numbers that move a little every day, like website rank or downloads, count only when they move by a quarter or more.

![Changes after Save today](img/signals-saved.png)

The **Act now** tab lists new triggers on group A and B accounts that don't have a draft yet. That's your best next batch. Click a change to open the company.

## Decision makers

**Prospects → Decision makers** is the page for the people. It has two parts:

- **People:** one row per company, with the name, job title, phone, email and LinkedIn link of who decides there. It saves as you type. A number or address you type is marked as that person's own, and lookups leave the contacts you typed alone.
- **Who to look for:** these titles decide which contact comes up at each company. A new title counts for lookups from then on; contacts already found stay. The founder decides in a small company; in a big one it is the head of a team, and which team depends on the industry. Potluck fills in a sensible title for 15 kinds of company in three sizes. Type over any of them, or press **Fill in with AI** to fit them to what you sell.

When companies have nobody yet, **Find contacts** shows above the list. Press it once and Potluck looks them all up, best group first, and from then on new companies are looked up by themselves while Potluck is open, up to 500 each time you open it. It keeps going when you change pages. **Stop** ends it.

## Drafts

![Drafts](img/drafts-letter.png)

**Open the pot** on the Dashboard shows every company as a coin with its logo (or a drawing of what the company does when it has none). Gold is group A, silver is B, copper is C, and each metal has three grades by score: 24, 18 and 14 karat gold, fine, sterling and coin silver, bright copper, bronze and rough copper. Press a coin to open its company.

**Who to reach** sits on top of every company and every draft: a name and job title, a phone number, an email address and LinkedIn. Press **Find the ... on their website** and Potluck reads the company's own pages for whoever holds the job you sell to (the first buyer in your playbook). A named person always comes first: their own number and address, then a colleague's in the same department, then the department's, then a senior person's. The main line and shared inboxes come last, and each one says whose it is. Fax, lost-card and phone banking lines are never used. When the site gives no number, a second button asks OpenStreetMap; it sends the company's name and town, and the number is marked **Map listing**.

When the best answer isn't there, Potluck uses the next best one and says whose it is: a senior person who can point you on, the main line, a shared inbox, a form, or a search. A form is one for vendors, partners or business when they have it, else the general one, never the form for their own customers. A **likely address** is worked out only when at least two colleagues' printed addresses follow one pattern, and it is marked as not confirmed. LinkedIn opens the person's own profile; Potluck doesn't read LinkedIn.

In every list, the three icons do one thing each. They work the same on the Dashboard, in Prospects, on a company and on a draft.

- **Call** shows who it is, their number and your script. On a phone, **Call now** dials. On a computer, scan the code with your phone's camera to dial there, or press **Call with Google Voice**. The code is drawn on your own screen; nothing is sent.
- **Email** shows the message to that person. **Open in Gmail** starts it in a new tab with the address, subject and text filled in. Pick **Outlook** or **Mail app** under it, and Potluck remembers. You press send.
- **LinkedIn** opens the person in a new tab, with your message already copied, ready to paste. When the company links to their profile, it opens that. Else your browser asks DuckDuckGo for their name and company and goes straight to the first profile, so check it is them before you send. With no name yet, it opens someone with your buyer's job title.
- **Sent?** After you open an email or a profile, a small card in the corner asks. **Yes** marks it sent and starts the follow-up clock. The first time, you pick where you write (Gmail, Outlook or your mail app). From then on, the email icon opens the finished email there whenever the person's own address is known. You always press send yourself.

When nobody is known yet, pressing Call or Email looks for them first: on the company's website, in public registers and on the map.

**Outside the US:** many European companies must print who runs them, with a phone number and an address, on a legal page (Impressum, mentions légales). Potluck reads it, writes the numbers with their country code and puts the job titles in English.

Three tabs, one for each way to reach out: **Cold email**, **LinkedIn** and **Call script**. Each has its own drafts and templates.

Press **Draft** (or ⌘K → Write drafts). Potluck picks the next batch: group A first, then B, one per domain, skipping customers, exclusions and anything already drafted on that tab, up to **Drafts at a time** (Settings → Backup & data). You can also open one company and press **Email**, **LinkedIn** or **Call**.

**How should it sound?** This box is on the page until you have drafts, then it moves to the **Templates** tab. Say it in plain words, such as "Short and friendly. Ask one question." and press **Make template**. Your AI writes one template for everyone, with blanks that Potluck fills in for each company. With no AI connected, copy the request into any chat app and paste the answer back. **Use the standard one** on the Templates tab brings the original back.

▶ **Draft a batch, open one, see what the AI would see, then the templates:**

![Video: drafts](img/video-drafts.gif)

**Each draft** is a letter you can edit in place (click the text). Highlighted bits need a human:
- `[verify: ...]` marks a fact Potluck couldn't confirm, like a missing field or your postal address.
- `[hypothesis: ...]` marks a guess the AI made.
Under each letter you see how many are left to check.

**After a call,** press **Answered**, **Voicemail** or **No answer**. Every call keeps its date and how it went. No answer comes back to your list two days later, up to four tries. Answered stops the follow-ups. **Undo last call** takes one back.

**After you send it,** press **Mark sent**. Potluck never sends anything itself; it only keeps the date:
- The message moves to the **Sent** tab, and the company's panel shows it under **So far**.
- The next follow-up shows the day it's due: 3 days after the first message, then 4, 5 and 7 days after the one before it. When the day comes it moves to the top, marked **Due**.
- Drafted without follow-ups? **Add follow-ups** writes them for everyone who has only a first message.
- Press **They replied** and that company's follow-ups go away.
- Pressed one by mistake? **Undo** shows for a few seconds after marking or deleting. Later, **Not sent** and **Undo reply** take it back.
- Companies and Prospects show **Contacted** with the date, or **Replied**, next to the name. A menu there shows only who you have not contacted, who has not replied, or who did.
- **They replied** is in two places: on the message under **Sent**, and on the company itself. **No reply yet** on the Dashboard takes you there.
- **To send** on the Dashboard counts what is ready or due today. The CSV export has every date and call.
- **Calls and messages** on the Dashboard shows the latest ones and what came of them.

**Templates:**
Blanks show as tags, such as **First name** or **Company**. Delete a tag like a letter. To add one, type it in square brackets, like `[first name]` or `[city]`; it turns into a tag when you click away. Any field works. **Something real about them** picks the best fact Potluck found.
- A missing field becomes `[verify: field]`, never a blank.
- The first template whose conditions match the account is used.
- The longer codes still work: `{{name}}`, `{{list:jobs}}` for the first items of a list, and `{{field | fallback}}` to use the fallback if the field is empty.

**Columns drafts understand** (when you add a spreadsheet):
- `contact`: the person. Their first name goes in the greeting.
- `trigger`: the reason to write now, such as "opened a second warehouse". It replaces **Reason to write**.
- `email_subject` and `email_body`: an email you already wrote for that company. It is used as it is. Your signature lines are added unless the email already has your postal address.

![Templates](img/drafts-templates.png)

**Follow-ups:** turn it on for the whole series: your first email and up to four follow-ups, or two LinkedIn messages. A follow-up whose subject starts with "Re:" replies to your first email.

**Blanks:** anything in brackets, like [first name], is highlighted and counted under **to check** until you fill it in.

**With AI:** say what to change under a letter, such as "Shorter", and press **Rewrite**. **AI writes each** has the AI write every draft in the batch from the facts Potluck found. With the privacy shield on, emails, phone numbers, the company's name, the contact's name and your name are swapped for tokens before the text leaves, and put back in the answer. Facts about the company, such as headlines, jobs and tools, go as they are. **What the AI sees** shows the exact text. In copy-paste mode, Potluck shows the exact prompt to paste into any chat app, and you paste the answer back. A number the AI made up, one that is in none of those facts, gets highlighted to check.

![What the AI sees](img/drafts-ai-preview.png)

**Export:** CSV, `.eml` files (open in any mail app as unsent drafts), or copy to clipboard. Potluck never sends anything.

If the bar at the top says something is missing (your product, postal address, or your name for calls), press **Add** to fill it in.

**Compliance built in:** every email ends with your name, company, postal address and opt-out line (CAN-SPAM). With the EU/UK option on, each draft carries a lawful-basis check.

## Playbook

![Playbook](img/playbook.png)

**Your playbook, in the app.** At the top of the screen:

- **I have a playbook:** paste it, or drop a file (text, Markdown, Word or PDF). Press **Read it**. With an AI connected, the AI sorts it. Without one, Potluck reads it by its headings (Buyer, Pain points, Cold email, Next steps and so on), and a chat app can do a better job. Files are opened in your browser.
- **Make me one:** say what you sell and who buys. Your AI, or any chat app, writes a first playbook.

You then see every part: product, buyer, who to find, ranking rules, email, LinkedIn message, call script, follow-ups, companies to leave alone, and to-dos. What it says about good customers waits for you in the box on Ranking. Switch off what you don't want and press **Use all**. Each part goes where it is used: Ranking, Find, Drafts, Settings and the log. **Undo** puts everything back.

- **Target:** your field and buyer. **Improve with AI** asks your AI to tighten the profile.
- **Who to look for** has its own page: [Decision makers](#decision-makers).
- **Your pack's card:** channels, buyers, rules to follow, free data sources.
- **Log:** a dated record of decisions, weight changes and notes. Add your own as a decision, a to-do or a note.
- **Export** the playbook and log as Markdown (it drops straight into Obsidian or any notes app).

## AI providers

AI is optional. With **No AI**, drafts still work: you edit them by hand.

| Choice | Cost | Data goes to |
|:---|:---|:---|
| No AI | Free | Nowhere |
| Copy-paste | Free (use any free chat app) | Only what you paste yourself |
| Ollama / LM Studio | Free, runs on your computer | Your computer |
| Google Gemini | Free tier available | Google |
| Groq | Free key, no card. Searches the web for [Market](#market) and [Find](#find) | Groq |
| OpenRouter | Some free models | OpenRouter |
| Mistral | Free plan (needs a phone number; Mistral may train on what you send) | Mistral |
| OpenAI, Anthropic Claude, Grok, DeepSeek, Cerebras, Together AI, Cohere, Kimi | Paid per use. An X or ChatGPT subscription doesn't include it | That provider |
| Any OpenAI-compatible URL | Depends | Your URL (custom hosts need `serve --allow host`) |

![Settings: AI](img/settings-ai.png)

**Set up** in Settings → AI:
1. Pick the provider.
2. Paste the key (the "Get a free key" link, or "Get a key" for paid-only providers, opens the provider's key page). The key is tested right away. For OpenRouter the key itself is checked, not just the public model list.
   ![Settings: AI with Gemini picked](img/settings-ai-gemini.png)

3. On success: the status shows **Connected**, a **Saved** notice pops up, and the model is filled in. You can pick another model from the list.
4. On failure: the status shows **Not connected** with a short reason:
   - **Invalid key**: the provider rejected the key.
   - **Ollama not running** / **LM Studio not running**: start the app, then press Test & save.
   - **Invalid URL**: the Base URL must start with `http://` or `https://`. Nothing is sent.
   - **Blocked: host**: the app's security policy doesn't allow that host. Custom hosts need the local app started with `serve --allow host`. The Activity log shows these as Blocked.
   - **Can't reach host**, **Rate limited**, **Out of credit**: network or account problems on the provider's side.

Keys are stored only in your encrypted vault and sent only to that provider, straight from your browser.

On the command line, keys go in your OS keychain instead: see [`key`](#key).

## Settings

![Settings](img/settings.png)

- **Profile:** your company, product, what it does, your name, postal address (US law, CAN-SPAM, wants one in cold emails) and opt-out line. These fill every draft. **I email the EU or UK** adds a lawful-basis check to each draft (GDPR needs one for cold email). **Re-run setup** starts the wizard again.
- **AI:** provider, key, model. See [AI providers](#ai-providers).
- **Data sources:** turn each source on or off, and see if the helper app is running. See [Free data sources](#free-data-sources-find-info).
- **Privacy:**
  - **Privacy shield** swaps emails, phone numbers, and bank or card numbers for placeholders before text goes to a cloud AI. In drafts it also swaps the company's name, the contact's name and your name. All are put back in the answer. **Find** does not swap names: the AI that checks a company sees the public text of its website, people included.
  - **Auto-lock** locks the vault after the chosen idle minutes.
  - **Allowed to reach** lists the hosts Potluck may contact. Everything else is blocked.
  - **Activity log** lists every request, allowed or blocked.
  - What's always true: data encrypted on your device, no account, no trackers, CSV exports safe from formula injection.

![Settings: Privacy](img/settings-privacy.png)

- **Appearance:** light or dark.

![Dark mode](img/dark.png)

- **Backup & data:**
  - **Backup:** export the whole workspace as one encrypted file. The backup password needs 8+ characters and you need it to restore. To share with a teammate, send the file and tell them the password another way.
  - **Restore:** press Restore, then **Replace all data**, and pick the file. It replaces everything in this vault. The file is checked first: a wrong password, or a file that isn't a complete Potluck backup, changes nothing.
  - **Drafts at a time**, and buttons to clear saved lookups, drafts, or customers and excludes.
![Settings: Backup & data](img/settings-backup-data.png)

- **Danger zone:** **Start over** deletes everything on this device. Type `delete` to confirm. Export a backup first if you need one.

## Your style

![Settings: Your style](img/settings-your-style.png)

Settings → **Your style**. Everything is optional and stays in your encrypted vault.

- **Your voice:** paste emails or posts you wrote, or your company's style guide. Add how it should sound, words to never use, and true things you may say, like "SOC 2 certified". Every message AI writes for you gets these, with the privacy shield on. Potluck also shows the habits it sees in your writing, measured on your device. A draft that uses one of your never-use words is marked, with or without AI.
- **Your look:** type your website to get its logo and main color, or pick them yourself. Buttons and links take your color, in light and dark. The rest keeps Potluck's own look, so nothing clashes. The first dot, Potluck gold, turns it off. The website lookup goes through Potluck's server, which keeps nothing.

**Keyboard:** ⌘K / Ctrl+K opens the command palette (jump to any screen, import, find info, draft, lock). Esc closes dialogs.

![Command palette](img/palette.png)

▶ **⌘K, type, Enter:**

![Video: command palette](img/video-palette.gif)

## Command line

Install nothing: `npx potluck-gtm <command>`. Or install it: `npm i -g potluck-gtm`, then use `potluck <command>`.

### `serve`
```sh
potluck serve [--port 4777] [--allow host]... [--origin url]... [--no-open]
```
Runs the app at `http://127.0.0.1:4777` plus the local bridge, and opens your browser already connected.
- `--allow host`: let the app reach another host (for example your own AI gateway).
- `--origin url`: let another copy of the app use this bridge.
- `--no-open`: don't open a browser.

### `find`
```sh
potluck find dentists --near "Dayton, OH" [--miles 25] [-o dentists.csv]
```
Asks every free source that fits, then writes one CSV, best fit first. See [Find](#find).

### `market`
```sh
potluck market "pet owners in New England" [-o market.txt]
POTLUCK_GROQ_KEY=... potluck market "guitar players in houston tx" --ai groq
```
Prints the size, its sources and ways to reach the group. Add `--ai groq` to size any group. See [Market](#market).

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

Add `--ai <provider>` to have your AI rewrite each draft (`anthropic`, `openai`, `gemini`, `openrouter`, `groq`, `mistral`, `xai`, `deepseek`, `cerebras`, `together`, `cohere`, `moonshot`, `ollama`, `lmstudio`, or `custom --base-url url`). Optional: `--model name`. Before anything goes to a cloud AI, company and sender names, emails and phone numbers are swapped for placeholders and put back in the answer (`--no-shield` turns that off). If a rewrite fails, the original draft is kept.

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

## A weekly routine

1. **Monday:** import new accounts, press Find info, then Save today.
2. **Look at Changes → Act now**: these are the accounts with a fresh reason to talk.
3. **Draft**, check every highlight, export to your mail app.
4. **Friday:** look at what worked, adjust a weight or two, and add a note in the Playbook log about why.

From the command line, `potluck weekly accounts.csv` does steps 1 to 3 in one go.

## Troubleshooting

| Problem | Fix |
|:---|:---|
| "Reload to go on" | Potluck was updated while the page was open. Press **Reload**. Your data is saved. |
| Forgot the password | It can't be recovered. "Start over" deletes the vault; import a backup if you exported one. |
| A source says **Needs helper** | Run `npx potluck-gtm serve` and use the app it opens. |
| "Local bridge not running" | The bridge token is in the link `serve` opens. Open the app from that link, not from a bookmark. |
| AI key fails | Check the error shown in Settings → AI. Gemini keys come from aistudio.google.com/apikey. |
| Find says **busy** | That free server is overloaded or limiting requests. Wait a few minutes and search again. Colleges allow about 30 requests an hour. |
| GitHub source stops | The free limit is 60 lookups an hour. Try again later. |
| Website and local app show different data | They are separate vaults. Use Backup in Settings → Backup & data. |
| A request shows as blocked | Its host isn't turned on. Turn the source on, or use `serve --allow host`. |

## Security model

- **Almost no backend.** The website is static files, with no account, database or analytics. The hosted site has four small server functions, used only if you use the feature:
  - *Reset emails:* seals your email address and reset code into a token kept in your browser, and sends the code when you ask. It stores nothing.
  - *Apollo:* passes a lookup on with your own key. It stores and logs nothing.
  - *Website reader:* reads a company's home, about, team, contact and careers pages for Find info and Find. It stores and logs nothing.
  - *Contact photos:* reads the photo next to a contact's name on the company's own team page. Part of the Company icons switch. It stores and logs nothing.
  - *Company icons:* reads an icon or logo from a company's own website. No logo service is asked. When a site turns robots away, Potluck's server looks the web address up on Wikidata. A company with no logo anywhere gets a drawing of what it does. It stores and logs nothing.
- **Content-Security-Policy** allows connections only to a fixed list of hosts, and the app blocks the ones you haven't turned on. No third-party scripts or fonts; everything is bundled.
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

## Paintings

The front page and the Dashboard show real paintings, all old enough to be in the public domain. The files come from Wikimedia Commons.

| Where | Painting |
|---|---|
| Front page | Theodor Kittelsen, *Far, far away Soria Moria Palace shimmered like gold*, 1900 |
| Dashboard | Frederic Edwin Church, *El Rio de Luz (The River of Light)*, 1877 |
