# Juice industry packs: research notes

How to sell into 14 buyer industries using free public data only.

- Research date: 2026-12-08.
- **Endpoint checks:** every endpoint marked "tested" got a live `curl` GET or POST from macOS on 2026-12-08, sent with an `Origin: https://example.org` header. The CORS column records the `Access-Control-Allow-Origin` header that came back.
  - `*` or `echo`: a browser can call the endpoint directly.
  - `none`: you need a local proxy.
- **Unverified:** anything not live-tested, or only documented, is marked **[unverified]**.
- **Cost:** every source below is $0 with no card. "Free key" means you register for a key with an email address only.
- **Scope:** no specific private companies are named as prospects. Vendor and tool names appear only as tech-stack signatures to detect.

---

## 0. Endpoint verification table (tested 2026-12-08)

| Source | Endpoint tested | HTTP | Auth | CORS |
|---|---|---|---|---|
| CMS NPPES NPI Registry | `https://npiregistry.cms.hhs.gov/api/?version=2.1&state=VT&enumeration_type=NPI-2&limit=1` | 200 | none | none (proxy) |
| CMS Provider Data Catalog (Hospital General Info `xubh-q36u`) | `https://data.cms.gov/provider-data/api/1/datastore/query/xubh-q36u/0?limit=1` | 200 with a curl UA, 403 with a browser UA (Akamai) | none | none (proxy) |
| CMS data.cms.gov Data API | `https://data.cms.gov/data-api/v1/dataset/{uuid}/data?size=1` | 200 | none | echo |
| ONC CHPL (certified EHR products) | `https://chpl.healthit.gov/rest/...` | 400 without a key | free key | [unverified] |
| FDIC BankFind | `https://api.fdic.gov/banks/institutions?filters=STALP:VT&limit=1` (the old `banks.data.fdic.gov` returns 301) | 200 | none | `*` |
| NCUA credit-union locator | `POST https://mapping.ncua.gov/api/Search/GetSearchLocations` | 200 | none (undocumented) | none (proxy) |
| CFPB HMDA Data Browser | `https://ffiec.cfpb.gov/v2/data-browser-api/view/filers?years=2023&states=VT` | 200 | none | none (proxy) |
| CFPB Consumer Complaints | `https://www.consumerfinance.gov/data-research/consumer-complaints/search/api/v1/` | 403 from the test host (bot filter) | none | [unverified] |
| GLEIF LEI | `https://api.gleif.org/api/v1/lei-records?page[size]=1` | 200 | none | `*` |
| FINRA BrokerCheck (unofficial JSON) | `https://api.brokercheck.finra.org/search/firm?query=...` | 200 | none | `*` [unofficial, may change] |
| ClinicalTrials.gov v2 | `https://clinicaltrials.gov/api/v2/studies?query.term=oncology&pageSize=1` | 200 | none | `*` |
| openFDA | `https://api.fda.gov/device/510k.json`, `/drug/enforcement.json`, `/device/registrationlisting.json` | 200 | none (a free key raises limits) | `*` |
| NIH RePORTER | `POST https://api.reporter.nih.gov/v2/projects/search` | 200 | none | [unverified]; plan on a proxy |
| PubMed E-utilities | `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&term=...&retmode=json` | 200 | none (free key optional) | `*` |
| SEC EDGAR submissions | `https://data.sec.gov/submissions/CIK##########.json` | 200 | none (SEC asks for a declared UA) | `*` |
| SEC EDGAR full-text search | `https://efts.sec.gov/LATEST/search-index?q=...&forms=D` | 200 | none | none (proxy) |
| SEC company tickers | `https://www.sec.gov/files/company_tickers.json` | 403 without a declared UA, 200 with one | UA header | none (proxy) |
| USPTO (PatentsView moved into the Open Data Portal on 2026-03-20) | `https://api.uspto.gov/api/v1/patent/applications/search` | 401 without a key | free key | `*` |
| FMCSA QCMobile | `https://mobile.fmcsa.dot.gov/qc/services/carriers/{dot}?webKey=KEY` | 404 "Webkey not found", so the API is live | free webKey | `*` |
| DOT Company Census File (Socrata `az4n-8mr2`) | `https://data.transportation.gov/resource/az4n-8mr2.json?$limit=1` | 200 (one 429 rate-limit) | none (free app token optional) | `*` |
| Urban Institute Education Data API (NCES CCD and IPEDS) | `https://educationdata.urban.org/api/v1/school-districts/ccd/directory/2022/?fips=50` | 200 | none | `*` |
| College Scorecard | `https://api.data.gov/ed/collegescorecard/v1/schools?api_key=DEMO_KEY` | 200 | free api.data.gov key | `*` |
| USAC E-Rate Form 470 (`jt8s-3q52`) | `https://opendata.usac.org/resource/jt8s-3q52.json` | 200 | none | `*` |
| USAC E-Rate Form 471 (`gifc-3grz`) and Commitments (`jj4v-cm5x`) | `https://opendata.usac.org/resource/{id}.json` | listed in the catalog | none | `*` (Socrata) |
| EIA API v2 | `https://api.eia.gov/v2/electricity/retail-sales/data/?api_key=KEY` | 200 | free key | `*` |
| NLR developer APIs (formerly NREL; `developer.nrel.gov` has been dead since 2026-05-29) | `https://developer.nlr.gov/api/utility_rates/v3.json?api_key=KEY&lat=..&lon=..` | 200 | free key | `*` |
| PeeringDB | `https://www.peeringdb.com/api/net?limit=1`, `/api/fac`, `/api/ix` | 200 | none (free key raises limits) | echo |
| RIPEstat | `https://stat.ripe.net/data/as-overview/data.json?resource=AS3333` | 200 | none | `*` |
| RDAP | `https://rdap.org/domain/{domain}`, `https://rdap.arin.net/registry/autnum/{asn}` | 200 | none | `*` |
| ProPublica Nonprofit Explorer | `https://projects.propublica.org/nonprofits/api/v2/search.json?q=...`, `/organizations/{EIN}.json` | 200 | none | none (proxy) |
| IRS EO Business Master File | `https://www.irs.gov/pub/irs-soi/eo1.csv` (eo1 to eo4, plus `eo_{st}.csv`) | 200 | none | none (download) |
| Chicago building permits (`ydr8-5enu`) | `https://data.cityofchicago.org/resource/ydr8-5enu.json` | 200 | none | `*` |
| NYC DOB permit issuance (`ipu4-2q9a`) | `https://data.cityofnewyork.us/resource/ipu4-2q9a.json` | 200 | none | `*` |
| Census Data API (CBP, BPS) | `https://api.census.gov/data/2022/cbp?...&key=KEY` | redirects to "Missing Key"; a key has been required since 2026-05-12 | free key | `*` |
| EPA ECHO | `https://echodata.epa.gov/echo/echo_rest_services.get_facilities?output=JSON&p_st=VT` | 200 | none | echo |
| DOL enforcement API (OSHA, WHD) | `https://apiprod.dol.gov/v4/get/OSHA/inspection/json` | 502 at test time | free key [unverified] | [unverified] |
| NYC restaurant inspections (`43nn-pn8j`) | `https://data.cityofnewyork.us/resource/43nn-pn8j.json` | 200 | none | `*` |
| NY State Liquor Authority active licenses (`9s3h-dpkz`) | `https://data.ny.gov/resource/9s3h-dpkz.json` | 200 | none | `*` |
| Apple iTunes Search (App Store) | `https://itunes.apple.com/search?term=crm&entity=software` | 200 | none | `*` |
| Product Hunt GraphQL v2 | `POST https://api.producthunt.com/v2/api/graphql` | 401 without a token | free developer token (check the terms for commercial use [unverified]) | `*` |
| GitHub REST | `https://api.github.com/orgs/{org}` | 200 | none (60 req/h); a free PAT gives 5,000 req/h | `*` |
| npm registry / PyPI | `https://registry.npmjs.org/{pkg}`, `https://pypi.org/pypi/{pkg}/json` | 200 | none | `*` |
| Docker Hub | `https://hub.docker.com/v2/repositories/{ns}/{repo}/` | 200 | none | none (proxy) |
| Hugging Face | `https://huggingface.co/api/models?author={org}` | 200 | none | echo |
| Stack Exchange | `https://api.stackexchange.com/2.3/...` | 200 | none (free key raises the quota) | `*` |
| HN Algolia / HN Firebase | `https://hn.algolia.com/api/v1/search?query=...`, `https://hacker-news.firebaseio.com/v0/...` | 200 | none | echo |
| crt.sh | `https://crt.sh/?q=%25.{domain}&output=json` | 502 or timeout at test time (often flaky) | none | none (proxy plus cache) |
| DNS-over-HTTPS | `https://dns.google/resolve?name=..&type=TXT`; `https://cloudflare-dns.com/dns-query?name=..&type=TXT` with `Accept: application/dns-json` | 200 | none | `*` |
| Wikidata SPARQL | `https://query.wikidata.org/sparql?query=...&format=json` | 200 | none | `*` |
| OpenCorporates | `https://api.opencorporates.com/v0.4/companies/search` | 401 without a token | account token, granted on application; **not a $0 self-serve option** | none |
| UK Companies House | `https://api.company-information.service.gov.uk/search/companies?q=` | 401 without a key | free key | `*` |
| Common Crawl index | `https://index.commoncrawl.org/collinfo.json`, then `/CC-MAIN-YYYY-WW-index?url=..&output=json` | 200 | none | `*` |
| Greenhouse | `https://boards-api.greenhouse.io/v1/boards/{token}/jobs` | 200 | none | `*` |
| Lever | `https://api.lever.co/v0/postings/{company}?mode=json` | 200 | none | `*` |
| Ashby | `https://api.ashbyhq.com/posting-api/job-board/{name}` | 200 | none | `*` |
| Workable | `https://apply.workable.com/api/v1/widget/accounts/{subdomain}` | 200 | none | `*` (seen on the 404 path) |
| SmartRecruiters | `https://api.smartrecruiters.com/v1/companies/{id}/postings` | 200 | none | `*` |
| Recruitee | `https://{company}.recruitee.com/api/offers/` | 200 | none | echo |
| Google News RSS | `https://news.google.com/rss/search?q=...&hl=en-US&gl=US&ceid=US:en` | 200 | none | none (proxy) |
| Federal Register | `https://www.federalregister.gov/api/v1/documents.json` | 200 | none | `*` |
| Wayback availability | `https://archive.org/wayback/available?url={domain}` | 200 | none | `*` (CDX: none) |
| Tranco rank | `https://tranco-list.eu/api/ranks/domain/{domain}` | 200 | none | `*` |
| Mastodon | `https://{instance}/api/v1/timelines/tag/{tag}` | 200 | none | `*` |
| OpenAlex / ROR | `https://api.openalex.org/institutions?search=..`, `https://api.ror.org/v2/organizations?query=..` | 200 | OpenAlex: a free key is recommended (without one you share a per-IP daily budget); ROR: none | `*` |
| Reddit JSON | `https://www.reddit.com/r/{sub}/new.json` | 403 without auth | free OAuth app | none (proxy) |
| Bluesky public AppView | `https://public.api.bsky.app/xrpc/app.bsky.feed.searchPosts` | 403 from the test host | none [unverified] | [unverified] |
| FCC Broadband Data Collection API | `https://broadbandmap.fcc.gov/api/public/...` | 403 (bot filter) | free account username plus token [unverified] | [unverified] |
| BGPView | `https://api.bgpview.io` | timed out | none | **treat as dead**; use RIPEstat |

**Rules for the app (from the table above):**
- **Socrata portals** (`/resource/{id}.json`) consistently send `*` CORS. Most US city and state open-data portals run on Socrata (permits, licenses, inspections), so one generic Socrata connector covers a lot.
- **Plan a small local proxy (or desktop fetch) for:** NPPES, CMS PDC, ProPublica, Google News RSS, SEC full-text search, crt.sh, HMDA, IRS bulk files and any website HTML fetch used for tech detection.

---

## 1. SaaS / software & dev tools

**Ways to connect**
- **Most effective:**
  - LinkedIn (connection request plus a short DM).
  - Short personalized email.
  - Warm intros through investors and founder communities.
  - Co-marketing and integration partnerships.
- **Where they gather:**
  - Slack/Discord communities, both role-based (RevOps, PLG, DevRel, platform engineering) and tool-based.
  - Hacker News, Product Hunt, Indie Hackers.
  - Reddit (r/SaaS, r/devops, r/ExperiencedDevs).
  - GitHub Discussions and X/Bluesky/Mastodon dev communities.
  - Conferences: SaaStr, KubeCon, AWS re:Invent and local meetups.
- **Marketplaces and partner routes:** AWS/GCP/Azure Marketplace, Atlassian, Salesforce AppExchange, HubSpot App Marketplace, Shopify App Store (for e-commerce SaaS) and Slack App Directory.
- **Developers:** dislike cold calls. Lead with docs, OSS and the problem rather than a demo ask.

**Personas**
- Founder/CEO at under 50 staff.
- VP Engineering, CTO, Head of Platform/DevOps/SRE.
- VP Sales, Head of RevOps.
- Head of Growth/PLG.
- Security lead (CISO at 200+ staff).
- Head of Data.

**Buying triggers and free sources**

| Trigger | Source | Endpoint | Auth | CORS |
|---|---|---|---|---|
| Funding round (Form D filed) | SEC EDGAR full-text search / submissions | `https://efts.sec.gov/LATEST/search-index?q=&forms=D`; `https://data.sec.gov/submissions/CIK{10}.json` | none (UA) | proxy / `*` |
| Hiring surge in a role (SRE, RevOps, first SDR) | Greenhouse, Lever, Ashby, Workable, SmartRecruiters, Recruitee | see section 15 | none | mostly `*` |
| Launch | Product Hunt GraphQL; HN "Show HN" | `https://api.producthunt.com/v2/api/graphql`; `https://hn.algolia.com/api/v1/search?tags=show_hn&query=` | free token / none | `*` / echo |
| OSS traction (stars, new org repos, release cadence) | GitHub REST | `https://api.github.com/orgs/{org}/repos?sort=pushed` | none or free PAT | `*` |
| SDK/package adoption | npm, PyPI, Docker Hub | `https://registry.npmjs.org/{pkg}`, `https://api.npmjs.org/downloads/point/last-month/{pkg}` [unverified], `https://pypi.org/pypi/{pkg}/json` | none | `*` |
| New subdomains or products (status, docs, app., api.) | crt.sh CT logs | `https://crt.sh/?q=%25.{domain}&output=json` | none | proxy |
| Mobile app launch or update | iTunes Search / Lookup | `https://itunes.apple.com/lookup?id={id}` | none | `*` |
| SOC 2 / trust page appears (moving upmarket) | website HTML (`/security`, `/trust`) | site fetch | none | proxy |
| Web traffic tier | Tranco | `https://tranco-list.eu/api/ranks/domain/{d}` | none | `*` |

**Scoring fields**
- **Employees:** 20-500 good; fewer than 5 or more than 5,000 bad for an SMB tool.
- **Funding stage:** Seed to Series C good; none or bootstrapped is neutral.
- **Months since last raise:** under 12 good.
- **Open engineering roles:** 3 or more good.
- **GitHub org stars:** 1,000 or more good for dev tools.
- **Pricing page:** "contact sales" means a sales-led motion.
- **Public API/docs site:** present is good for devtools and integrations.
- **HQ region:** matches your coverage.
- **ICP-fit tech present** (see below).

**Tech to detect, and how (free)**
- **DNS TXT** (via DoH):
  - `google-site-verification`, `MS=` (Microsoft 365)
  - `atlassian-domain-verification`, `stripe-verification`
  - `hubspot-developer-verification`, `docusign=`, `zoom-domain-verification`
  - `slack-domain-verification` [unverified prefix], `facebook-domain-verification`
  - SPF includes: `_spf.salesforce.com`, `mail.zendesk.com`, `sendgrid.net`, `mailgun.org`, `amazonses.com`, `spf.mandrillapp.com`
- **MX:** Google Workspace (`aspmx.l.google.com`) or Microsoft 365 (`*.mail.protection.outlook.com`).
- **HTML:**
  - Segment `cdn.segment.com`, HubSpot `js.hs-scripts.com`, Intercom `widget.intercom.io`
  - Drift/Salesloft `js.driftt.com`, Marketo `munchkin.js`
  - Pendo `cdn.pendo.io`, Amplitude, Mixpanel, PostHog `posthog`
  - Stripe `js.stripe.com`, Vercel (`x-vercel-id` header)
- **Job posts:** mentions of Kubernetes, Terraform, Datadog, Snowflake, dbt.
- **CNAMEs:** `status.` pointing at statuspage.io; `docs.` pointing at Mintlify/ReadMe/GitBook.

**Compliance and etiquette**
- CAN-SPAM for US email (physical address, honest subject line, working opt-out).
- GDPR and ePrivacy for EU contacts: legitimate interest only, B2B only, clear opt-out. Germany and Austria are stricter (UWG §7 effectively needs opt-in for cold email).
- CASL for Canada (implied consent only in narrow cases).
- Do not scrape LinkedIn (ToS). Respect GitHub ToS: no harvesting of user emails for spam (GitHub Acceptable Use).

**Angles**
- "Saw you shipped X on Product Hunt / Show HN. Teams at that stage usually hit Y. Here is how others solved it."
- "You are hiring your first RevOps/SRE. Here is the 30-day checklist we would hand them."

---

## 2. Telecom, ISPs, data centers & network infrastructure

**Ways to connect**
- **Most effective:** peering and NOG communities, trade shows and email.
- **Where they gather:**
  - NANOG meetings and mailing list, regional NOGs, RIPE meetings.
  - Euro-IX and IX member meetings.
  - Telecom and data-center conferences: PTC, Metro Connect, Capacity events, DCD, ITW.
  - Associations: WISPA (wireless ISPs), Fiber Broadband Association, NTCA (rural telcos), ACA Connects (cable).
- **Engineers:** respect technical, peering-literate outreach and dislike marketing speak.
- **Channels and resellers:** distributors and VARs matter for hardware.
- **Phone:** works for small rural ISPs and co-ops.

**Personas**
- CTO, VP Network Engineering, Network Architect.
- Peering Coordinator / Interconnection Manager.
- NOC Manager.
- Data center Facilities/Operations Director.
- Procurement / Supply Chain.
- Owner/GM at small WISPs and co-ops.

**Buying triggers and free sources**

| Trigger | Source | Endpoint | Auth | CORS |
|---|---|---|---|---|
| New IX port, new facility, peering policy change | PeeringDB | `https://www.peeringdb.com/api/net?asn={asn}`, `/api/netixlan?net_id=`, `/api/netfac?net_id=`, `/api/fac?city=` | none (free key raises limits) | echo |
| ASN growth (prefixes, upstreams, visibility) | RIPEstat | `https://stat.ripe.net/data/as-overview/data.json?resource=AS{n}`, `/data/announced-prefixes/`, `/data/asn-neighbours/` | none | `*` |
| New ASN or IP allocation | ARIN / RIPE RDAP | `https://rdap.arin.net/registry/autnum/{asn}`; RIR delegated stats files `https://ftp.arin.net/pub/stats/arin/delegated-arin-extended-latest` [unverified path] | none | `*` / file |
| Broadband grants (BEAD/ReConnect), build-outs | NTIA/USDA pages, Federal Register | `https://www.federalregister.gov/api/v1/documents.json?conditions[term]=broadband` | none | `*` |
| FCC coverage filings | FCC BDC API | `https://broadbandmap.fcc.gov/api/public/...` | free account token [unverified] | [unverified] |
| Telecom provider registration | FCC Form 499 Filer Database | `https://apps.fcc.gov/cgb/form499/499a.cfm` (HTML) [unverified] | none | proxy |
| School/library connectivity RFPs (ISP sells to schools) | USAC E-Rate Form 470 | `https://opendata.usac.org/resource/jt8s-3q52.json` | none | `*` |
| Hiring network engineers | job boards | section 15 | none | `*` |
| Data center construction | city permit portals (Socrata), news | e.g. `https://data.cityofchicago.org/resource/ydr8-5enu.json?$where=...` | none | `*` |

**Scoring fields**
- **Network type** (PeeringDB `info_type`): NSP, Cable/DSL/ISP and Content good for transit, optics or peering products.
- **IX connections:** 2 or more good; 0 means early stage or a weaker fit.
- **Facilities present:** 2 or more good.
- **Announced IPv4/IPv6 prefixes:** higher means bigger.
- **Traffic range** (PeeringDB `info_traffic`): higher is better.
- **Port speeds** (`netixlan.speed`): 100G+ signals optics demand.
- **Region:** matches your coverage.
- **Recent PeeringDB update:** within 90 days is good.

**Tech to detect, and how (free)**
- **Vendors:** router and switch vendors (Cisco, Juniper, Arista, Nokia), OSS/BSS platforms and DCIM tools.
- **Detection:**
  - Job posts naming platforms (e.g. "Junos", "IOS-XR", "SR Linux").
  - PeeringDB notes.
  - NOG talk slides.
  - Looking-glass pages.
  - SNMP/BGP communities in public route-server data [unverified usefulness].
- **Websites:** the website stack (WordPress plus a billing portal such as Sonar/Splynx/UISP for WISPs) shows up in the HTML.

**Compliance and etiquette**
- Never use the PeeringDB contact data (`poc`) for marketing. PeeringDB AUP: contacts are for interconnection coordination; this is enforced by the community and is a reputational risk.
- Do not post sales pitches on NANOG lists.
- CPNI rules apply to carriers' customer data, not to outreach.
- Standard CAN-SPAM and GDPR rules apply.

**Angles**
- "Saw AS{n} came up on {IX} at 100G last month. Optics and spares lead times are the usual pain after a port upgrade."
- "Your PeeringDB shows 4 facilities but only 1 IX. Here is what peering at {IX} would offload."

---

## 3. Manufacturing & industrial

**Ways to connect**
- **Most effective:** trade shows, distributor and rep networks, phone, and email to plant and operations leaders.
- **Where they gather:**
  - Trade shows: IMTS, FABTECH, Pack Expo, Automate, Hannover Messe.
  - Associations: NAM, the 50+ state Manufacturing Extension Partnership (MEP) centers, industry associations (PMA, AMT, SME).
- **Channels:** distributors and manufacturers' reps.
- **LinkedIn:** works for engineering and operations leaders, not for older plant staff.

**Personas**
- Plant Manager, VP Operations.
- COO, CFO (at mid-market).
- Director of Manufacturing Engineering, Quality Manager.
- EHS Manager.
- Supply Chain/Procurement Director.
- Maintenance/Reliability Manager.
- IT/OT Manager.

**Buying triggers and free sources**

| Trigger | Source | Endpoint | Auth | CORS |
|---|---|---|---|---|
| Environmental violations or permits | EPA ECHO | `https://echodata.epa.gov/echo/echo_rest_services.get_facilities?output=JSON&p_st={st}&p_ncs={naics}` | none | echo |
| Toxic release reporting (process scale) | EPA TRI via Envirofacts | `https://data.epa.gov/efservice/tri_facility/state_abbr/{st}/JSON` [unverified path] | none | [unverified] |
| OSHA inspections or citations (safety/EHS pain) | DOL enforcement API | `https://apiprod.dol.gov/v4/get/OSHA/inspection/json` (also bulk at `https://enforcedata.dol.gov/`) | free key [unverified] | [unverified] |
| Patents (new product lines) | USPTO ODP | `https://api.uspto.gov/api/v1/patent/applications/search` | free key | `*` |
| Medical device or food plant registrations | openFDA registration listing | `https://api.fda.gov/device/registrationlisting.json?search=...` | none | `*` |
| Expansion or new plant | building permits (Socrata), Google News RSS ("new facility", "expansion") | Socrata `/resource/{id}.json`; `https://news.google.com/rss/search?q=` | none | `*` / proxy |
| Hiring (plant manager, CNC, quality, ERP admin) | job boards | section 15 | none | `*` |
| Public-company capex disclosures | SEC EDGAR | `https://data.sec.gov/submissions/CIK{10}.json` | none | `*` |
| County density of establishments by NAICS | Census CBP | `https://api.census.gov/data/2022/cbp?get=ESTAB,EMP&for=county:*&NAICS2017=3329&key=` | free key | `*` |

**Scoring fields**
- **NAICS 31-33 subsector:** matches your ICP.
- **Employees:** 50-1,000 good for mid-market; fewer than 10 bad.
- **Number of facilities:** 2 or more good.
- **ECHO violations in the last 3 years:** any is good for EHS/compliance sellers.
- **OSHA serious citations:** any is good for safety sellers.
- **ISO certification** (9001/13485/AS9100) on the site.
- **Years in business.**
- **Export activity:** mentions or trade data [unverified free source].

**Tech to detect, and how (free)**
- **ERP:** SAP, Oracle, Microsoft Dynamics, NetSuite, Epicor, Infor, Plex, IQMS.
- **MES/CMMS:** Fiix, UpKeep, Limble; QMS; PLM (SolidWorks PDM, Siemens Teamcenter).
- **Detection:**
  - Mostly job posts ("experience with Epicor Kinetic").
  - Supplier portal subdomains (crt.sh shows `sap.`, `ariba` or `coupa` links).
  - SPF/MX (Microsoft 365 is common).
  - Website CMS.

**Compliance and etiquette**
- Defense suppliers fall under ITAR/CMMC; avoid asking for controlled info.
- Phone and trade-show culture: be concrete, with ROI per line or plant.
- CAN-SPAM; GDPR in the EU.

**Angles**
- "Your facility had an EPA/OSHA action in {year}. Here is how similar plants closed the finding and cut repeat risk."
- "Hiring a second-shift quality lead usually means scrap or traceability pain. Worth 15 minutes?"

---

## 4. Healthcare providers (hospitals, clinics)

**Ways to connect**
- **Most effective:**
  - Email to department leaders.
  - GPO contracts: Vizient, Premier, HealthTrust. GPO membership strongly shapes purchasing.
  - EHR app marketplaces: Epic Showroom (formerly App Orchard), Oracle Health marketplace.
  - Referrals and peer references.
- **Associations and events:** HIMSS, HFMA (finance), AHA and state hospital associations, MGMA (practice management), AAPL/ACHE, Becker's events.
- **LinkedIn:** works for executives.
- **Cold calls:** rarely reach clinicians.

**Personas**
- CIO/CMIO/CNIO, CISO.
- CFO / VP Revenue Cycle.
- COO / VP Operations, Supply Chain/Value Analysis Director.
- Director of Nursing, Practice Administrator (clinics).
- Compliance/Privacy Officer.

**Buying triggers and free sources**

| Trigger | Source | Endpoint | Auth | CORS |
|---|---|---|---|---|
| Organization identity, taxonomy, new locations (new NPI-2) | NPPES NPI Registry | `https://npiregistry.cms.hhs.gov/api/?version=2.1&enumeration_type=NPI-2&state=..&taxonomy_description=..` (max 200 per call) | none | proxy |
| Hospital type, ownership, star rating | CMS Provider Data Catalog: Hospital General Information `xubh-q36u` | `https://data.cms.gov/provider-data/api/1/datastore/query/xubh-q36u/0` | none | proxy (blocks browser-like UAs) |
| Cost reports (beds, revenue, margins) | CMS Hospital Provider Cost Report on data.cms.gov | `https://data.cms.gov/data-api/v1/dataset/{uuid}/data` (look up the uuid in the catalog) [unverified uuid] | none | echo |
| ACO participation, value-based care | CMS data API (MSSP ACO participants verified) | `https://data.cms.gov/data-api/v1/dataset/9767cb68-8ea9-4f0b-8179-9431abc89f11/data` | none | echo |
| Certified EHR product in use | ONC CHPL | `https://chpl.healthit.gov/rest/...` (see the CHPL API docs) | free key | [unverified] |
| HIPAA breach reported (security trigger) | HHS OCR breach portal | `https://ocrportal.hhs.gov/ocr/breach/breach_report.jsf` (HTML/CSV export) | none | proxy |
| FQHC / health centers | HRSA data downloads | `https://data.hrsa.gov/data/download` | none | file |
| Expansion, M&A, new CEO/CIO | Google News RSS | `https://news.google.com/rss/search?q="health system"+acquires` | none | proxy |
| Hiring (revenue cycle, Epic analysts) | job boards; many systems use Workday/iCIMS (no public JSON API [unverified]) | section 15 | none | mixed |

**Scoring fields**
- **Hospital type:** acute care or critical access, depending on ICP.
- **Ownership:** non-profit, for-profit or government (government may be out of scope).
- **Beds:** 100-500 good for mid-market; fewer than 25 is critical access (small budgets).
- **System affiliation:** independent hospitals decide faster.
- **CMS star rating** (1-5): low ratings plus quality products are a good fit.
- **Operating margin** from cost reports.
- **EHR vendor:** matches your integration.
- **NPI taxonomy:** specialty fit.
- **Clinic locations:** 5 or more good.

**Tech to detect, and how (free)**
- **EHR:** Epic, Oracle Health (Cerner), MEDITECH, athenahealth, eClinicalWorks, NextGen.
- **Patient portal:**
  - MyChart URLs `mychart.` and `/MyChart/` in site HTML or links.
  - athenahealth `athenahealth.com/patientportal`.
  - Cerner `patientportal.` or `healthelife` [unverified patterns].
- **Job posts:** "Epic Certified", "Cerner PowerChart".
- **Public interoperability data:** FHIR endpoint directories (Epic publishes open FHIR endpoint lists: `https://open.epic.com/MyApps/Endpoints` [unverified URL]).

**Compliance and etiquette**
- HIPAA: never request, store or reference PHI. Outreach to B2B contacts is fine. Avoid claims about patient outcomes without evidence.
- Expect a BAA requirement and security questionnaires.
- Anti-Kickback Statute and Stark: no gifts or inducements tied to referrals. Keep meals and gifts within policy (many systems ban vendor gifts).
- Vendor credentialing (e.g. on-site vendor registration systems) applies for visits.
- Avoid clinicians' work hours. Email is preferred over calls.

**Angles**
- "Your system went live on {EHR} in {year}. Here is the revenue-cycle leak we usually find 12-18 months post go-live."
- "You added 3 clinic locations (new NPIs) this year. Here is how peers keep intake consistent across sites."

---

## 5. Life sciences / biotech / pharma

**Ways to connect**
- **Most effective:**
  - Email plus LinkedIn to scientific and operations leaders.
  - Conferences: BIO International, JPM Healthcare week (partnering), ASCO/AACR (oncology), SLAS (lab automation), DIA (regulatory/clinical).
  - Regional clusters: MassBio, Biocom California, BioNJ, NCBiotech.
  - Incubators: LabCentral-style shared labs.
- **Investor routes:** VC portfolio intros work well.
- **Science-led content:** application notes and webinars.

**Personas**
- CSO, VP R&D, Head of Discovery, Lab Operations Manager.
- VP Clinical Operations.
- Head of Regulatory Affairs, VP Quality (QA/QC).
- CMC/Manufacturing lead.
- CFO/COO at startups.
- Head of IT/Scientific Computing.

**Buying triggers and free sources**

| Trigger | Source | Endpoint | Auth | CORS |
|---|---|---|---|---|
| New or phase-changed trial, new sponsor | ClinicalTrials.gov v2 | `https://clinicaltrials.gov/api/v2/studies?query.spons={name}&filter.overallStatus=RECRUITING&pageSize=50` | none | `*` |
| FDA approvals, 510(k), recalls, enforcement | openFDA | `https://api.fda.gov/drug/drugsfda.json`, `/device/510k.json`, `/device/pma.json`, `/drug/enforcement.json` | none (free key raises limits) | `*` |
| Warning letters / 483s | FDA website (data dashboard) | `https://datadashboard.fda.gov/` [unverified API] | none | proxy |
| NIH/SBIR grant awarded | NIH RePORTER | `POST https://api.reporter.nih.gov/v2/projects/search` | none | proxy [unverified] |
| SBIR/STTR awards (all agencies) | SBIR.gov API | `https://api.www.sbir.gov/public/api/awards?firm=` [unverified; has had outages] | none | [unverified] |
| Funding (Form D), IPO (S-1), 8-K events | SEC EDGAR | `https://efts.sec.gov/LATEST/search-index?q=&forms=D,S-1`; `https://data.sec.gov/submissions/CIK{10}.json` | none | proxy / `*` |
| Publications (research focus) | PubMed E-utilities; OpenAlex | `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&term={affil}[ad]&retmode=json`; `https://api.openalex.org/works?filter=institutions.ror:..` | none / free key | `*` |
| Patents | USPTO ODP | `https://api.uspto.gov/api/v1/patent/applications/search` | free key | `*` |
| Hiring (first QA hire, CMC, clinical ops) | job boards | section 15 | none | `*` |

**Scoring fields**
- **Stage:** preclinical, Phase 1/2/3 or commercial (count of active trials by phase).
- **Therapeutic area.**
- **Modality:** small molecule, biologic, cell/gene therapy, device.
- **Funding:** last raise under 12 months, size $20M+ good.
- **Headcount:** 20-500.
- **Recruiting trials:** 1 or more good.
- **FDA enforcement in the last 2 years:** good for QA/compliance sellers.
- **Public or private.**
- **Location cluster:** Boston/Cambridge, SF Bay, San Diego, RTP, NJ.

**Tech to detect, and how (free)**
- **Lab and quality systems:** ELN/LIMS (Benchling, LabWare, STARLIMS), QMS (Veeva Vault, MasterControl), CTMS/EDC (Medidata Rave, Veeva).
- **Detection:**
  - Job posts ("Veeva Vault QMS", "Benchling").
  - Subdomains (`{co}.benchling.com` appears in CT logs via crt.sh [unverified reliability]).
  - DNS TXT verification records.

**Compliance and etiquette**
- GxP/21 CFR Part 11: buyers need validation docs.
- No off-label promotion. When marketing to HCPs, the PhRMA Code and Sunshine Act (Open Payments) apply.
- Avoid unsolicited sharing of confidential trial info.
- GDPR for the EU. Many biotechs are UK/EU.

**Angles**
- "Congrats on moving {trial} into Phase 2. Teams at this step usually scale CMC/QA documentation fast. Here is a template."
- "Your FDA 510(k) clearance last month means launch ops. Here is a checklist peers used."

---

## 6. Financial services & fintech (banks, credit unions, insurers)

**Ways to connect**
- **Most effective:**
  - Email plus LinkedIn to executives.
  - Bank technology consultants and core-provider partner ecosystems: Jack Henry, Fiserv, FIS and Temenos marketplaces/partner programs.
  - State banking and credit-union leagues (state CU leagues; the national Cornerstone/America's Credit Unions).
  - ICBA (community banks), ABA, CUNA/NAFCU (now America's Credit Unions).
  - Conferences: Money20/20, Finovate, ICBA Capital Summit.
- **Insurers:** Insurtech Insights, ACORD, IASA.
- **References:** heavy reliance on peer references and case studies from similar-sized institutions.

**Personas**
- CEO/President (small banks and credit unions).
- COO, CIO/CTO, CISO, CFO.
- Chief Risk Officer, BSA/AML Officer, Chief Compliance Officer.
- Chief Lending Officer.
- VP Digital Banking, VP Marketing.
- Insurers: VP Claims, Underwriting, Distribution.

**Buying triggers and free sources**

| Trigger | Source | Endpoint | Auth | CORS |
|---|---|---|---|---|
| Asset size, deposits, branches, charter, merger history | FDIC BankFind | `https://api.fdic.gov/banks/institutions?filters=STALP:{st}&fields=NAME,ASSET,DEP,OFFICES,CERT,WEBADDR`; `/financials`, `/history`, `/locations` | none | `*` |
| Credit union assets, members, branches | NCUA call report quarterly data (zip) and locator | `https://www.ncua.gov/analysis/credit-union-corporate-call-report-data/quarterly-data`; `POST https://mapping.ncua.gov/api/Search/GetSearchLocations` | none | file / proxy |
| Mortgage lending volume | CFPB/FFIEC HMDA Data Browser API | `https://ffiec.cfpb.gov/v2/data-browser-api/view/aggregations?years=2023&leis={LEI}` | none | proxy |
| Holding company structure | FFIEC NIC bulk download | `https://www.ffiec.gov/npw/FinancialReport/DataDownload` (403 to curl; browser download) [unverified] | none | file |
| Consumer complaint spikes | CFPB Complaint Database API | `https://www.consumerfinance.gov/data-research/consumer-complaints/search/api/v1/?company=` | none | [unverified, bot-blocked in test] |
| Enforcement actions | FDIC/OCC/Fed enforcement pages; Federal Register | `https://www.federalregister.gov/api/v1/documents.json?conditions[agencies][]=...` | none | `*` |
| Broker-dealer / RIA registration | FINRA BrokerCheck (unofficial JSON), SEC IAPD bulk | `https://api.brokercheck.finra.org/search/firm?query=`; `https://adviserinfo.sec.gov/` | none | `*` / proxy |
| Legal entity / parent | GLEIF | `https://api.gleif.org/api/v1/lei-records?filter[entity.legalName]=` | none | `*` |
| Public filings (10-K, 8-K M&A) | SEC EDGAR | `https://data.sec.gov/submissions/CIK{10}.json` | none | `*` |
| Mergers announced (core conversion coming) | FDIC `/history` endpoint, Google News RSS | `https://api.fdic.gov/banks/history?filters=CERT:{cert}` | none | `*` |

**Scoring fields**
- **Total assets:** $250M-$10B good for community-bank tools; under $100M is a small budget.
- **Branches (OFFICES):** 3-50.
- **Charter:** commercial bank, savings or credit union.
- **ROA:** under 0.5% signals cost-cutting pressure.
- **Recent merger:** under 24 months is good (integration needs).
- **Core provider:** matches your integration.
- **Members** (credit unions): 10k or more.
- **Regulator:** OCC, FDIC, Fed or NCUA.
- **Digital banking provider.**

**Tech to detect, and how (free)**
- **Core and digital:** core (Fiserv, Jack Henry, FIS, Corelation KeyStone, Symitar), digital banking (Q2, Alkami, Banno, NCR Voyix).
- **Detection:**
  - Online-banking login link domains in site HTML (e.g. links to `*.q2ebanking.com`, `*.banno.com`, `*.alkamitech.com`, `*.onlinebanking...` [patterns unverified]).
  - Job posts ("Symitar", "Jack Henry SilverLake").
  - FFIEC call reports do not name the core.

**Compliance and etiquette**
- **Buyers are heavily regulated:** expect vendor due diligence (SOC 2, FFIEC/third-party risk guidance from the 2023 Interagency TPRM guidance, GLBA).
- **FINRA Rule 2210:** applies to communications by broker-dealers, not to you. Do not ask them to share customer data.
- **TCPA:** stricter for calls and texts; prefer email.
- **No guarantee or performance claims.**
- **Long cycles:** board approval is common.

**Angles**
- "Your bank closed its merger with {peer} last quarter. Conversion weekends are where {pain} shows up. Here is how peers prepped."
- "At $1.2B assets you crossed into {threshold}. Here is what changes for compliance reporting."

---

## 7. Construction & real estate

**Ways to connect**
- **Most effective:** phone and text (field-heavy), email to office/ops leaders and in-person events.
- **Associations:**
  - AGC chapters, ABC chapters (merit shop).
  - NAHB and local home-builder associations.
  - ASA (subcontractors), NECA/MCAA (trades).
  - CMAA.
  - Real estate: NAR (brokers), NAA (apartments), BOMA (commercial owners and managers), IREM, ULI, ICSC.
- **Trade shows:** World of Concrete, CONEXPO-CON/AGG, IBS.
- **Marketplaces and integrations:** Procore App Marketplace, Autodesk App Store.
- **Plan rooms and bid boards:** relationship-based.

**Personas**
- Owner/President, COO, VP Operations.
- Project Executive / Project Manager.
- Estimator / Preconstruction Director.
- Safety Director, Controller/CFO.
- Real estate: Property Manager, Asset Manager, Head of Development, Facilities Director.

**Buying triggers and free sources**

| Trigger | Source | Endpoint | Auth | CORS |
|---|---|---|---|---|
| Permit pulled or issued (contractor named, valuation) | city Socrata portals (examples verified) | Chicago `https://data.cityofchicago.org/resource/ydr8-5enu.json`; NYC `https://data.cityofnewyork.us/resource/ipu4-2q9a.json`; find others via `https://api.us.socrata.com/api/catalog/v1?q=building%20permits` | none (free app token) | `*` |
| Aggregate permit trends by place | Census Building Permits Survey (files) | `https://www2.census.gov/econ/bps/` | none | file |
| Contractor license status | state license boards (e.g. CA CSLB, HTML lookup) | `https://www.cslb.ca.gov/` [no API] | none | proxy |
| OSHA citations (safety tooling) | DOL enforcement API / bulk | `https://apiprod.dol.gov/v4/get/OSHA/inspection/json` | free key [unverified] | [unverified] |
| Large project awarded / ground breaking | Google News RSS | `https://news.google.com/rss/search?q="breaks ground"+{city}` | none | proxy |
| Hiring PMs, estimators, superintendents | job boards | section 15 | none | `*` |
| Property sales / ownership changes | county assessor/recorder open data (varies; many on Socrata/ArcGIS) | e.g. ArcGIS Hub `https://hub.arcgis.com/api/v3/datasets?q=parcels` [unverified] | none | mixed |
| Multifamily/HUD-insured properties | HUD open data (ArcGIS) | `https://hudgis-hud.opendata.arcgis.com/` | none | `*` [unverified] |

**Scoring fields**
- **Trade/type:** GC, specialty sub, home builder, developer, property manager.
- **Permit count in the last 12 months:** 10 or more good.
- **Total permit valuation:** $5M or more good.
- **Employees:** 20-500.
- **Union or merit shop.**
- **Service area / metro.**
- **OSHA citations:** a safety-seller trigger.
- **Real estate:** units under management (500 or more good), property class.

**Tech to detect, and how (free)**
- **Software:** Procore, Autodesk Construction Cloud/BIM 360, Buildertrend, CoConstruct, Sage 300 CRE/Intacct, Viewpoint Vista; property management on Yardi, AppFolio, Entrata, RealPage, Buildium.
- **Detection:**
  - Tenant/resident portal links in HTML (`*.appfolio.com` listings widget, `*.rentcafe.com` Yardi, `*.buildium.com`, `*.entrata.com`).
  - Job posts ("Procore", "Viewpoint Vista").

**Compliance and etiquette**
- TCPA for texting: needs consent; avoid cold SMS.
- Field crews are hard to reach by email; call early morning.
- Fair Housing language rules if you draft marketing for property managers.
- CAN-SPAM.

**Angles**
- "You pulled 14 permits in {city} this quarter, about $22M in work. Here is how GCs that size keep RFIs and change orders from slipping."
- "New 200-unit lease-up? Here is a leasing-ops checklist."

---

## 8. Logistics, freight & supply chain

**Ways to connect**
- **Most effective:** phone (still dominant in trucking and brokerage), email, LinkedIn for 3PL and brokerage leaders.
- **Associations:**
  - ATA and state trucking associations, TIA (brokers), NASSTRAC (shippers).
  - CSCMP, WERC (warehousing), MHI (ProMat/MODEX shows).
  - Manifest (logistics tech), FreightWaves events.
- **Load boards and TMS marketplaces:** DAT, Truckstop integrations; McLeod/MercuryGate partner ecosystems.
- **Online communities:** Facebook groups and Reddit r/FreightBrokers, r/Truckers.

**Personas**
- Owner/President (small fleets).
- VP Operations, Director of Transportation, Fleet Manager.
- Safety/Compliance Director (trucking).
- Head of Brokerage / Sales.
- Warehouse/DC Manager.
- Supply Chain Director (shippers), CFO.

**Buying triggers and free sources**

| Trigger | Source | Endpoint | Auth | CORS |
|---|---|---|---|---|
| Carrier identity, fleet size (power units, drivers), new authority | DOT Company Census File (Socrata) | `https://data.transportation.gov/resource/az4n-8mr2.json?$where=add_date>'20260101'` | none (app token optional) | `*` |
| Carrier safety (BASICs, OOS rates), authority status | FMCSA QCMobile API | `https://mobile.fmcsa.dot.gov/qc/services/carriers/{dot}`, `/carriers/name/{name}`, `/carriers/{dot}/basics`, `/carriers/{dot}/authority` (`?webKey=`) | free webKey (login.gov) | `*` |
| New broker/forwarder authority (MC numbers) | FMCSA L&I / SAFER (HTML) | `https://safer.fmcsa.dot.gov/CompanySnapshot.aspx`; `https://li-public.fmcsa.dot.gov/` | none | proxy |
| Ocean intermediaries (NVOCC/OFF licenses) | FMC OTI list | `https://www2.fmc.gov/oti/` (403 to curl; browser) [unverified] | none | proxy |
| Warehouse/DC expansion | permits (Socrata), Google News RSS ("distribution center") | see above | none | `*` / proxy |
| Hiring drivers, dispatchers, brokers | job boards | section 15 | none | `*` |
| Freight market conditions (timing) | BTS / FRED (FRED needs a free key) | `https://api.stlouisfed.org/fred/series/observations?series_id=TSIFRGHT&api_key=` | free key | [unverified] |

**Scoring fields**
- **Entity type:** carrier, broker, forwarder, 3PL, shipper.
- **Power units:** 10-500 good for fleet software; 1 is an owner-operator (low budget).
- **Drivers:** 10 or more.
- **Operation:** interstate or intrastate; hazmat yes or no.
- **Authority age:** under 12 months is a new entrant (needs everything).
- **OOS rate vs national average:** above average is good for safety/compliance sellers.
- **MCS-150 mileage:** higher is better.
- **Cargo types.**

**Tech to detect, and how (free)**
- **TMS:** McLeod, MercuryGate, Revenova, Aljex, Tailwind, Rose Rocket.
- **ELD/telematics:** Samsara, Motive, Geotab, Omnitracs.
- **WMS:** Manhattan, Blue Yonder, Deposco.
- **Load boards:** DAT, Truckstop.
- **Detection:**
  - Job posts ("McLeod LoadMaster", "Samsara").
  - Driver-app or customer-portal links in HTML.
  - Subdomains via crt.sh (`tms.`, `portal.`).

**Compliance and etiquette**
- FMCSA data includes owner-operators, often sole proprietors at home addresses and phone numbers. Treat them as consumers: TCPA and state privacy laws apply. Avoid robocalls and texts.
- Use the FMCSA phone and email fields carefully. Census email addresses are not consent.
- CAN-SPAM.

**Angles**
- "Your authority went active in {month}. The first 18 months decide your new-entrant audit. Here is a checklist."
- "Your vehicle OOS rate is 9 points above the national average. Here is how fleets your size cut it."

---

## 9. Retail & e-commerce (DTC brands)

**Ways to connect**
- **Most effective:**
  - Email and LinkedIn to founders and e-commerce leads.
  - Shopify ecosystem: Shopify App Store, Shopify Partners/agencies. Agency partners are a major channel.
  - X/Twitter "e-com Twitter", DTC Slack communities and newsletters.
- **Events:** Shoptalk, NRF Big Show, eTail, CommerceNext.
- **Marketplaces and integrations:** Klaviyo, Recharge, Gorgias.

**Personas**
- Founder/CEO, Head of E-commerce/Digital.
- VP/Director Growth, Head of Retention/CRM.
- Director of Operations/Fulfillment.
- CFO, Head of CX.
- Retail: VP Store Operations, Merchandising.

**Buying triggers and free sources**

| Trigger | Source | Endpoint | Auth | CORS |
|---|---|---|---|---|
| Platform detection; product count; new SKUs | Shopify public store JSON | `https://{store}/products.json?limit=250&page=N`, `https://{store}/meta.json` [works on most Shopify stores; can be disabled] | none | proxy (per-store CORS varies) |
| New store or domain | crt.sh CT logs (`myshopify.com` subdomains); Common Crawl | `https://crt.sh/?q=%25.myshopify.com&output=json` (very heavy); `https://index.commoncrawl.org/...` | none | proxy / `*` |
| Traffic tier | Tranco | `https://tranco-list.eu/api/ranks/domain/{d}` | none | `*` |
| Mobile app launched | iTunes Search | `https://itunes.apple.com/search?term={brand}&entity=software` | none | `*` |
| Hiring (Head of Retention, first ops hire) | job boards | section 15 | none | `*` |
| Funding / launches / retail distribution | SEC Form D, Google News RSS ("now available at") | see above | none | proxy |
| Site change (redesign, replatform) | Wayback availability / CDX | `https://archive.org/wayback/available?url=`, `https://web.archive.org/cdx/search/cdx?url=` | none | `*` / proxy |

**Scoring fields**
- **Platform:** Shopify / Shopify Plus, BigCommerce, WooCommerce, Salesforce Commerce.
- **Product count:** 20-2,000.
- **Price point:** median from `products.json`.
- **Tranco rank:** under 1M is real traffic.
- **Social/app presence.**
- **Wholesale/retail distribution.**
- **Shipping regions.**
- **Subscription offering.**
- **Employees:** 5-200.

**Tech to detect, and how (free)**
- **Shopify:**
  - `cdn.shopify.com` in HTML.
  - `Shopify.theme` JS object.
  - `x-shopid` / `x-shopify-stage` response headers.
  - `/meta.json`.
- **Plus:** checkout domain signals [unverified].
- **Email/SMS:**
  - Klaviyo `static.klaviyo.com/onsite/js/klaviyo.js`.
  - Attentive `cdn.attn.tv`, Postscript `sdk.postscript.io`.
- **Reviews:** Yotpo `staticw2.yotpo.com`, Okendo, Judge.me.
- **Subscriptions and support:**
  - Recharge `rechargecdn` / `rechargepayments`.
  - Gorgias `config.gorgias.chat`.
- **Analytics:** Triple Whale [unverified pattern], GA4 `gtag/js?id=G-`, Meta Pixel `connect.facebook.net/en_US/fbevents.js`, TikTok pixel `analytics.tiktok.com`.
- **Other platforms:**
  - BigCommerce `cdn11.bigcommerce.com`.
  - WooCommerce `wp-content/plugins/woocommerce`.
  - Salesforce Commerce `demandware.static`.
- **DNS TXT:** `facebook-domain-verification`, `klaviyo-site-verification` [unverified].

**Compliance and etiquette**
- CAN-SPAM. Do not use customer-facing contact forms for sales spam.
- If drafting SMS for brands: TCPA and state mini-TCPA laws (FL, OK).
- GDPR/UK for EU brands.
- Respect `robots.txt` and rate-limit store JSON.

**Angles**
- "Noticed you run Klaviyo and Recharge but no post-purchase flow on {product}. Here is the flow peers use."
- "Your catalog grew from 80 to 210 SKUs since spring. Ops usually breaks at that point."

---

## 10. Education (K-12 districts, universities)

**Ways to connect**
- **Most effective:**
  - Email to district and department leaders, timed to budget cycles (spring planning; fiscal year starts July 1 in most states).
  - Cooperative purchasing contracts and state contracts.
  - Reseller partners (e.g. CDW-G type).
  - RFPs (E-Rate Form 470 for connectivity).
- **Associations and events:**
  - CoSN (K-12 CTOs), ISTE Live, AASA (superintendents), ASBO (business officials), state ed-tech associations.
  - Higher ed: EDUCAUSE, NACUBO, AACRAO, NASPA.
- **Social:** LinkedIn for higher ed; X/Bluesky for edtech educators.
- **Pilots:** pilot programs and peer references matter a lot.

**Personas**
- K-12: Superintendent, CTO/Director of Technology, CFO/Business Manager, Curriculum Director/CAO, Director of Special Education.
- Higher ed: CIO, Provost, VP Enrollment Management, Registrar, Director of Financial Aid, Dean, CFO/VP Finance, Procurement Director.

**Buying triggers and free sources**

| Trigger | Source | Endpoint | Auth | CORS |
|---|---|---|---|---|
| District size, enrollment, locale, schools | Urban Institute Education Data API (NCES CCD) | `https://educationdata.urban.org/api/v1/school-districts/ccd/directory/{year}/?fips={st}` | none | `*` |
| District finance (per-pupil spend) | Urban Ed Data (CCD finance) | `https://educationdata.urban.org/api/v1/school-districts/ccd/finance/{year}/` [unverified path] | none | `*` |
| Universities (enrollment, type, Carnegie) | Urban Ed Data (IPEDS); College Scorecard | `https://educationdata.urban.org/api/v1/college-university/ipeds/directory/{year}/`; `https://api.data.gov/ed/collegescorecard/v1/schools?api_key=` | none / free key | `*` |
| Connectivity/networking RFP posted | USAC E-Rate Form 470 | `https://opendata.usac.org/resource/jt8s-3q52.json?$where=...` | none | `*` |
| Funded E-Rate requests (who buys what) | Form 471 download / Commitments | `https://opendata.usac.org/resource/gifc-3grz.json`; `https://opendata.usac.org/resource/jj4v-cm5x.json` | none | `*` |
| Research grants (higher ed) | NIH RePORTER; NSF Awards API | `https://api.nsf.gov/services/v1/awards.json?keyword=` [unverified] | none | [unverified] |
| New superintendent/CIO; bond or levy passed | Google News RSS, state DOE sites | `https://news.google.com/rss/search?q="school district"+bond+passes` | none | proxy |
| Board meeting agendas (RFPs, approvals) | BoardDocs-style public pages (HTML) | per district | none | proxy |

**Scoring fields**
- **K-12:** enrollment 2,500-50,000 good; locale (urban/suburban/rural); free/reduced lunch share (Title I funding); per-pupil spending; number of schools.
- **Higher ed:** control (public, private non-profit, for-profit); enrollment 2,000 or more; Carnegie class.
- **E-Rate discount %.**
- **Recent 470:** under 12 months is good.
- **Fiscal year timing.**

**Tech to detect, and how (free)**
- **Systems:**
  - SIS: PowerSchool, Infinite Campus, Skyward; Ellucian Banner/Colleague and Workday Student in higher ed.
  - LMS: Canvas, Schoology, Google Classroom, Blackboard, D2L Brightspace.
  - SSO: Clever, ClassLink.
  - Microsoft or Google tenancy.
- **Detection:**
  - Login links in HTML (`*.instructure.com`, `*.schoology.com`, `*.powerschool.com`, `launchpad.classlink.com/{district}`, `clever.com/in/{district}`).
  - MX (Google or Microsoft).
  - E-Rate 471 line items (service providers).
  - Job posts.

**Compliance and etiquette**
- FERPA (student records) and COPPA (under-13s): never request student data.
- State student-privacy laws: many districts require signed DPAs, e.g. the Student Data Privacy Consortium (SDPC) agreements.
- E-Rate rules: vendors must not help write the district's 470 for a bid they will respond to (competitive bidding violation). Gifts are restricted.
- Many districts prohibit vendor contact during an open RFP ("cone of silence").
- Avoid teachers' instructional hours. Email beats phone.
- Public institutions may be subject to FOIA: anything you send can become public.

**Angles**
- "Your district posted a Form 470 for {category} this month. Here is a one-page bid-ready spec comparison (we will not write your 470)."
- "Enrollment dropped 6% over 3 years in CCD data. Here is how peer districts kept per-pupil cost flat."

---

## 11. Energy & utilities (incl. solar/renewables)

**Ways to connect**
- **Most effective:** email plus LinkedIn to engineering and operations leaders, industry conferences, and utility vendor qualification programs.
- **Associations:**
  - Utilities: APPA (public power), NRECA (electric co-ops; their 800+ co-ops buy through NRECA-affiliated cooperatives), EEI (investor-owned), AWWA (water).
  - Renewables: SEIA, ACP (American Clean Power).
  - Conferences: RE+ (solar), DTECH (utility tech), Intersolar.
- **Statewide co-op associations:** strong channels.
- **Installer partners:** solar installers buy through distributors.

**Personas**
- Utilities: CEO/GM (co-ops), VP Operations, Director of Grid Modernization, CIO/CISO (OT security), VP Customer Service, Engineering Manager, Procurement.
- Solar/renewables: CEO/Founder of installers and EPCs, VP Development, Project Manager, Ops & Maintenance Director, Sales Manager (residential solar).

**Buying triggers and free sources**

| Trigger | Source | Endpoint | Auth | CORS |
|---|---|---|---|---|
| Utility size (customers, sales, revenue) | EIA API v2 (EIA-861 retail sales) | `https://api.eia.gov/v2/electricity/retail-sales/data/?api_key=` | free key | `*` |
| Power plants and new generators (EIA-860 / 860M) | EIA API v2 operating generator capacity | `https://api.eia.gov/v2/electricity/operating-generator-capacity/data/?api_key=` | free key | `*` |
| Utility rates / service territory lookup | NLR (ex-NREL) Utility Rates API; OpenEI | `https://developer.nlr.gov/api/utility_rates/v3.json?api_key=&lat=&lon=` | free key | `*` |
| Interconnection queue entries (new projects) | ISO/RTO queue files (CAISO, ERCOT, PJM, MISO, SPP); LBNL "Queued Up" dataset | per-ISO Excel downloads; `https://emp.lbl.gov/queues` (403 to curl) | none | file / proxy |
| FERC filings (rate cases, QF filings) | FERC eLibrary (HTML) | `https://elibrary.ferc.gov/` | none | proxy |
| Federal rules and grants | Federal Register API | `https://www.federalregister.gov/api/v1/documents.json?conditions[agencies][]=energy-department` | none | `*` |
| Solar installers: permits | city Socrata permit portals (filter "solar"/"PV") | `.../resource/{id}.json?$where=description like '%SOLAR%'` | none | `*` |
| Environmental compliance (power plants) | EPA ECHO | `https://echodata.epa.gov/echo/echo_rest_services.get_facilities?p_ncs=2211` | none | echo |
| Hiring (grid modernization, OT security) | job boards | section 15 | none | `*` |

**Scoring fields**
- **Utility ownership:** IOU, co-op, municipal or political subdivision. Note: munis are public entities and may be out of scope.
- **Customers:** 10k-1M.
- **Retail sales (MWh).**
- **Generation mix** (solar/wind share).
- **New capacity in the queue (MW).**
- **State RPS.**
- **Installers:** solar permits per quarter (20 or more good); residential or commercial focus; NABCEP certification on the site.
- **Crew count/employees.**

**Tech to detect, and how (free)**
- **Utilities:** CIS/billing (Oracle CC&B, SAP IS-U, NISC iVUE for co-ops), AMI (Itron, Landis+Gyr, Sensus), ADMS/OMS, GIS (Esri). Detect via:
  - Job posts.
  - Payment portal links in HTML (e.g. NISC SmartHub `*.smarthub.coop`; outage maps hosted by vendors).
- **Solar installers:**
  - Design and sales tools: Aurora Solar, OpenSolar, Enerflo.
  - Monitoring: Enphase Enlighten, SolarEdge.
  - Detect via website widgets and job posts.

**Compliance and etiquette**
- NERC CIP: OT and cyber vendors face strict security review. Do not ask for grid topology.
- Utilities are rate-regulated: spending needs PUC justification, so expect long cycles.
- Co-ops are member-owned and value relationships and peer co-op references.
- Solar residential: if you draft homeowner outreach for installers, TCPA and FTC rules apply.

**Angles**
- "Your co-op added 4,000 meters since 2023 (EIA-861). Here is how peers handled AMI data volume without adding staff."
- "Your city's solar permits doubled this quarter. Here is how installers your size cut permit-to-PTO time."

---

## 12. Agencies & professional services (marketing agencies, law, accounting)

**Ways to connect**
- **Most effective:**
  - Email plus LinkedIn to partners and owners.
  - Referral and partner programs. Agencies resell tools: HubSpot Solutions Partner, Shopify Partners, Klaviyo partners.
  - Communities: agency Slack and Facebook groups, Reddit r/marketing, r/agency.
- **Law:**
  - State and local bar associations, ABA TECHSHOW, ILTA (legal IT), Legalweek.
  - Clio App Directory.
- **Accounting:**
  - AICPA & CIMA, state CPA societies.
  - Conferences: AICPA ENGAGE, Accounting Today events.
  - CPA.com.
  - Marketplaces: QuickBooks/Xero app marketplaces.
- **Accounting busy season:** January to April 15. Avoid it.

**Personas**
- Agencies: Founder/CEO, Managing Director, Head of Ops, Head of Client Services, Director of Paid/SEO.
- Law: Managing Partner, COO/Firm Administrator, IT Director, Knowledge Management, Marketing Director.
- Accounting: Managing Partner, Firm Administrator, Partner (tax/audit/advisory), IT Director.

**Buying triggers and free sources**

| Trigger | Source | Endpoint | Auth | CORS |
|---|---|---|---|---|
| Hiring (new practice area, new office) | job boards | section 15 | none | `*` |
| New office or merger (common in CPA roll-ups) | Google News RSS | `https://news.google.com/rss/search?q="CPA firm"+merger` | none | proxy |
| Firm registration (CPA firm licenses) | state boards of accountancy lookups (HTML; some on Socrata) | per state [unverified] | none | proxy |
| Lawyer/firm admissions | state bar directories (HTML; many disallow bulk use) | per state | none | avoid bulk scraping |
| Agency client wins / launches | Google News RSS, agency case-study pages | — | none | proxy |
| Website tech change | Wayback CDX, HTML fetch | `https://web.archive.org/cdx/search/cdx?url=` | none | proxy |
| UK/EU firms | UK Companies House (officers, filings, SIC 69/73) | `https://api.company-information.service.gov.uk/search/companies?q=` | free key | `*` |
| Private-equity rollups (accounting) | SEC Form D / ADV | EDGAR full-text search | none | proxy |

**Scoring fields**
- **Professionals** (lawyers, CPAs, staff): 10-250.
- **Practice areas:** fit your ICP.
- **Offices:** 2 or more.
- **Agency type:** performance, creative, PR, dev; HubSpot/Shopify partner tier listed on the site.
- **Client verticals.**
- **PE-backed:** yes means fast tooling consolidation.
- **Growth:** open roles 3 or more.

**Tech to detect, and how (free)**
- **Law:** Clio, MyCase, Filevine, NetDocuments, iManage. Detect via:
  - Client-portal links (`app.clio.com`, `*.mycase.com`).
  - Job posts.
- **Accounting:** CCH Axcess, Thomson Reuters UltraTax/CS Professional Suite, Karbon, Canopy, TaxDome, SmartVault. Detect via portal links (`*.taxdome.com`, `*.canopytax.com`, `*.smartvault.com`).
- **Agencies:**
  - HubSpot partner badges.
  - Agency's own stack: HubSpot, Webflow (`assets.website-files.com`/`webflow` in HTML), Teamwork, Monday.
  - TXT records.

**Compliance and etiquette**
- **Law:**
  - ABA Model Rules 7.1-7.3 govern lawyers' own marketing, not vendors'.
  - Confidentiality (Rule 1.6): firms will ask about data handling and conflicts.
  - Never ask about client matters.
- **Accounting:**
  - AICPA independence rules: audit clients cannot buy certain services from their auditor.
  - IRS Pub 4557 / FTC Safeguards Rule apply to tax preparers: security matters.
  - Respect busy season.
- **Agencies:** fine with direct cold email. Watch GDPR for EU agencies.

**Angles**
- "Saw you are opening a {city} office. Firms at 2 offices usually hit {pain} first."
- "Your firm lists HubSpot Gold partner status. Here is how peers productized {service} to resell."

---

## 13. Hospitality & restaurants

**Ways to connect**
- **Most effective:** in-person and phone to owners and GMs (outside service hours: 2-4 pm local), Instagram DMs (common for independents), email to multi-unit operators.
- **Associations:** National Restaurant Association and state restaurant associations, AHLA (hotels) and state lodging associations, HFTP (hospitality finance and tech).
- **Shows:** NRA Show, HITEC, FSTEC/MURTEC.
- **Partner routes:** POS marketplaces (Toast Partner Connect, Square App Marketplace, Oracle Simphony) and food distributors and reps.

**Personas**
- Owner/Operator, GM, Executive Chef.
- Director of Operations (multi-unit), Franchisee.
- Hotels: GM, Director of Sales, Revenue Manager, Director of Rooms.
- CFO/Controller, IT Director (groups).

**Buying triggers and free sources**

| Trigger | Source | Endpoint | Auth | CORS |
|---|---|---|---|---|
| New liquor license (new opening, 30-90 days out) | state liquor authority open data (NY verified) | `https://data.ny.gov/resource/9s3h-dpkz.json?$order=...`; other states vary | none | `*` |
| Health inspection results (new permit = new opening; violations = training/ops pain) | city inspection data (NYC verified; Chicago, SF, others on Socrata) | `https://data.cityofnewyork.us/resource/43nn-pn8j.json` | none | `*` |
| Building permits (buildouts, renovations) | Socrata permits | see section 7 | none | `*` |
| Business license filings | city business-license datasets (e.g. Chicago business licenses `r5kz-chrr` [unverified id]) | `https://data.cityofchicago.org/resource/r5kz-chrr.json` | none | `*` |
| Hiring (GM, chef, multi-unit ops) | job boards | section 15 | none | `*` |
| Openings and expansions | Google News RSS, local news | — | none | proxy |
| Franchise disclosures (franchisors) | state FDD databases (e.g. CA DFPI, WI DFI) | HTML [unverified] | none | proxy |
| Hotel properties | Wikidata (larger hotels), OpenStreetMap Overpass `tourism=hotel` | `https://overpass-api.de/api/interpreter` [CORS `*` per docs, unverified] | none | [unverified] |

**Scoring fields**
- **Concept:** QSR, fast casual, full service, bar, hotel.
- **Locations:** 3-50 good (multi-unit, central buyer); 1 is independent.
- **Liquor license type** (full vs beer/wine).
- **Opening date:** under 90 days, or upcoming.
- **Inspection grade.**
- **Seats/rooms.**
- **Franchise or independent.**
- **Delivery presence.**

**Tech to detect, and how (free)**
- **POS:** Toast, Square, Clover, Lightspeed, SpotOn, Oracle Simphony.
- **Reservations:** OpenTable, Resy, Tock, SevenRooms.
- **Online ordering:** ChowNow, Olo, Toast online ordering.
- **Hotels:** PMS (Oracle Opera, Mews, Cloudbeds) and booking engines (SynXis, Cloudbeds).
- **Detection:** links and widgets in the website HTML:
  - `order.toasttab.com`, `squareup.com` / `square.site`, `opentable.com/widget`, `resy.com`, `exploretock.com`, `sevenrooms.com`, `order.online` [patterns largely standard; spot-check].
  - Booking-engine domains (`be.synxis.com`, `hotels.cloudbeds.com`).

**Compliance and etiquette**
- Small owners: phone numbers are often personal cells, so TCPA applies; avoid automated texts.
- Never cold-call during service.
- Franchisees may be bound to franchisor-mandated vendors. Check before pitching.
- CAN-SPAM.

**Angles**
- "Congrats on the new liquor license at {address}. Opening month is when {pain}. Here is a pre-opening checklist."
- "Your 3 locations all use Toast but only one has online ordering. Here is what the others are leaving."

---

## 14. Nonprofits

**Ways to connect**
- **Most effective:**
  - Email to executive directors and development directors.
  - Peer referrals.
  - Associations: state nonprofit associations (National Council of Nonprofits network), AFP (fundraisers), NTEN (nonprofit tech; Nonprofit Technology Conference), Independent Sector.
  - Sector conferences: e.g. AFP ICON, bbcon.
  - Capacity-building funders and foundations.
- **Discounts:** TechSoup and nonprofit discount programs strongly shape tool choices. A nonprofit discount is expected.
- **Boards:** often approve larger purchases.

**Personas**
- Executive Director/CEO, COO.
- Development Director / Chief Development Officer.
- Finance Director/CFO.
- Program Director, Communications/Marketing Director.
- Volunteer Coordinator.
- IT Manager (larger organizations).

**Buying triggers and free sources**

| Trigger | Source | Endpoint | Auth | CORS |
|---|---|---|---|---|
| Revenue, expenses, assets, NTEE code, 990 history | ProPublica Nonprofit Explorer API | `https://projects.propublica.org/nonprofits/api/v2/search.json?q=&state[id]=&ntee[id]=`; `/api/v2/organizations/{EIN}.json` | none | proxy |
| Universe of exempt organizations (EIN, NTEE, subsection, ruling date) | IRS EO BMF | `https://www.irs.gov/pub/irs-soi/eo1.csv` ... `eo4.csv`, state files `eo_{st}.csv` | none | download |
| Full 990 e-file data (staff counts, officer pay, program spend) | IRS Form 990 series downloads (zip/XML) | `https://www.irs.gov/charities-non-profits/form-990-series-downloads` | none | download |
| Revenue growth jump (3-year) | ProPublica filings array | as above | none | proxy |
| Large grants received | foundation 990-PF grants (IRS XML); NIH/NSF for research nonprofits | as above | none | download |
| New ED / capital campaign | Google News RSS | `https://news.google.com/rss/search?q="capital campaign"+{city}` | none | proxy |
| Hiring (development, data, first IT) | job boards (incl. Idealist, no public API [unverified]) | section 15 | none | `*` |
| Newly recognized organizations | IRS BMF `RULING` date | file | none | download |

**Scoring fields**
- **Total revenue:** $1M-$50M good; under $250k is a tiny budget.
- **Revenue growth over 3 years:** 15% or more good.
- **NTEE major group:** fits ICP.
- **Subsection:** 501(c)(3) vs other.
- **Employees** (990 Part I line 5): 10-500.
- **Contributions share of revenue:** high means fundraising tools fit.
- **Government grants share.**
- **Years since ruling.**
- **State.**

**Tech to detect, and how (free)**
- **CRM/fundraising:** Salesforce Nonprofit Cloud / NPSP, Blackbaud Raiser's Edge NXT, Bloomerang, DonorPerfect, Neon CRM, Little Green Light, Virtuous, Kindful.
- **Online giving:** Classy (GoFundMe Pro), Givebutter, Donorbox, Blackbaud Luminate/Online Express, Fundraise Up, Qgiv.
- **Detection:** donate-page HTML:
  - `donorbox.org/embed`, `givebutter.com`, `secure.givelively.org`, `fundraiseup.com`.
  - `classy.org` / `give.classy.org`, `bloomerang`.
  - `app.neoncrm.com`, `donorperfect.net`, `secure.qgiv.com`.
  - Blackbaud `bbox`/`blackbaud`.
  - Sanity-check patterns before use.
- **Other:** TXT/MX (Google for Nonprofits / Microsoft nonprofit grants are common).

**Compliance and etiquette**
- Mission-first tone. Price transparency and nonprofit discounts are expected.
- Board-driven decisions.
- 990 data is public, but avoid quoting staff salaries in outreach (reads as invasive).
- Donor data is sensitive: state charitable-solicitation and privacy expectations apply.
- CAN-SPAM applies to commercial email even to nonprofits.

**Angles**
- "Your revenue grew 40% since 2022 (990 filings) but development staff stayed flat. Here is how peers scaled donor stewardship."
- "Saw you use Donorbox on a {platform} site. Here is a recurring-gift upgrade flow that lifted retention for similar organizations."

---

## 15. Cross-industry free sources

| Source | Use | Endpoint | Auth | CORS / notes |
|---|---|---|---|---|
| Wikidata SPARQL | HQ, industry, parent company, website, founding date, employees (big organizations only), official LinkedIn/X IDs | `https://query.wikidata.org/sparql?query=..&format=json` | none (set a UA) | `*`; 60 s query limit; sparse for SMBs |
| OpenCorporates | company registries worldwide | `https://api.opencorporates.com/v0.4/...` | **token required** (401 without); free tier is only for approved open-data/public-benefit uses [per their site]; their web pages forbid scraping | **Do not depend on it.** Use national registries instead: UK Companies House (free key, CORS `*`), GLEIF (free, `*`), US state SOS sites (HTML only) |
| GLEIF | legal entity, parent/child, registered address | `https://api.gleif.org/api/v1/lei-records?filter[entity.legalName]=` | none | `*` |
| SEC EDGAR | public companies, Form D raises, 8-K events, exec changes (Item 5.02) | `https://data.sec.gov/submissions/CIK{10}.json`; `https://efts.sec.gov/LATEST/search-index?q=&forms=` | none; SEC asks for a descriptive UA and at most 10 req/s | submissions `*`; full-text search needs a proxy |
| Common Crawl | find pages and tech fingerprints at scale (offline) | `https://index.commoncrawl.org/collinfo.json`; `/{crawl}-index?url=*.domain.com&output=json`; WARC on `data.commoncrawl.org` | none | index `*`; WARC range requests heavy, use locally |
| GitHub | dev activity, org repos, tech used (package manifests) | `https://api.github.com/orgs/{org}`, `/repos/{o}/{r}/contents/package.json`, `/search/code` (needs auth) | none or free PAT | `*` |
| Hacker News | launches, hiring ("Who is hiring" threads), mentions | `https://hn.algolia.com/api/v1/search?query=&tags=story`; `https://hacker-news.firebaseio.com/v0/item/{id}.json` | none | echo |
| crt.sh | new subdomains = new products, vendor portals | `https://crt.sh/?q=%25.{domain}&output=json` | none | no CORS; 502s and timeouts were frequent in testing. Cache and retry; alternative is the Certspotter free tier [unverified limits] |
| DNS-over-HTTPS | TXT/MX/CNAME tech detection | `https://dns.google/resolve?name={d}&type=TXT`; `https://cloudflare-dns.com/dns-query?name={d}&type=MX` with header `Accept: application/dns-json` | none | `*` (both) |
| RDAP | domain age and registrar (new domain = new company) | `https://rdap.org/domain/{d}` | none | `*` |
| Wayback Machine | website change history, first-seen date | `https://archive.org/wayback/available?url=`; `https://web.archive.org/cdx/search/cdx?url=&output=json` | none | availability `*`; CDX proxy |
| Tranco | traffic-rank proxy | `https://tranco-list.eu/api/ranks/domain/{d}` | none | `*` |
| Greenhouse | job posts | `https://boards-api.greenhouse.io/v1/boards/{token}/jobs?content=true` | none | `*` |
| Lever | job posts | `https://api.lever.co/v0/postings/{company}?mode=json` (EU: `api.eu.lever.co`) | none | `*` |
| Ashby | job posts | `https://api.ashbyhq.com/posting-api/job-board/{name}?includeCompensation=true` | none | `*` |
| Workable | job posts | `https://apply.workable.com/api/v1/widget/accounts/{subdomain}` | none | `*` |
| SmartRecruiters | job posts | `https://api.smartrecruiters.com/v1/companies/{companyId}/postings` | none | `*` |
| Recruitee | job posts | `https://{company}.recruitee.com/api/offers/` | none | echo |
| Personio / Teamtailor / Workday | job posts | Personio XML `https://{co}.jobs.personio.de/xml` [unverified]; Teamtailor RSS `https://{co}.teamtailor.com/jobs.rss` [unverified]; Workday CXS JSON `POST https://{co}.wd{n}.myworkdayjobs.com/wday/cxs/{co}/{site}/jobs` [unverified; undocumented] | none | proxy |
| Google News RSS | news triggers (funding, expansion, exec hires, M&A) | `https://news.google.com/rss/search?q={query}+when:7d&hl=en-US&gl=US&ceid=US:en` | none | no CORS (proxy); links are Google redirect URLs |
| Federal Register | regulation-driven triggers | `https://www.federalregister.gov/api/v1/documents.json?conditions[term]=` | none | `*` |
| Socrata Discovery API | find permit, license and inspection datasets in any city | `https://api.us.socrata.com/api/catalog/v1?q=building%20permits&only=dataset` | none | `*` [catalog CORS unverified]; datasets `*` |
| Census Data API (CBP/ZBP) | market sizing by NAICS and geography | `https://api.census.gov/data/2022/cbp?get=ESTAB,EMP&for=county:*&NAICS2017=..&key=` | **free key required since 2026-05-12** | `*` |
| OpenAlex / ROR | universities, research organizations, institution IDs | `https://api.openalex.org/institutions?search=`; `https://api.ror.org/v2/organizations?query=` | OpenAlex: free key recommended; ROR: none | `*` |
| Stack Exchange | tech-interest signals | `https://api.stackexchange.com/2.3/search?intitle=..&site=stackoverflow` | none | `*` |
| Mastodon | public hashtag signals | `https://{instance}/api/v1/timelines/tag/{tag}` | none | `*` |
| Reddit | community signals | `https://oauth.reddit.com/r/{sub}/new` | free OAuth app; unauthenticated JSON returns 403 | proxy; mind the Reddit Data API terms |
| UK Companies House | UK firmographics, SIC codes, officers, filing events | `https://api.company-information.service.gov.uk/company/{no}` | free key (HTTP basic) | `*` |

**Not usable at $0 or risky:**
- OpenCorporates API (token).
- BuiltWith/Wappalyzer APIs (paid or limited trials). Do your own fingerprinting with open-source Wappalyzer-style rules (e.g. the community fork `enthec/webappanalyzer`, GPL [unverified license]).
- LinkedIn (no API; scraping violates ToS).
- Crunchbase API (paid).
- ipinfo ASN API (token required).
- BGPView (unreachable; use RIPEstat).

**Tech-detection recipe (works for every pack)**
1. **DNS via DoH:** TXT (verification tokens and SPF includes), MX (Google or Microsoft), CNAMEs on `status.`, `docs.`, `help.`, `shop.`, `portal.`
2. **Homepage plus key pages fetch (proxy):** match script `src` hosts, cookies, meta generator and response headers against a signature table.
3. **crt.sh:** subdomain names reveal vendor portals.
4. **Job posts:** keyword match on tool names (strongest signal for back-office systems like ERP, EHR and core banking).
5. **Wayback:** diff signatures over time to catch a replatform event.

**Universal compliance notes**
- **US email (CAN-SPAM):** applies to B2B too. You need:
  - an accurate From header and subject line;
  - a physical postal address;
  - a working opt-out, honored within 10 business days.
- **US calls and texts:** TCPA plus state mini-TCPAs (FL, OK, MD) and DNC rules. Cell numbers need consent for autodialed or texted outreach.
- **EU/UK:**
  - GDPR applies: legitimate-interest assessment, Article 14 notice on first contact, opt-out, data minimization.
  - ePrivacy/PECR: UK PECR allows B2B email to corporate subscribers with an opt-out. Germany requires prior consent (UWG §7).
- **Canada:** CASL.
- **Juice design implications:**
  - Juice never sends. Drafts should still include an opt-out line and a sender address placeholder.
  - Store the source and fetch date for every data point (provenance for GDPR Art. 14).

---

## 16. Machine-readable packs (YAML)

> `points_hint` is a suggested scoring weight on a 0-25 scale (negative = penalty).
> `cors`: `"*"` / `echo` = browser OK; `proxy` = needs a local proxy; `unverified` = not live-tested.

```yaml
- id: saas
  name: SaaS / Software & Dev Tools
  emoji: "💻"
  channels: [email, linkedin, warm_intro_investors, slack_discord_communities, hacker_news, product_hunt, reddit, github_discussions, cloud_marketplaces, integration_partners, conferences]
  personas: [Founder/CEO, CTO, VP Engineering, Head of Platform/DevOps/SRE, VP Sales, Head of RevOps, Head of Growth, CISO, Head of Data]
  fields:
    - {field: employees, good: "20-500", bad: "<5 or >5000", points_hint: 15}
    - {field: funding_stage, good: "seed..series_c", bad: "none", points_hint: 10}
    - {field: months_since_raise, good: "<12", bad: ">36", points_hint: 15}
    - {field: open_eng_roles, good: ">=3", bad: "0", points_hint: 10}
    - {field: github_stars, good: ">=1000", bad: "0", points_hint: 5}
    - {field: has_public_api_docs, good: "true", bad: "false", points_hint: 5}
    - {field: sales_motion, good: "contact_sales", bad: "self_serve_only", points_hint: 5}
    - {field: tranco_rank, good: "<500000", bad: "unranked", points_hint: 5}
  signals:
    - {name: form_d_raise, source: SEC EDGAR FTS, endpoint: "https://efts.sec.gov/LATEST/search-index?q={name}&forms=D", auth: none, cors: proxy}
    - {name: sec_submissions, source: SEC EDGAR, endpoint: "https://data.sec.gov/submissions/CIK{cik10}.json", auth: none, cors: "*"}
    - {name: hiring_greenhouse, source: Greenhouse, endpoint: "https://boards-api.greenhouse.io/v1/boards/{token}/jobs", auth: none, cors: "*"}
    - {name: hiring_lever, source: Lever, endpoint: "https://api.lever.co/v0/postings/{company}?mode=json", auth: none, cors: "*"}
    - {name: hiring_ashby, source: Ashby, endpoint: "https://api.ashbyhq.com/posting-api/job-board/{name}", auth: none, cors: "*"}
    - {name: launch_producthunt, source: Product Hunt, endpoint: "https://api.producthunt.com/v2/api/graphql", auth: free_token, cors: "*"}
    - {name: show_hn, source: HN Algolia, endpoint: "https://hn.algolia.com/api/v1/search?tags=show_hn&query={name}", auth: none, cors: echo}
    - {name: github_activity, source: GitHub, endpoint: "https://api.github.com/orgs/{org}/repos?sort=pushed", auth: none_or_free_pat, cors: "*"}
    - {name: npm_package, source: npm, endpoint: "https://registry.npmjs.org/{pkg}", auth: none, cors: "*"}
    - {name: pypi_package, source: PyPI, endpoint: "https://pypi.org/pypi/{pkg}/json", auth: none, cors: "*"}
    - {name: new_subdomains, source: crt.sh, endpoint: "https://crt.sh/?q=%25.{domain}&output=json", auth: none, cors: proxy}
    - {name: app_store, source: iTunes Search, endpoint: "https://itunes.apple.com/search?term={name}&entity=software", auth: none, cors: "*"}
  tech_signatures:
    - {tool: Google Workspace, detect_via: dns_mx, pattern: "aspmx.l.google.com"}
    - {tool: Microsoft 365, detect_via: dns_mx, pattern: "mail.protection.outlook.com"}
    - {tool: Salesforce, detect_via: dns_txt_spf, pattern: "_spf.salesforce.com"}
    - {tool: HubSpot, detect_via: html, pattern: "js.hs-scripts.com"}
    - {tool: Atlassian, detect_via: dns_txt, pattern: "atlassian-domain-verification="}
    - {tool: Segment, detect_via: html, pattern: "cdn.segment.com"}
    - {tool: Intercom, detect_via: html, pattern: "widget.intercom.io"}
    - {tool: Stripe, detect_via: html, pattern: "js.stripe.com"}
    - {tool: Statuspage, detect_via: dns_cname, pattern: "status.* -> *.statuspage.io"}
    - {tool: Kubernetes, detect_via: job_posts, pattern: "kubernetes|k8s"}
  compliance: [CAN-SPAM, GDPR legitimate interest + Art.14 notice for EU, UWG s7 Germany opt-in, CASL Canada, no LinkedIn scraping, GitHub AUP no email harvesting]

- id: telecom_infra
  name: Telecom, ISPs, Data Centers & Network Infrastructure
  emoji: "📡"
  channels: [email, nanog_and_regional_nogs, ix_member_meetings, trade_shows_ptc_metroconnect_capacity_dcd, associations_wispa_fba_ntca, phone_small_isps, distributors_vars, linkedin]
  personas: [CTO, VP Network Engineering, Network Architect, Peering Coordinator, NOC Manager, Data Center Operations Director, Procurement, Owner/GM]
  fields:
    - {field: peeringdb_info_type, good: "NSP|Cable/DSL/ISP|Content", bad: "Non-Profit|Educational", points_hint: 10}
    - {field: ix_connections, good: ">=2", bad: "0", points_hint: 15}
    - {field: facilities, good: ">=2", bad: "0", points_hint: 10}
    - {field: max_port_speed_gbps, good: ">=100", bad: "<10", points_hint: 15}
    - {field: announced_prefixes_v4, good: ">=50", bad: "<5", points_hint: 5}
    - {field: info_traffic, good: ">=100Gbps", bad: "<1Gbps", points_hint: 10}
    - {field: peeringdb_updated_days, good: "<90", bad: ">730", points_hint: 5}
  signals:
    - {name: peeringdb_network, source: PeeringDB, endpoint: "https://www.peeringdb.com/api/net?asn={asn}", auth: none, cors: echo}
    - {name: new_ix_port, source: PeeringDB, endpoint: "https://www.peeringdb.com/api/netixlan?net_id={id}", auth: none, cors: echo}
    - {name: new_facility, source: PeeringDB, endpoint: "https://www.peeringdb.com/api/netfac?net_id={id}", auth: none, cors: echo}
    - {name: asn_overview, source: RIPEstat, endpoint: "https://stat.ripe.net/data/as-overview/data.json?resource=AS{asn}", auth: none, cors: "*"}
    - {name: announced_prefixes, source: RIPEstat, endpoint: "https://stat.ripe.net/data/announced-prefixes/data.json?resource=AS{asn}", auth: none, cors: "*"}
    - {name: asn_rdap, source: ARIN RDAP, endpoint: "https://rdap.arin.net/registry/autnum/{asn}", auth: none, cors: "*"}
    - {name: erate_rfp, source: USAC Form 470, endpoint: "https://opendata.usac.org/resource/jt8s-3q52.json", auth: none, cors: "*"}
    - {name: broadband_rules_grants, source: Federal Register, endpoint: "https://www.federalregister.gov/api/v1/documents.json?conditions[term]=broadband", auth: none, cors: "*"}
    - {name: fcc_bdc, source: FCC BDC, endpoint: "https://broadbandmap.fcc.gov/api/public/", auth: free_account_token, cors: unverified}
  tech_signatures:
    - {tool: Juniper, detect_via: job_posts, pattern: "junos|juniper mx|ptx"}
    - {tool: Cisco, detect_via: job_posts, pattern: "ios-xr|ios xe|nx-os|asr9k"}
    - {tool: Arista, detect_via: job_posts, pattern: "arista|eos"}
    - {tool: Nokia, detect_via: job_posts, pattern: "sr os|sr linux|7750"}
    - {tool: WISP billing (Sonar/Splynx/UISP), detect_via: html, pattern: "sonar.software|splynx|uisp"}
  compliance: [Do not use PeeringDB contacts for marketing (AUP), no sales posts on NANOG lists, CAN-SPAM, GDPR for EU networks]

- id: manufacturing
  name: Manufacturing & Industrial
  emoji: "🏭"
  channels: [trade_shows_imts_fabtech_packexpo, distributors_and_reps, phone, email, mep_centers, associations_nam_sme_pma, linkedin_eng_ops]
  personas: [Plant Manager, VP Operations, COO, CFO, Manufacturing Engineering Director, Quality Manager, EHS Manager, Supply Chain Director, Maintenance Manager, IT/OT Manager]
  fields:
    - {field: naics_prefix, good: "31|32|33 matching ICP", bad: "non-manufacturing", points_hint: 15}
    - {field: employees, good: "50-1000", bad: "<10", points_hint: 15}
    - {field: facilities, good: ">=2", bad: "1", points_hint: 5}
    - {field: echo_violations_3y, good: ">=1 (for EHS sellers)", bad: "0", points_hint: 10}
    - {field: osha_serious_citations, good: ">=1 (for safety sellers)", bad: "0", points_hint: 10}
    - {field: iso_certified, good: "9001|13485|AS9100", bad: "none", points_hint: 5}
    - {field: years_in_business, good: ">=5", bad: "<1", points_hint: 5}
  signals:
    - {name: epa_echo_facility, source: EPA ECHO, endpoint: "https://echodata.epa.gov/echo/echo_rest_services.get_facilities?output=JSON&p_st={st}&p_ncs={naics}", auth: none, cors: echo}
    - {name: osha_inspections, source: DOL API, endpoint: "https://apiprod.dol.gov/v4/get/OSHA/inspection/json", auth: free_key, cors: unverified}
    - {name: patents, source: USPTO ODP, endpoint: "https://api.uspto.gov/api/v1/patent/applications/search", auth: free_key, cors: "*"}
    - {name: fda_registration, source: openFDA, endpoint: "https://api.fda.gov/device/registrationlisting.json?search=registration.name:{name}", auth: none, cors: "*"}
    - {name: expansion_news, source: Google News RSS, endpoint: "https://news.google.com/rss/search?q={name}+expansion+OR+%22new+facility%22", auth: none, cors: proxy}
    - {name: market_density, source: Census CBP, endpoint: "https://api.census.gov/data/2022/cbp?get=ESTAB,EMP&for=county:*&NAICS2017={naics}&key={key}", auth: free_key, cors: "*"}
  tech_signatures:
    - {tool: SAP, detect_via: job_posts, pattern: "sap s/4hana|sap ecc|sap pp|sap mm"}
    - {tool: Oracle NetSuite, detect_via: job_posts, pattern: "netsuite"}
    - {tool: Epicor, detect_via: job_posts, pattern: "epicor|kinetic"}
    - {tool: Microsoft Dynamics, detect_via: job_posts, pattern: "dynamics 365|business central|dynamics ax"}
    - {tool: Plex, detect_via: job_posts, pattern: "plex manufacturing cloud|plex erp"}
    - {tool: Coupa/Ariba supplier portal, detect_via: html_or_ctlogs, pattern: "supplier.coupahost.com|ariba.com"}
  compliance: [CAN-SPAM, GDPR EU, ITAR/CMMC sensitivity for defense suppliers, avoid requesting controlled technical data]

- id: healthcare_providers
  name: Healthcare Providers (Hospitals, Clinics)
  emoji: "🏥"
  channels: [email, gpo_contracts_vizient_premier_healthtrust, ehr_marketplaces, himss_hfma_mgma_events, state_hospital_associations, peer_references, linkedin_execs]
  personas: [CIO, CMIO, CNIO, CISO, CFO, VP Revenue Cycle, COO, Supply Chain/Value Analysis Director, Director of Nursing, Practice Administrator, Compliance/Privacy Officer]
  fields:
    - {field: hospital_type, good: "Acute Care Hospitals", bad: "out-of-ICP type", points_hint: 10}
    - {field: ownership, good: "Voluntary non-profit|Proprietary", bad: "Government (out of scope)", points_hint: 5}
    - {field: beds, good: "100-500", bad: "<25", points_hint: 15}
    - {field: system_affiliated, good: "false (independent)", bad: "true (central buying)", points_hint: 5}
    - {field: cms_star_rating, good: "1-3 for quality products", bad: "n/a", points_hint: 5}
    - {field: ehr_vendor, good: "matches integration", bad: "unsupported", points_hint: 15}
    - {field: clinic_locations, good: ">=5", bad: "1", points_hint: 10}
  signals:
    - {name: npi_org, source: CMS NPPES, endpoint: "https://npiregistry.cms.hhs.gov/api/?version=2.1&enumeration_type=NPI-2&state={st}&taxonomy_description={tax}&limit=200", auth: none, cors: proxy}
    - {name: hospital_general_info, source: CMS Provider Data Catalog, endpoint: "https://data.cms.gov/provider-data/api/1/datastore/query/xubh-q36u/0", auth: none, cors: proxy}
    - {name: aco_participation, source: data.cms.gov, endpoint: "https://data.cms.gov/data-api/v1/dataset/9767cb68-8ea9-4f0b-8179-9431abc89f11/data", auth: none, cors: echo}
    - {name: certified_ehr, source: ONC CHPL, endpoint: "https://chpl.healthit.gov/rest/", auth: free_key, cors: unverified}
    - {name: hipaa_breach, source: HHS OCR breach portal, endpoint: "https://ocrportal.hhs.gov/ocr/breach/breach_report.jsf", auth: none, cors: proxy}
    - {name: health_centers, source: HRSA, endpoint: "https://data.hrsa.gov/data/download", auth: none, cors: proxy}
    - {name: system_news, source: Google News RSS, endpoint: "https://news.google.com/rss/search?q={name}+(acquires+OR+%22new+CIO%22+OR+expansion)", auth: none, cors: proxy}
  tech_signatures:
    - {tool: Epic, detect_via: html, pattern: "mychart|/MyChart/"}
    - {tool: Epic, detect_via: job_posts, pattern: "epic certified|epic analyst"}
    - {tool: Oracle Health (Cerner), detect_via: job_posts, pattern: "cerner|powerchart|millennium"}
    - {tool: MEDITECH, detect_via: job_posts, pattern: "meditech|expanse"}
    - {tool: athenahealth, detect_via: html, pattern: "athenahealth.com|athenapatient"}
    - {tool: eClinicalWorks, detect_via: html, pattern: "eclinicalweb|healow"}
  compliance: [HIPAA - never request or store PHI, expect BAA and security review, Anti-Kickback and Stark - no inducements, vendor credentialing for site visits, hospital gift policies, CAN-SPAM]

- id: life_sciences
  name: Life Sciences / Biotech / Pharma
  emoji: "🧬"
  channels: [email, linkedin, bio_jpm_partnering, scientific_conferences_asco_aacr_slas_dia, regional_bio_clusters, vc_portfolio_intros, webinars_app_notes]
  personas: [CSO, VP R&D, Head of Discovery, Lab Operations Manager, VP Clinical Operations, Head of Regulatory Affairs, VP Quality, CMC Lead, CFO/COO, Head of Scientific Computing]
  fields:
    - {field: max_trial_phase, good: "PHASE2|PHASE3", bad: "none", points_hint: 15}
    - {field: recruiting_trials, good: ">=1", bad: "0", points_hint: 10}
    - {field: months_since_raise, good: "<12", bad: ">36", points_hint: 15}
    - {field: employees, good: "20-500", bad: "<5", points_hint: 10}
    - {field: modality, good: "matches ICP", bad: "mismatch", points_hint: 10}
    - {field: fda_enforcement_2y, good: ">=1 (QA sellers)", bad: "0", points_hint: 5}
    - {field: cluster, good: "Boston|SF Bay|San Diego|RTP|NJ", bad: "n/a", points_hint: 3}
  signals:
    - {name: clinical_trials, source: ClinicalTrials.gov v2, endpoint: "https://clinicaltrials.gov/api/v2/studies?query.spons={name}&pageSize=50", auth: none, cors: "*"}
    - {name: fda_510k, source: openFDA, endpoint: "https://api.fda.gov/device/510k.json?search=applicant:{name}", auth: none, cors: "*"}
    - {name: fda_drugs, source: openFDA, endpoint: "https://api.fda.gov/drug/drugsfda.json?search=sponsor_name:{name}", auth: none, cors: "*"}
    - {name: fda_enforcement, source: openFDA, endpoint: "https://api.fda.gov/drug/enforcement.json?search=recalling_firm:{name}", auth: none, cors: "*"}
    - {name: nih_grants, source: NIH RePORTER, endpoint: "POST https://api.reporter.nih.gov/v2/projects/search", auth: none, cors: proxy}
    - {name: publications, source: PubMed E-utilities, endpoint: "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&term={affil}[ad]&retmode=json", auth: none, cors: "*"}
    - {name: funding_form_d, source: SEC EDGAR FTS, endpoint: "https://efts.sec.gov/LATEST/search-index?q={name}&forms=D", auth: none, cors: proxy}
    - {name: patents, source: USPTO ODP, endpoint: "https://api.uspto.gov/api/v1/patent/applications/search", auth: free_key, cors: "*"}
  tech_signatures:
    - {tool: Benchling, detect_via: job_posts_or_ctlogs, pattern: "benchling|*.benchling.com"}
    - {tool: Veeva Vault, detect_via: job_posts, pattern: "veeva vault|veeva qms|veeva clinical"}
    - {tool: Medidata, detect_via: job_posts, pattern: "medidata rave"}
    - {tool: MasterControl, detect_via: job_posts, pattern: "mastercontrol"}
    - {tool: LabWare/STARLIMS, detect_via: job_posts, pattern: "labware lims|starlims"}
  compliance: [GxP / 21 CFR Part 11 validation expectations, no off-label promotion, PhRMA Code and Sunshine Act for HCP marketing, confidentiality of trial data, GDPR for EU/UK]

- id: financial_services
  name: Financial Services & Fintech (Banks, Credit Unions, Insurers)
  emoji: "🏦"
  channels: [email, linkedin, core_provider_partner_ecosystems, state_bank_and_cu_leagues, icba_aba_acu_events, money2020_finovate, bank_consultants, peer_references]
  personas: [CEO/President, COO, CIO/CTO, CISO, CFO, Chief Risk Officer, BSA/AML Officer, Chief Compliance Officer, Chief Lending Officer, VP Digital Banking, VP Marketing, VP Claims (insurers)]
  fields:
    - {field: total_assets_usd, good: "250M-10B", bad: "<100M", points_hint: 20}
    - {field: offices, good: "3-50", bad: "1", points_hint: 5}
    - {field: charter_type, good: "matches ICP", bad: "mismatch", points_hint: 5}
    - {field: roa_pct, good: "<0.5 (cost pressure)", bad: "n/a", points_hint: 5}
    - {field: months_since_merger, good: "<24", bad: "none", points_hint: 10}
    - {field: core_provider, good: "matches integration", bad: "unsupported", points_hint: 15}
    - {field: cu_members, good: ">=10000", bad: "<2000", points_hint: 10}
  signals:
    - {name: fdic_institution, source: FDIC BankFind, endpoint: "https://api.fdic.gov/banks/institutions?filters=STALP:{st}&fields=NAME,ASSET,DEP,OFFICES,CERT,WEBADDR", auth: none, cors: "*"}
    - {name: fdic_financials, source: FDIC BankFind, endpoint: "https://api.fdic.gov/banks/financials?filters=CERT:{cert}", auth: none, cors: "*"}
    - {name: fdic_merger_history, source: FDIC BankFind, endpoint: "https://api.fdic.gov/banks/history?filters=CERT:{cert}", auth: none, cors: "*"}
    - {name: ncua_call_report, source: NCUA, endpoint: "https://www.ncua.gov/analysis/credit-union-corporate-call-report-data/quarterly-data", auth: none, cors: proxy}
    - {name: ncua_locator, source: NCUA mapping (undocumented), endpoint: "POST https://mapping.ncua.gov/api/Search/GetSearchLocations", auth: none, cors: proxy}
    - {name: hmda_lending, source: CFPB HMDA Data Browser, endpoint: "https://ffiec.cfpb.gov/v2/data-browser-api/view/aggregations?years={y}&leis={lei}", auth: none, cors: proxy}
    - {name: lei_parent, source: GLEIF, endpoint: "https://api.gleif.org/api/v1/lei-records?filter[entity.legalName]={name}", auth: none, cors: "*"}
    - {name: broker_dealer, source: FINRA BrokerCheck (unofficial), endpoint: "https://api.brokercheck.finra.org/search/firm?query={name}", auth: none, cors: "*"}
    - {name: cfpb_complaints, source: CFPB, endpoint: "https://www.consumerfinance.gov/data-research/consumer-complaints/search/api/v1/?company={name}", auth: none, cors: unverified}
    - {name: sec_filings, source: SEC EDGAR, endpoint: "https://data.sec.gov/submissions/CIK{cik10}.json", auth: none, cors: "*"}
  tech_signatures:
    - {tool: Jack Henry, detect_via: job_posts, pattern: "jack henry|silverlake|symitar|core director|banno"}
    - {tool: Fiserv, detect_via: job_posts, pattern: "fiserv|dna core|premier|signature|precision"}
    - {tool: FIS, detect_via: job_posts, pattern: "fis horizon|fis ibs|systematics"}
    - {tool: Q2, detect_via: html, pattern: "q2ebanking|q2online"}
    - {tool: Alkami, detect_via: html, pattern: "alkami"}
    - {tool: Banno, detect_via: html, pattern: "banno.com"}
  compliance: [Vendor due diligence (Interagency TPRM guidance 2023 / GLBA / SOC 2), TCPA for calls and texts, no customer data requests, no performance guarantees, long board-approval cycles, CAN-SPAM]

- id: construction_real_estate
  name: Construction & Real Estate
  emoji: "🏗️"
  channels: [phone, email, agc_abc_nahb_chapters, trade_shows_world_of_concrete_conexpo_ibs, procore_autodesk_marketplaces, real_estate_assocs_naa_boma_irem_uli, in_person]
  personas: [Owner/President, COO, VP Operations, Project Executive, Project Manager, Estimator/Preconstruction Director, Safety Director, Controller/CFO, Property Manager, Asset Manager, Head of Development, Facilities Director]
  fields:
    - {field: company_type, good: "GC|specialty sub|home builder|developer|property manager matching ICP", bad: "mismatch", points_hint: 10}
    - {field: permits_12m, good: ">=10", bad: "0", points_hint: 15}
    - {field: permit_valuation_12m_usd, good: ">=5000000", bad: "<250000", points_hint: 15}
    - {field: employees, good: "20-500", bad: "<5", points_hint: 10}
    - {field: osha_citations, good: ">=1 (safety sellers)", bad: "0", points_hint: 5}
    - {field: units_under_management, good: ">=500", bad: "<50", points_hint: 10}
  signals:
    - {name: permits_chicago, source: Chicago Socrata, endpoint: "https://data.cityofchicago.org/resource/ydr8-5enu.json", auth: none, cors: "*"}
    - {name: permits_nyc, source: NYC DOB Socrata, endpoint: "https://data.cityofnewyork.us/resource/ipu4-2q9a.json", auth: none, cors: "*"}
    - {name: permit_dataset_discovery, source: Socrata Discovery API, endpoint: "https://api.us.socrata.com/api/catalog/v1?q=building%20permits&only=dataset", auth: none, cors: unverified}
    - {name: census_bps, source: Census Building Permits Survey, endpoint: "https://www2.census.gov/econ/bps/", auth: none, cors: proxy}
    - {name: osha_inspections, source: DOL API, endpoint: "https://apiprod.dol.gov/v4/get/OSHA/inspection/json", auth: free_key, cors: unverified}
    - {name: groundbreaking_news, source: Google News RSS, endpoint: "https://news.google.com/rss/search?q=%22breaks+ground%22+{city}", auth: none, cors: proxy}
  tech_signatures:
    - {tool: Procore, detect_via: job_posts, pattern: "procore"}
    - {tool: Autodesk Construction Cloud, detect_via: job_posts, pattern: "bim 360|autodesk construction cloud|acc build"}
    - {tool: Buildertrend, detect_via: html_or_job_posts, pattern: "buildertrend"}
    - {tool: Viewpoint/Sage CRE, detect_via: job_posts, pattern: "viewpoint vista|spectrum|sage 300 cre"}
    - {tool: AppFolio, detect_via: html, pattern: "appfolio.com"}
    - {tool: Yardi, detect_via: html, pattern: "rentcafe.com|yardi"}
    - {tool: Entrata, detect_via: html, pattern: "entrata.com"}
    - {tool: Buildium, detect_via: html, pattern: "managebuilding.com|buildium"}
  compliance: [TCPA - no cold SMS, Fair Housing language in any drafted property marketing, CAN-SPAM, respect jobsite schedules]

- id: logistics
  name: Logistics, Freight & Supply Chain
  emoji: "🚚"
  channels: [phone, email, linkedin, associations_ata_tia_cscmp_werc_mhi, trade_shows_promat_manifest, tms_and_loadboard_ecosystems, online_groups_reddit_facebook]
  personas: [Owner/President, VP Operations, Director of Transportation, Fleet Manager, Safety/Compliance Director, Head of Brokerage, Warehouse/DC Manager, Supply Chain Director, CFO]
  fields:
    - {field: entity_type, good: "carrier|broker|3PL matching ICP", bad: "mismatch", points_hint: 10}
    - {field: power_units, good: "10-500", bad: "1", points_hint: 20}
    - {field: drivers, good: ">=10", bad: "1", points_hint: 10}
    - {field: authority_age_months, good: "<12 (new entrant)", bad: "n/a", points_hint: 10}
    - {field: oos_rate_vs_national, good: "above (safety sellers)", bad: "n/a", points_hint: 10}
    - {field: hazmat, good: "matches ICP", bad: "mismatch", points_hint: 3}
    - {field: interstate, good: "true", bad: "false", points_hint: 5}
  signals:
    - {name: dot_census, source: DOT Company Census (Socrata), endpoint: "https://data.transportation.gov/resource/az4n-8mr2.json?$where=add_date>'{yyyymmdd}'", auth: none, cors: "*"}
    - {name: carrier_profile, source: FMCSA QCMobile, endpoint: "https://mobile.fmcsa.dot.gov/qc/services/carriers/{dot}?webKey={key}", auth: free_key, cors: "*"}
    - {name: carrier_basics, source: FMCSA QCMobile, endpoint: "https://mobile.fmcsa.dot.gov/qc/services/carriers/{dot}/basics?webKey={key}", auth: free_key, cors: "*"}
    - {name: carrier_authority, source: FMCSA QCMobile, endpoint: "https://mobile.fmcsa.dot.gov/qc/services/carriers/{dot}/authority?webKey={key}", auth: free_key, cors: "*"}
    - {name: safer_snapshot, source: FMCSA SAFER, endpoint: "https://safer.fmcsa.dot.gov/CompanySnapshot.aspx", auth: none, cors: proxy}
    - {name: ocean_oti, source: FMC OTI list, endpoint: "https://www2.fmc.gov/oti/", auth: none, cors: proxy}
    - {name: dc_expansion_news, source: Google News RSS, endpoint: "https://news.google.com/rss/search?q=%22distribution+center%22+{state}", auth: none, cors: proxy}
  tech_signatures:
    - {tool: McLeod, detect_via: job_posts, pattern: "mcleod|loadmaster|powerbroker"}
    - {tool: MercuryGate, detect_via: job_posts, pattern: "mercurygate"}
    - {tool: Samsara, detect_via: job_posts, pattern: "samsara"}
    - {tool: Motive, detect_via: job_posts, pattern: "motive|keeptruckin"}
    - {tool: DAT/Truckstop, detect_via: job_posts, pattern: "dat load board|truckstop"}
    - {tool: Manhattan/Blue Yonder WMS, detect_via: job_posts, pattern: "manhattan wms|blue yonder|jda"}
  compliance: [Owner-operators are often sole proprietors - treat as consumers (TCPA, state privacy), no autodialed calls or texts, FMCSA contact fields are not consent, CAN-SPAM]

- id: retail_ecommerce
  name: Retail & E-commerce (DTC Brands)
  emoji: "🛍️"
  channels: [email, linkedin, shopify_app_store, shopify_partner_agencies, x_ecom_community, dtc_slack_newsletters, events_shoptalk_nrf_etail, integration_marketplaces_klaviyo_recharge]
  personas: [Founder/CEO, Head of E-commerce, VP Growth, Head of Retention/CRM, Director of Operations, CFO, Head of CX, VP Store Operations]
  fields:
    - {field: platform, good: "shopify|shopify_plus|bigcommerce matching ICP", bad: "unknown", points_hint: 15}
    - {field: product_count, good: "20-2000", bad: "<5", points_hint: 10}
    - {field: median_price_usd, good: ">=30", bad: "<10", points_hint: 5}
    - {field: tranco_rank, good: "<1000000", bad: "unranked", points_hint: 10}
    - {field: has_subscriptions, good: "true", bad: "false", points_hint: 5}
    - {field: has_mobile_app, good: "true", bad: "false", points_hint: 3}
    - {field: employees, good: "5-200", bad: "1", points_hint: 10}
  signals:
    - {name: shopify_products, source: Shopify store JSON, endpoint: "https://{domain}/products.json?limit=250", auth: none, cors: proxy}
    - {name: shopify_meta, source: Shopify store JSON, endpoint: "https://{domain}/meta.json", auth: none, cors: proxy}
    - {name: traffic_rank, source: Tranco, endpoint: "https://tranco-list.eu/api/ranks/domain/{domain}", auth: none, cors: "*"}
    - {name: app_launch, source: iTunes Search, endpoint: "https://itunes.apple.com/search?term={brand}&entity=software", auth: none, cors: "*"}
    - {name: site_change, source: Wayback, endpoint: "https://archive.org/wayback/available?url={domain}", auth: none, cors: "*"}
    - {name: brand_news, source: Google News RSS, endpoint: "https://news.google.com/rss/search?q={brand}+(launch+OR+%22now+available%22+OR+raises)", auth: none, cors: proxy}
    - {name: hiring, source: Greenhouse/Lever/Ashby, endpoint: "https://boards-api.greenhouse.io/v1/boards/{token}/jobs", auth: none, cors: "*"}
  tech_signatures:
    - {tool: Shopify, detect_via: html, pattern: "cdn.shopify.com|Shopify.theme"}
    - {tool: Shopify, detect_via: header, pattern: "x-shopid|x-shopify-stage"}
    - {tool: Klaviyo, detect_via: html, pattern: "static.klaviyo.com"}
    - {tool: Attentive, detect_via: html, pattern: "cdn.attn.tv"}
    - {tool: Postscript, detect_via: html, pattern: "postscript.io"}
    - {tool: Recharge, detect_via: html, pattern: "rechargecdn|rechargepayments"}
    - {tool: Gorgias, detect_via: html, pattern: "gorgias.chat"}
    - {tool: Yotpo, detect_via: html, pattern: "yotpo.com"}
    - {tool: Meta Pixel, detect_via: html, pattern: "connect.facebook.net/en_US/fbevents.js"}
    - {tool: BigCommerce, detect_via: html, pattern: "cdn11.bigcommerce.com"}
    - {tool: WooCommerce, detect_via: html, pattern: "wp-content/plugins/woocommerce"}
    - {tool: Salesforce Commerce Cloud, detect_via: html, pattern: "demandware.static"}
  compliance: [CAN-SPAM, TCPA and state mini-TCPA (FL, OK) for any SMS drafts, GDPR/UK for EU brands, rate-limit store JSON and respect robots.txt]

- id: education
  name: Education (K-12 Districts, Universities)
  emoji: "🎓"
  channels: [email, cooperative_purchasing_contracts, resellers, rfps_erate, associations_cosn_iste_aasa_asbo, higher_ed_educause_nacubo, pilots_and_peer_references, linkedin_higher_ed]
  personas: [Superintendent, District CTO/Director of Technology, CFO/Business Manager, Curriculum Director, Special Education Director, University CIO, Provost, VP Enrollment Management, Registrar, Financial Aid Director, Dean, Procurement Director]
  fields:
    - {field: enrollment, good: "2500-50000 (K-12) or >=2000 (higher ed)", bad: "<500", points_hint: 20}
    - {field: locale, good: "matches ICP", bad: "mismatch", points_hint: 5}
    - {field: frl_share, good: ">=40% (Title I funding)", bad: "n/a", points_hint: 5}
    - {field: per_pupil_spend, good: "above state median", bad: "bottom quartile", points_hint: 5}
    - {field: control, good: "public|private nonprofit matching ICP", bad: "for-profit (if excluded)", points_hint: 5}
    - {field: recent_form_470_months, good: "<12", bad: "none", points_hint: 15}
    - {field: months_to_fiscal_year_start, good: "3-6", bad: "<1", points_hint: 5}
  signals:
    - {name: district_directory, source: Urban Ed Data (NCES CCD), endpoint: "https://educationdata.urban.org/api/v1/school-districts/ccd/directory/{year}/?fips={fips}", auth: none, cors: "*"}
    - {name: university_directory, source: Urban Ed Data (IPEDS), endpoint: "https://educationdata.urban.org/api/v1/college-university/ipeds/directory/{year}/?fips={fips}", auth: none, cors: "*"}
    - {name: college_scorecard, source: College Scorecard, endpoint: "https://api.data.gov/ed/collegescorecard/v1/schools?api_key={key}", auth: free_key, cors: "*"}
    - {name: erate_470, source: USAC, endpoint: "https://opendata.usac.org/resource/jt8s-3q52.json", auth: none, cors: "*"}
    - {name: erate_471, source: USAC, endpoint: "https://opendata.usac.org/resource/gifc-3grz.json", auth: none, cors: "*"}
    - {name: erate_commitments, source: USAC, endpoint: "https://opendata.usac.org/resource/jj4v-cm5x.json", auth: none, cors: "*"}
    - {name: research_grants, source: NIH RePORTER, endpoint: "POST https://api.reporter.nih.gov/v2/projects/search", auth: none, cors: proxy}
    - {name: bond_or_leader_news, source: Google News RSS, endpoint: "https://news.google.com/rss/search?q={district}+(bond+OR+superintendent)", auth: none, cors: proxy}
  tech_signatures:
    - {tool: Canvas, detect_via: html, pattern: "instructure.com"}
    - {tool: Schoology, detect_via: html, pattern: "schoology.com"}
    - {tool: PowerSchool, detect_via: html, pattern: "powerschool.com"}
    - {tool: Infinite Campus, detect_via: html, pattern: "infinitecampus.org|campus.{district}"}
    - {tool: ClassLink, detect_via: html, pattern: "launchpad.classlink.com"}
    - {tool: Clever, detect_via: html, pattern: "clever.com/in/"}
    - {tool: Ellucian Banner, detect_via: job_posts, pattern: "banner|ellucian"}
    - {tool: Google Workspace for Education, detect_via: dns_mx, pattern: "aspmx.l.google.com"}
  compliance: [FERPA and COPPA - never request student data, state student-privacy DPAs (SDPC), E-Rate competitive bidding rules - do not help write a 470 you will bid on, RFP cone of silence, gift restrictions, communications may be FOIA-able]

- id: energy_utilities
  name: Energy & Utilities (incl. Solar/Renewables)
  emoji: "⚡"
  channels: [email, linkedin, associations_appa_nreca_eei_awwa, statewide_coop_associations, conferences_re_plus_dtech_intersolar, seia_acp, distributors_for_installers, vendor_qualification]
  personas: [CEO/GM (co-op), VP Operations, Director of Grid Modernization, CIO, CISO/OT Security, VP Customer Service, Engineering Manager, Procurement, Solar Installer Owner, VP Development, O&M Director, Project Manager]
  fields:
    - {field: ownership, good: "Cooperative|Investor Owned", bad: "Municipal (public sector, out of scope)", points_hint: 10}
    - {field: customers, good: "10000-1000000", bad: "<2000", points_hint: 15}
    - {field: renewable_share, good: "matches ICP", bad: "n/a", points_hint: 5}
    - {field: queued_mw, good: ">=50", bad: "0", points_hint: 10}
    - {field: solar_permits_quarter, good: ">=20 (installers)", bad: "<3", points_hint: 15}
    - {field: nabcep_certified, good: "true", bad: "false", points_hint: 3}
  signals:
    - {name: eia_retail_sales, source: EIA API v2, endpoint: "https://api.eia.gov/v2/electricity/retail-sales/data/?api_key={key}", auth: free_key, cors: "*"}
    - {name: eia_generators, source: EIA API v2, endpoint: "https://api.eia.gov/v2/electricity/operating-generator-capacity/data/?api_key={key}", auth: free_key, cors: "*"}
    - {name: utility_rates, source: NLR (ex-NREL), endpoint: "https://developer.nlr.gov/api/utility_rates/v3.json?api_key={key}&lat={lat}&lon={lon}", auth: free_key, cors: "*"}
    - {name: interconnection_queue, source: LBNL Queued Up / ISO queue files, endpoint: "https://emp.lbl.gov/queues", auth: none, cors: proxy}
    - {name: ferc_filings, source: FERC eLibrary, endpoint: "https://elibrary.ferc.gov/", auth: none, cors: proxy}
    - {name: federal_rules, source: Federal Register, endpoint: "https://www.federalregister.gov/api/v1/documents.json?conditions[agencies][]=energy-department", auth: none, cors: "*"}
    - {name: solar_permits, source: city Socrata permits, endpoint: "https://data.cityofchicago.org/resource/ydr8-5enu.json?$q=solar", auth: none, cors: "*"}
    - {name: plant_compliance, source: EPA ECHO, endpoint: "https://echodata.epa.gov/echo/echo_rest_services.get_facilities?output=JSON&p_ncs=2211", auth: none, cors: echo}
  tech_signatures:
    - {tool: NISC (co-op CIS), detect_via: html, pattern: "smarthub.coop"}
    - {tool: Oracle CC&B, detect_via: job_posts, pattern: "cc&b|customer care and billing"}
    - {tool: SAP IS-U, detect_via: job_posts, pattern: "is-u|sap utilities"}
    - {tool: Itron, detect_via: job_posts, pattern: "itron"}
    - {tool: Esri GIS, detect_via: job_posts, pattern: "arcgis|esri"}
    - {tool: Aurora Solar, detect_via: job_posts, pattern: "aurora solar"}
    - {tool: Enphase/SolarEdge, detect_via: html_or_job_posts, pattern: "enphase|solaredge"}
  compliance: [NERC CIP security review for OT vendors, no grid topology requests, rate-regulated long cycles, co-op member-owned relationship norms, TCPA/FTC rules for any homeowner outreach drafts]

- id: professional_services
  name: Agencies & Professional Services (Marketing, Law, Accounting)
  emoji: "💼"
  channels: [email, linkedin, partner_programs_hubspot_shopify_klaviyo, agency_communities_slack_facebook_reddit, bar_associations_ilta_legalweek, cpa_societies_aicpa_engage, app_marketplaces_clio_quickbooks_xero, referrals]
  personas: [Agency Founder/CEO, Managing Director, Head of Ops, Head of Client Services, Managing Partner, COO/Firm Administrator, IT Director, Knowledge Management Lead, Marketing Director, Tax/Audit Partner]
  fields:
    - {field: professionals, good: "10-250", bad: "1-2", points_hint: 15}
    - {field: offices, good: ">=2", bad: "1", points_hint: 5}
    - {field: practice_or_service_fit, good: "matches ICP", bad: "mismatch", points_hint: 15}
    - {field: partner_tier_listed, good: "gold|platinum|elite", bad: "none", points_hint: 5}
    - {field: pe_backed, good: "true", bad: "false", points_hint: 5}
    - {field: open_roles, good: ">=3", bad: "0", points_hint: 10}
  signals:
    - {name: hiring, source: Greenhouse/Lever/Ashby/Workable, endpoint: "https://boards-api.greenhouse.io/v1/boards/{token}/jobs", auth: none, cors: "*"}
    - {name: merger_or_office_news, source: Google News RSS, endpoint: "https://news.google.com/rss/search?q={firm}+(merger+OR+%22new+office%22)", auth: none, cors: proxy}
    - {name: uk_company, source: UK Companies House, endpoint: "https://api.company-information.service.gov.uk/search/companies?q={name}", auth: free_key, cors: "*"}
    - {name: site_change, source: Wayback CDX, endpoint: "https://web.archive.org/cdx/search/cdx?url={domain}&output=json", auth: none, cors: proxy}
    - {name: pe_rollup_form_d, source: SEC EDGAR FTS, endpoint: "https://efts.sec.gov/LATEST/search-index?q={name}&forms=D", auth: none, cors: proxy}
  tech_signatures:
    - {tool: Clio, detect_via: html, pattern: "app.clio.com|clio.com/"}
    - {tool: MyCase, detect_via: html, pattern: "mycase.com"}
    - {tool: NetDocuments/iManage, detect_via: job_posts, pattern: "netdocuments|imanage"}
    - {tool: TaxDome, detect_via: html, pattern: "taxdome.com"}
    - {tool: Canopy, detect_via: html, pattern: "canopytax.com"}
    - {tool: CCH Axcess, detect_via: job_posts, pattern: "cch axcess|prosystem fx"}
    - {tool: HubSpot partner, detect_via: html, pattern: "hubspot.*partner|js.hs-scripts.com"}
    - {tool: Webflow, detect_via: html, pattern: "website-files.com|data-wf-site"}
  compliance: [Law - client confidentiality (ABA Rule 1.6), never ask about matters, Accounting - AICPA independence, FTC Safeguards Rule / IRS Pub 4557, avoid Jan-Apr 15 busy season, GDPR for EU agencies, CAN-SPAM]

- id: hospitality
  name: Hospitality & Restaurants
  emoji: "🍽️"
  channels: [in_person, phone_off_peak_2_4pm, instagram_dm, email_multi_unit, state_restaurant_and_lodging_associations, shows_nra_hitec_murtec, pos_marketplaces_toast_square, food_distributors]
  personas: [Owner/Operator, General Manager, Executive Chef, Director of Operations, Franchisee, Hotel GM, Director of Sales, Revenue Manager, Controller, IT Director]
  fields:
    - {field: concept, good: "matches ICP", bad: "mismatch", points_hint: 5}
    - {field: locations, good: "3-50", bad: "1 (unless SMB product)", points_hint: 15}
    - {field: days_since_or_until_opening, good: "-90..+90", bad: ">730", points_hint: 15}
    - {field: liquor_license_type, good: "full on-premises", bad: "none", points_hint: 5}
    - {field: inspection_critical_violations, good: ">=1 (ops/training sellers)", bad: "n/a", points_hint: 5}
    - {field: franchise, good: "independent or franchisor HQ", bad: "franchisee locked to mandated vendors", points_hint: 5}
    - {field: rooms_or_seats, good: ">=80", bad: "<20", points_hint: 5}
  signals:
    - {name: liquor_license_ny, source: NY SLA (Socrata), endpoint: "https://data.ny.gov/resource/9s3h-dpkz.json", auth: none, cors: "*"}
    - {name: inspections_nyc, source: NYC DOHMH (Socrata), endpoint: "https://data.cityofnewyork.us/resource/43nn-pn8j.json", auth: none, cors: "*"}
    - {name: buildout_permits, source: city Socrata permits, endpoint: "https://data.cityofnewyork.us/resource/ipu4-2q9a.json", auth: none, cors: "*"}
    - {name: business_licenses_chicago, source: Chicago Socrata, endpoint: "https://data.cityofchicago.org/resource/r5kz-chrr.json", auth: none, cors: unverified}
    - {name: opening_news, source: Google News RSS, endpoint: "https://news.google.com/rss/search?q=%22now+open%22+restaurant+{city}", auth: none, cors: proxy}
    - {name: hiring, source: job boards, endpoint: "https://api.smartrecruiters.com/v1/companies/{id}/postings", auth: none, cors: "*"}
  tech_signatures:
    - {tool: Toast, detect_via: html, pattern: "toasttab.com"}
    - {tool: Square, detect_via: html, pattern: "squareup.com|square.site"}
    - {tool: Clover, detect_via: html, pattern: "clover.com"}
    - {tool: OpenTable, detect_via: html, pattern: "opentable.com"}
    - {tool: Resy, detect_via: html, pattern: "resy.com"}
    - {tool: Tock, detect_via: html, pattern: "exploretock.com"}
    - {tool: SevenRooms, detect_via: html, pattern: "sevenrooms.com"}
    - {tool: Olo/ChowNow, detect_via: html, pattern: "olo.com|chownow.com"}
    - {tool: SynXis, detect_via: html, pattern: "be.synxis.com"}
    - {tool: Cloudbeds, detect_via: html, pattern: "cloudbeds.com"}
  compliance: [TCPA - owner cells are personal, no automated texts, never call during service, franchise mandated-vendor rules, CAN-SPAM]

- id: nonprofits
  name: Nonprofits
  emoji: "🤝"
  channels: [email, peer_referrals, state_nonprofit_associations, afp_nten_events, techsoup_discount_programs, funders_capacity_building, linkedin]
  personas: [Executive Director/CEO, COO, Development Director, Chief Development Officer, Finance Director/CFO, Program Director, Communications Director, Volunteer Coordinator, IT Manager]
  fields:
    - {field: total_revenue_usd, good: "1000000-50000000", bad: "<250000", points_hint: 20}
    - {field: revenue_growth_3y_pct, good: ">=15", bad: "<-10", points_hint: 10}
    - {field: ntee_major, good: "matches ICP", bad: "mismatch", points_hint: 10}
    - {field: subsection, good: "501(c)(3)", bad: "other (if excluded)", points_hint: 5}
    - {field: employees, good: "10-500", bad: "0", points_hint: 10}
    - {field: contributions_share, good: ">=50% (fundraising tools)", bad: "<10%", points_hint: 5}
    - {field: years_since_ruling, good: ">=3", bad: "<1", points_hint: 3}
  signals:
    - {name: propublica_search, source: ProPublica Nonprofit Explorer, endpoint: "https://projects.propublica.org/nonprofits/api/v2/search.json?q={q}&state[id]={st}&ntee[id]={n}", auth: none, cors: proxy}
    - {name: propublica_org, source: ProPublica Nonprofit Explorer, endpoint: "https://projects.propublica.org/nonprofits/api/v2/organizations/{ein}.json", auth: none, cors: proxy}
    - {name: irs_bmf, source: IRS EO BMF, endpoint: "https://www.irs.gov/pub/irs-soi/eo_{st}.csv", auth: none, cors: proxy}
    - {name: irs_990_efile, source: IRS Form 990 downloads, endpoint: "https://www.irs.gov/charities-non-profits/form-990-series-downloads", auth: none, cors: proxy}
    - {name: campaign_or_ed_news, source: Google News RSS, endpoint: "https://news.google.com/rss/search?q={org}+(%22capital+campaign%22+OR+%22executive+director%22)", auth: none, cors: proxy}
  tech_signatures:
    - {tool: Salesforce Nonprofit Cloud, detect_via: dns_txt_spf, pattern: "_spf.salesforce.com"}
    - {tool: Blackbaud, detect_via: html, pattern: "blackbaud|bbox"}
    - {tool: Bloomerang, detect_via: html, pattern: "bloomerang"}
    - {tool: Donorbox, detect_via: html, pattern: "donorbox.org"}
    - {tool: Givebutter, detect_via: html, pattern: "givebutter.com"}
    - {tool: Classy, detect_via: html, pattern: "classy.org"}
    - {tool: Neon CRM, detect_via: html, pattern: "neoncrm.com"}
    - {tool: DonorPerfect, detect_via: html, pattern: "donorperfect"}
    - {tool: Fundraise Up, detect_via: html, pattern: "fundraiseup.com"}
    - {tool: Give Lively, detect_via: html, pattern: "givelively.org"}
  compliance: [Mission-first tone and transparent nonprofit pricing, board approval norms, do not cite staff salaries from 990s in outreach, donor data sensitivity, CAN-SPAM]

- id: cross_industry
  name: Cross-industry sources
  emoji: "🌐"
  signals:
    - {name: wikidata, source: Wikidata SPARQL, endpoint: "https://query.wikidata.org/sparql?query={sparql}&format=json", auth: none, cors: "*"}
    - {name: gleif, source: GLEIF, endpoint: "https://api.gleif.org/api/v1/lei-records?filter[entity.legalName]={name}", auth: none, cors: "*"}
    - {name: opencorporates, source: OpenCorporates, endpoint: "https://api.opencorporates.com/v0.4/companies/search?q={name}", auth: token_required_not_self_serve, cors: none}
    - {name: uk_companies_house, source: Companies House, endpoint: "https://api.company-information.service.gov.uk/search/companies?q={name}", auth: free_key, cors: "*"}
    - {name: common_crawl_index, source: Common Crawl, endpoint: "https://index.commoncrawl.org/collinfo.json", auth: none, cors: "*"}
    - {name: github_org, source: GitHub, endpoint: "https://api.github.com/orgs/{org}", auth: none_or_free_pat, cors: "*"}
    - {name: hn_search, source: HN Algolia, endpoint: "https://hn.algolia.com/api/v1/search?query={q}", auth: none, cors: echo}
    - {name: ct_logs, source: crt.sh, endpoint: "https://crt.sh/?q=%25.{domain}&output=json", auth: none, cors: proxy}
    - {name: doh_google, source: Google DoH, endpoint: "https://dns.google/resolve?name={domain}&type={TXT|MX|CNAME}", auth: none, cors: "*"}
    - {name: doh_cloudflare, source: Cloudflare DoH, endpoint: "https://cloudflare-dns.com/dns-query?name={domain}&type=TXT (Accept: application/dns-json)", auth: none, cors: "*"}
    - {name: rdap, source: RDAP, endpoint: "https://rdap.org/domain/{domain}", auth: none, cors: "*"}
    - {name: wayback, source: Internet Archive, endpoint: "https://archive.org/wayback/available?url={domain}", auth: none, cors: "*"}
    - {name: tranco, source: Tranco, endpoint: "https://tranco-list.eu/api/ranks/domain/{domain}", auth: none, cors: "*"}
    - {name: greenhouse, source: Greenhouse, endpoint: "https://boards-api.greenhouse.io/v1/boards/{token}/jobs", auth: none, cors: "*"}
    - {name: lever, source: Lever, endpoint: "https://api.lever.co/v0/postings/{company}?mode=json", auth: none, cors: "*"}
    - {name: ashby, source: Ashby, endpoint: "https://api.ashbyhq.com/posting-api/job-board/{name}", auth: none, cors: "*"}
    - {name: workable, source: Workable, endpoint: "https://apply.workable.com/api/v1/widget/accounts/{subdomain}", auth: none, cors: "*"}
    - {name: smartrecruiters, source: SmartRecruiters, endpoint: "https://api.smartrecruiters.com/v1/companies/{id}/postings", auth: none, cors: "*"}
    - {name: recruitee, source: Recruitee, endpoint: "https://{company}.recruitee.com/api/offers/", auth: none, cors: echo}
    - {name: google_news, source: Google News RSS, endpoint: "https://news.google.com/rss/search?q={q}+when:7d&hl=en-US&gl=US&ceid=US:en", auth: none, cors: proxy}
    - {name: federal_register, source: Federal Register, endpoint: "https://www.federalregister.gov/api/v1/documents.json?conditions[term]={q}", auth: none, cors: "*"}
    - {name: census_cbp, source: Census Data API, endpoint: "https://api.census.gov/data/2022/cbp?get=ESTAB,EMP&for=county:*&NAICS2017={naics}&key={key}", auth: free_key, cors: "*"}
    - {name: sec_submissions, source: SEC EDGAR, endpoint: "https://data.sec.gov/submissions/CIK{cik10}.json", auth: none, cors: "*"}
  compliance: [CAN-SPAM (address + opt-out, honor within 10 business days), TCPA and state mini-TCPAs for calls/texts, GDPR legitimate interest + Art.14 notice, UK PECR, Germany UWG s7, CASL, store source + fetch date per data point]
```

---

## Sources

- **Healthcare:**
  - CMS NPPES API docs: https://npiregistry.cms.hhs.gov/api-page
  - CMS Provider Data Catalog: https://data.cms.gov/provider-data/
  - data.cms.gov API: https://data.cms.gov/api-docs
  - ONC CHPL API: https://chpl.healthit.gov/#/resources/chpl-api
- **Financial services:**
  - FDIC BankFind API: https://api.fdic.gov/banks/docs/ (base host changed from banks.data.fdic.gov, which now returns 301)
  - NCUA call report data: https://www.ncua.gov/analysis/credit-union-corporate-call-report-data
  - HMDA Data Browser API: https://ffiec.cfpb.gov/documentation/api/data-browser/
  - GLEIF API: https://www.gleif.org/en/lei-data/gleif-api
- **Life sciences:**
  - ClinicalTrials.gov API v2: https://clinicaltrials.gov/data-api/api
  - openFDA: https://open.fda.gov/apis/
  - NIH RePORTER API: https://api.reporter.nih.gov/
  - E-utilities: https://www.ncbi.nlm.nih.gov/books/NBK25501/
- **SEC EDGAR:**
  - APIs: https://www.sec.gov/search-filings/edgar-application-programming-interfaces
  - Fair access: https://www.sec.gov/os/accessing-edgar-data
- **USPTO:**
  - PatentsView migration to ODP (2026-03-20): https://www.uspto.gov/subscription-center/2026/patentsview-migrating-uspto-open-data-portal-march-20
  - ODP: https://data.uspto.gov/
- **Logistics:**
  - FMCSA QCMobile API: https://mobile.fmcsa.dot.gov/QCDevsite/docs/qcApi
  - DOT Company Census File: https://data.transportation.gov/Trucking-and-Motorcoaches/Company-Census-File/az4n-8mr2
- **Education:**
  - Urban Institute Education Data API: https://educationdata.urban.org/documentation/
  - College Scorecard API: https://collegescorecard.ed.gov/data/api-documentation/
  - USAC Open Data: https://opendata.usac.org/
- **Energy:**
  - EIA API v2: https://www.eia.gov/opendata/
  - NLR developer domain transition (nrel.gov retired 2026-05-29): https://developer.nlr.gov/docs/nlr-domain-transition/
  - DOE rename notice: https://www.energy.gov/eere/articles/energy-department-renames-nrel-national-lab-rockies
- **Census Data API:**
  - Key requirement (2026): https://www.census.gov/data/developers/guidance/api-user-guide.API_Key.html
  - Key request video: https://www.census.gov/library/video/2026/adrm/requesting-a-census-data-api-key.html
- **Telecom:**
  - PeeringDB API: https://www.peeringdb.com/apidocs/
  - PeeringDB AUP: https://www.peeringdb.com/aup
  - RIPEstat Data API: https://stat.ripe.net/docs/02.data-api/
- **Nonprofits:**
  - ProPublica Nonprofit Explorer API: https://projects.propublica.org/nonprofits/api
  - IRS EO BMF: https://www.irs.gov/charities-non-profits/exempt-organizations-business-master-file-extract-eo-bmf
- **Other agencies:**
  - EPA ECHO web services: https://echo.epa.gov/tools/web-services
  - DOL API: https://dataportal.dol.gov/
  - Federal Register API: https://www.federalregister.gov/developers/documentation/api/v1
- **Open-data portals:**
  - Socrata SODA and Discovery API: https://dev.socrata.com/
  - NYC Restaurant Inspections: https://data.cityofnewyork.us/Health/DOHMH-New-York-City-Restaurant-Inspection-Results/43nn-pn8j
  - NY SLA licenses: https://data.ny.gov/Economic-Development/Current-Liquor-Authority-Active-Licenses/9s3h-dpkz
- **Job boards:**
  - Greenhouse Job Board API: https://developers.greenhouse.io/job-board.html
  - Lever Postings API: https://github.com/lever/postings-api
  - Ashby: https://developers.ashbyhq.com/docs/public-job-posting-api
  - SmartRecruiters Posting API: https://developers.smartrecruiters.com/docs/posting-api
- **Cross-industry:**
  - Wikidata Query Service: https://www.wikidata.org/wiki/Wikidata:SPARQL_query_service
  - OpenCorporates API: https://api.opencorporates.com/
  - Common Crawl index: https://index.commoncrawl.org/
  - DoH JSON (Google): https://developers.google.com/speed/public-dns/docs/doh/json
  - DoH JSON (Cloudflare): https://developers.cloudflare.com/1.1.1.1/encryption/dns-over-https/make-api-requests/dns-json/
  - Product Hunt API: https://api.producthunt.com/v2/docs
  - iTunes Search API: https://performance-partners.apple.com/search-api
- **Compliance:**
  - CAN-SPAM guide: https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business
  - E-Rate competitive bidding: https://www.usac.org/e-rate/applicant-process/competitive-bidding/
