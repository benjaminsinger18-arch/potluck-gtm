// Setup hints per pack: grey example text in the Onboarding form.
// Drafted per pack by a free Gemini swarm (gemini-3.5-flash-lite) on 2026-12-16, then checked by hand.
export interface SetupHints { company: string; product: string; valueProp: string; pain: string; buyer: string; size: string; triggers: string; user: string; regions: string; disqualifiers: string }

export const DEFAULT_HINTS: SetupHints = {"company": "Acme Inc.", "product": "Acme Flow", "valueProp": "closes month-end in 3 days, not 10", "pain": "Finance teams buried in spreadsheets at close", "buyer": "VP Finance, Controller", "size": "50–1000 people", "triggers": "New CFO, switching ERP, hiring a controller", "user": "Accountants, FP&A", "regions": "US, Canada", "disqualifiers": "Under 10 people, agencies"};

const HINTS: Record<string, SetupHints> = {
  "college-club": {
    "company": "State Data Society",
    "product": "Career Night",
    "valueProp": "puts sponsors in front of 400 CS students",
    "pain": "hard to reach strong local junior talent",
    "buyer": "Campus Recruiter, Engineering Manager",
    "size": "200–5000 employees",
    "triggers": "opening office, launching interns, hiring juniors",
    "user": "Club President, Sponsorship Director",
    "regions": "Boston metro",
    "disqualifiers": "fully remote, zero local office"
  },
  "construction": {
    "company": "BuildCore Tech",
    "product": "SitePermit Pro",
    "valueProp": "cuts permit wait time by 50 percent",
    "pain": "delayed permits stall active job sites and cost money",
    "buyer": "Project Executive, VP of Construction",
    "size": "20-500 employees",
    "triggers": "filed 10 permits, hiring project managers, opened branch",
    "user": "Estimator, Project Manager",
    "regions": "US, Canada",
    "disqualifiers": "residential handymen, sole proprietors"
  },
  "education": {
    "company": "Apex EdTech",
    "product": "CampusSync",
    "valueProp": "tracks Title I funds in 3 clicks",
    "pain": "manual grant tracking causes missed funding deadlines",
    "buyer": "Superintendent, Chief Financial Officer",
    "size": "2,500 to 50,000 students",
    "triggers": "fiscal year planning, filing Form 470, audit prep",
    "user": "Grant Manager, District Accountant",
    "regions": "US, Canada",
    "disqualifiers": "for-profit schools, under 500 students"
  },
  "energy": {
    "company": "VoltFlow Systems",
    "product": "GridFlow",
    "valueProp": "cuts interconnection wait times by 50%",
    "pain": "slow solar permit approvals delay project deployment",
    "buyer": "VP of Operations, Director of Engineering",
    "size": "10,000–500,000 customers",
    "triggers": "hiring engineers, expanding territory, upgrading software",
    "user": "grid operators, project managers",
    "regions": "US, Canada",
    "disqualifiers": "residential only, fossil fuel plants"
  },
  "financial-services": {
    "company": "Vellum Financial",
    "product": "LoanFlow",
    "valueProp": "automates loan underwriting in 4 minutes, not days",
    "pain": "manual underwriting slows down loan approvals",
    "buyer": "Chief Risk Officer, VP of Lending",
    "size": "5–50 branches",
    "triggers": "merging operations, upgrading core system, high loan demand",
    "user": "Loan Officer, Underwriter",
    "regions": "US, Canada",
    "disqualifiers": "credit unions under $10M assets, digital-only banks"
  },
  "generic-b2b": {
    "company": "Apex Software",
    "product": "SyncPipeline",
    "valueProp": "syncs CRM data to warehouse in 5 minutes",
    "pain": "sales teams lose track of deals in spreadsheets",
    "buyer": "VP of Sales, Head of Revenue",
    "size": "50-500 employees",
    "triggers": "migrating CRM, hiring sales ops, raising Series A",
    "user": "Sales Operations Manager, RevOps Analyst",
    "regions": "US, Canada",
    "disqualifiers": "solo founders, agencies"
  },
  "healthcare": {
    "company": "Apex Health",
    "product": "CareSync",
    "valueProp": "cuts claim denials by 35 percent",
    "pain": "manual billing errors cause revenue delays",
    "buyer": "Chief Financial Officer, Revenue VP",
    "size": "150-400 beds",
    "triggers": "switching EHR, hiring staff, expanding clinics",
    "user": "revenue manager, medical biller",
    "regions": "US, Canada",
    "disqualifiers": "government hospitals, small clinics"
  },
  "hospitality": {
    "company": "GuestFlow Solutions",
    "product": "TableSync",
    "valueProp": "fills open kitchen shifts in under 24 hours",
    "pain": "losing weekend revenue due to chronic staff shortages",
    "buyer": "General Manager, Food and Beverage Director",
    "size": "5 to 40 locations",
    "triggers": "opening new location, hiring staff, expanding dining",
    "user": "Operations Manager, Shift Supervisor",
    "regions": "Austin, Chicago",
    "disqualifiers": "single food truck, ghost kitchen"
  },
  "infra-network": {
    "company": "NexaCore Systems",
    "product": "FiberRoute OS",
    "valueProp": "adds 100G ports in 4 hours, not weeks",
    "pain": "facing congestion and slow peering upgrades",
    "buyer": "Network Architect, VP of Infrastructure",
    "size": "5-50 data centers",
    "triggers": "adding 400G ports, expanding footprint, upgrading routers",
    "user": "Network Engineer, Peering Manager",
    "regions": "US, Western Europe",
    "disqualifiers": "hobbyist networks, enterprise IT"
  },
  "life-sciences": {
    "company": "BioSync Labs",
    "product": "TrialFlow",
    "valueProp": "fills clinical trials 30 days faster",
    "pain": "slow patient recruitment delays phase 2 trial timelines",
    "buyer": "VP of Clinical Operations, Head of R&D",
    "size": "20-500 employees",
    "triggers": "starting phase 2 trial, raising funds, hiring clinical staff",
    "user": "Clinical Trial Manager, Research Coordinator",
    "regions": "US, Canada",
    "disqualifiers": "academic labs, medical device makers"
  },
  "logistics": {
    "company": "Apex Fleet Solutions",
    "product": "RouteSync",
    "valueProp": "cuts empty miles by 22 percent",
    "pain": "drivers wasting hours on manual load boards",
    "buyer": "Fleet Manager, Dispatch Director",
    "size": "20–200 trucks",
    "triggers": "buying new trucks, hiring dispatchers, expanding lanes",
    "user": "Fleet Dispatcher, Logistics Coordinator",
    "regions": "US, Canada",
    "disqualifiers": "private fleets, single owner operators"
  },
  "manufacturing": {
    "company": "Apex Industrial Systems",
    "product": "ForgeSync",
    "valueProp": "cuts unplanned downtime by 40%",
    "pain": "unexpected machine failures stall output",
    "buyer": "Plant Manager, VP of Operations",
    "size": "100–500 employees",
    "triggers": "new plant, hiring engineers, recent safety citation",
    "user": "Plant Engineer, EHS Director",
    "regions": "US, Canada",
    "disqualifiers": "single shop floor, uncertified facilities"
  },
  "nonprofit-partners": {
    "company": "Oak Creek Foundation",
    "product": "Community Food Fund",
    "valueProp": "feeds 300 hungry families every week",
    "pain": "few local causes their staff can rally behind",
    "buyer": "CSR Director, Community Relations Manager",
    "size": "200-5000 employees",
    "triggers": "new giving budget, local office opening, volunteer day",
    "user": "Development Director, Executive Director",
    "regions": "Chicago, Austin",
    "disqualifiers": "under 50 employees, zero local footprint"
  },
  "nonprofits": {
    "company": "GrantFlow",
    "product": "FundraisePro",
    "valueProp": "grows recurring donations by 35% in 90 days",
    "pain": "tracking donors manually across fragmented spreadsheets",
    "buyer": "Executive Director, Development Director",
    "size": "10–500 employees",
    "triggers": "new grant awarded, annual gala planned, director hired",
    "user": "Development Officer, Donor Relations Manager",
    "regions": "US, Canada",
    "disqualifiers": "political campaigns, for-profit businesses"
  },
  "professional-services": {
    "company": "Summit Advisory",
    "product": "ClientPulse",
    "valueProp": "cuts client onboarding time by 50 percent",
    "pain": "projects run over budget before partners notice",
    "buyer": "Managing Partner, COO",
    "size": "10 to 250 professionals",
    "triggers": "opening new office, hiring partner, PE backing",
    "user": "Project Manager, Operations Director",
    "regions": "US, UK",
    "disqualifiers": "solo practitioners, freelancers"
  },
  "public-sector": {
    "company": "County Workforce Development",
    "product": "SkillUp Employer Grant",
    "valueProp": "funds training for 20 new hires",
    "pain": "finding qualified local talent is costly and difficult",
    "buyer": "HR Director, VP of Operations",
    "size": "50-1000 employees",
    "triggers": "expanding facility, hiring 10 staff, opening branch",
    "user": "Program Manager, Workforce Coordinator",
    "regions": "King County, Washington",
    "disqualifiers": "retail shops, remote freelancers"
  },
  "retail-ecommerce": {
    "company": "CartFlow Inc.",
    "product": "StoreBoost",
    "valueProp": "lifts checkout conversion 22% in weeks",
    "pain": "losing sales due to slow mobile checkouts",
    "buyer": "Head of E-commerce, Growth Director",
    "size": "10–200 employees",
    "triggers": "new product line, Shopify switch, bigger ad budget",
    "user": "Store Manager, Marketing Specialist",
    "regions": "US, Canada",
    "disqualifiers": "enterprise brands, brick and mortar stores"
  },
  "saas": {
    "company": "StackForge",
    "product": "TestPulse",
    "valueProp": "cuts test run time to 3 minutes",
    "pain": "slow test suites delay daily code releases",
    "buyer": "VP of Engineering, CTO",
    "size": "50 to 1000 employees",
    "triggers": "slow builds, hiring developers, migrating to cloud",
    "user": "Software Engineer, DevOps Lead",
    "regions": "US, Canada",
    "disqualifiers": "nontechnical agencies, solo developers"
  },
  "small-business": {
    "company": "Bright Clean Co.",
    "product": "Office cleaning",
    "valueProp": "keeps offices spotless for $400 a month",
    "pain": "cleaners who skip visits and miss spots",
    "buyer": "Office Manager, Owner",
    "size": "5-50 employees",
    "triggers": "new office lease, permit filed, recently opened",
    "user": "Office Manager, Facilities Lead",
    "regions": "Austin, TX",
    "disqualifiers": "national chains, online-only brands"
  }
};

/** Example answers that fit the picked pack; falls back to the generic set. */
export const hintsFor = (packId: string): SetupHints => HINTS[packId] ?? DEFAULT_HINTS;
