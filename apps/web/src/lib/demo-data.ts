// Demo companies per pack, so any field you pick shows groups A, B and C right away.
// Fictional names on reserved .example domains. Drafted by a free Gemini swarm (gemini-3.5-flash-lite) on 2026-12-16,
// then scored with the real ranking (3 A, 4 B, 5 C per pack) and hand-tuned where needed.
// The generic B2B pack keeps the hand-made set in workspace.ts.
import type { Account } from "@potluck/core";

type DemoRow = Pick<Account, "name" | "domain" | "fields" | "lists">;

export const PACK_DEMOS: Record<string, DemoRow[]> = {
 "saas": [
  {
   "name": "DevStack Systems",
   "domain": "devstack.example",
   "fields": {
    "github_repos": 25,
    "github_stars": 2500,
    "employees": 150,
    "industry": "software",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "Senior Backend Engineer"
    ],
    "mentions": [
     "TechCrunch coverage"
    ],
    "tech": [
     "google workspace",
     "hubspot",
     "atlassian"
    ]
   }
  },
  {
   "name": "CloudFlow Tech",
   "domain": "cloudflow.example",
   "fields": {
    "github_repos": 12,
    "github_stars": 1200,
    "employees": 85,
    "industry": "cloud",
    "country": "ca"
   },
   "lists": {
    "jobs": [
     "Platform Architect"
    ],
    "mentions": [
     "Hacker News frontpage"
    ],
    "tech": [
     "google workspace",
     "atlassian"
    ]
   }
  },
  {
   "name": "GitScale Software",
   "domain": "gitscale.example",
   "fields": {
    "github_repos": 15,
    "github_stars": 800,
    "employees": 45,
    "industry": "dev tools",
    "country": "uk"
   },
   "lists": {
    "jobs": [
     "DevOps Specialist"
    ],
    "mentions": [
     "Product Hunt launch"
    ],
    "tech": [
     "hubspot"
    ]
   }
  },
  {
   "name": "BuildSync Inc",
   "domain": "buildsync.example",
   "fields": {
    "github_repos": 5,
    "github_stars": 0,
    "employees": 15,
    "industry": "dev tools",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "SRE Engineer"
    ],
    "mentions": [],
    "tech": [
     "atlassian",
     "google workspace"
    ]
   }
  },
  {
   "name": "DataForge Analytics",
   "domain": "dataforge.example",
   "fields": {
    "github_repos": 12,
    "github_stars": 1500,
    "employees": 50,
    "industry": "data",
    "country": "de"
   },
   "lists": {
    "jobs": [],
    "mentions": [],
    "tech": [
     "hubspot"
    ]
   }
  },
  {
   "name": "ApiRoute Solutions",
   "domain": "apiroute.example",
   "fields": {
    "github_repos": 2,
    "github_stars": 0,
    "employees": 40,
    "industry": "api",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "Developer Advocate"
    ],
    "mentions": [],
    "tech": [
     "hubspot"
    ]
   }
  },
  {
   "name": "TestRig Labs",
   "domain": "testrig.example",
   "fields": {
    "github_repos": 14,
    "github_stars": 1100,
    "employees": 10,
    "industry": "testing",
    "country": "fr"
   },
   "lists": {
    "jobs": [],
    "mentions": [
     "Blog mention"
    ],
    "tech": []
   }
  },
  {
   "name": "WebCraft Studio",
   "domain": "webcraft.example",
   "fields": {
    "github_repos": 3,
    "github_stars": 10,
    "employees": 10,
    "industry": "web",
    "country": "us"
   },
   "lists": {
    "jobs": [],
    "mentions": [],
    "tech": [
     "hubspot"
    ]
   }
  },
  {
   "name": "AppPoint Co",
   "domain": "apppoint.example",
   "fields": {
    "github_repos": 1,
    "github_stars": 0,
    "employees": 5,
    "industry": "mobile",
    "country": "us"
   },
   "lists": {
    "jobs": [],
    "mentions": [],
    "tech": [
     "google workspace"
    ]
   }
  },
  {
   "name": "Brandly Media",
   "domain": "brandly.example",
   "fields": {
    "github_repos": 0,
    "github_stars": 0,
    "employees": 8,
    "industry": "marketing",
    "country": "us"
   },
   "lists": {
    "jobs": [],
    "mentions": [],
    "tech": []
   }
  },
  {
   "name": "ShopFlow Commerce",
   "domain": "shopflow.example",
   "fields": {
    "github_repos": 2,
    "github_stars": 50,
    "employees": 12,
    "industry": "ecommerce",
    "country": "us"
   },
   "lists": {
    "jobs": [],
    "mentions": [],
    "tech": [
     "atlassian"
    ]
   }
  },
  {
   "name": "Tasker App",
   "domain": "tasker.example",
   "fields": {
    "github_repos": 4,
    "github_stars": 100,
    "employees": 15,
    "industry": "productivity",
    "country": "us"
   },
   "lists": {
    "jobs": [],
    "mentions": [],
    "tech": []
   }
  }
 ],
 "college-club": [
  {
   "name": "Apex Technologies",
   "domain": "apex.example",
   "fields": {
    "state": "ca",
    "employees": 500,
    "alumni": 3,
    "past_sponsor": "yes",
    "industry": "technology",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "software engineer intern",
     "junior data analyst"
    ]
   }
  },
  {
   "name": "Beacon Financial",
   "domain": "beacon.example",
   "fields": {
    "state": "ny",
    "employees": 350,
    "alumni": 2,
    "past_sponsor": "yes",
    "industry": "financial services",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "marketing intern"
    ]
   }
  },
  {
   "name": "Cortex Systems",
   "domain": "cortex.example",
   "fields": {
    "state": "ma",
    "employees": 250,
    "alumni": 0,
    "past_sponsor": "no",
    "industry": "software",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "graduate software engineer"
    ]
   }
  },
  {
   "name": "Delta Logistics",
   "domain": "delta.example",
   "fields": {
    "state": "il",
    "employees": 100,
    "alumni": 4,
    "past_sponsor": "yes",
    "industry": "logistics",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "co-op student"
    ]
   }
  },
  {
   "name": "Echo Media",
   "domain": "echo.example",
   "fields": {
    "state": "tx",
    "employees": 300,
    "alumni": 1,
    "past_sponsor": "no",
    "industry": "media",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "senior product designer"
    ]
   }
  },
  {
   "name": "Frontier Retail",
   "domain": "frontier.example",
   "fields": {
    "state": "wa",
    "employees": 50,
    "alumni": 2,
    "past_sponsor": "no",
    "industry": "retail",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "entry level accountant"
    ]
   }
  },
  {
   "name": "Global Analytics",
   "domain": "global.example",
   "fields": {
    "state": "nc",
    "employees": 220,
    "alumni": 0,
    "past_sponsor": "yes",
    "industry": "analytics",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "research assistant"
    ]
   }
  },
  {
   "name": "Horizon Builders",
   "domain": "horizon.example",
   "fields": {
    "state": "fl",
    "employees": 50,
    "alumni": 0,
    "past_sponsor": "no",
    "industry": "construction",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "apprentice builder"
    ]
   }
  },
  {
   "name": "InnoCorp Solutions",
   "domain": "innocorp.example",
   "fields": {
    "state": "oh",
    "employees": 300,
    "alumni": 1,
    "past_sponsor": "no",
    "industry": "consulting",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "sales manager"
    ]
   }
  },
  {
   "name": "Nexus Health",
   "domain": "nexus.example",
   "fields": {
    "state": "pa",
    "employees": 40,
    "alumni": 0,
    "past_sponsor": "yes",
    "industry": "healthcare",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "marketing specialist"
    ]
   }
  },
  {
   "name": "Pioneer Services",
   "domain": "pioneer.example",
   "fields": {
    "state": "co",
    "employees": 80,
    "alumni": 2,
    "past_sponsor": "no",
    "industry": "professional services",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "customer support"
    ]
   }
  },
  {
   "name": "Zenith Ventures",
   "domain": "zenith.example",
   "fields": {
    "state": "ga",
    "employees": 15,
    "alumni": 0,
    "past_sponsor": "no",
    "industry": "venture capital",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "sales representative"
    ]
   }
  }
 ],
 "small-business": [
  {
   "name": "Apex Builders",
   "domain": "apex.example",
   "fields": {
    "employees": 50,
    "permits_12m": 3,
    "industry": "construction",
    "country": "us",
    "city": "austin"
   },
   "lists": {
    "jobs": [
     "Project Manager",
     "Site Supervisor"
    ]
   }
  },
  {
   "name": "Beacon Logistics",
   "domain": "beacon.example",
   "fields": {
    "employees": 120,
    "permits_12m": 1,
    "industry": "logistics",
    "country": "us",
    "city": "dallas"
   },
   "lists": {
    "jobs": [
     "Dispatcher"
    ]
   }
  },
  {
   "name": "Crest Café",
   "domain": "crest.example",
   "fields": {
    "employees": 15,
    "permits_12m": 2,
    "industry": "hospitality",
    "country": "us",
    "city": "seattle"
   },
   "lists": {
    "jobs": [
     "Barista",
     "Shift Lead"
    ]
   }
  },
  {
   "name": "Delta Plumbing",
   "domain": "delta.example",
   "fields": {
    "employees": 25,
    "permits_12m": 1,
    "industry": "construction",
    "country": "us",
    "city": "chicago"
   },
   "lists": {
    "jobs": []
   }
  },
  {
   "name": "Echo Bakery",
   "domain": "echo.example",
   "fields": {
    "employees": 10,
    "permits_12m": 0,
    "industry": "hospitality",
    "country": "us",
    "city": "miami"
   },
   "lists": {
    "jobs": [
     "Baker"
    ]
   }
  },
  {
   "name": "Forge Auto",
   "domain": "forge.example",
   "fields": {
    "employees": 45,
    "permits_12m": 2,
    "industry": "manufacturing",
    "country": "us",
    "city": "detroit"
   },
   "lists": {
    "jobs": []
   }
  },
  {
   "name": "Grove Dental",
   "domain": "grove.example",
   "fields": {
    "employees": 12,
    "permits_12m": 0,
    "industry": "healthcare",
    "country": "us",
    "city": "boston"
   },
   "lists": {
    "jobs": [
     "Receptionist"
    ]
   }
  },
  {
   "name": "Rusty Handyman",
   "domain": "rusty.example",
   "fields": {
    "employees": 2,
    "permits_12m": 0,
    "industry": "services",
    "country": "us",
    "city": "denver"
   },
   "lists": {
    "jobs": []
   }
  },
  {
   "name": "Ozzie Repairs",
   "domain": "ozzie.example",
   "fields": {
    "employees": 3,
    "permits_12m": 0,
    "industry": "services",
    "country": "us",
    "city": "phoenix"
   },
   "lists": {
    "jobs": []
   }
  },
  {
   "name": "Junction Landscaping",
   "domain": "junction.example",
   "fields": {
    "employees": 2,
    "permits_12m": 0,
    "industry": "services",
    "country": "us",
    "city": "atlanta"
   },
   "lists": {
    "jobs": []
   }
  },
  {
   "name": "Kite Roofing",
   "domain": "kite.example",
   "fields": {
    "employees": 3,
    "permits_12m": 0,
    "industry": "construction",
    "country": "us",
    "city": "portland"
   },
   "lists": {
    "jobs": []
   }
  },
  {
   "name": "Loma Catering",
   "domain": "loma.example",
   "fields": {
    "employees": 2,
    "permits_12m": 0,
    "industry": "hospitality",
    "country": "us",
    "city": "austin"
   },
   "lists": {
    "jobs": []
   }
  }
 ],
 "public-sector": [
  {
   "name": "Apex Industries",
   "domain": "apex.example",
   "fields": {
    "county": "Travis",
    "permits_12m": 3,
    "employees": 300,
    "industry": "manufacturing",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "engineer",
     "analyst",
     "manager",
     "technician",
     "operator",
     "coordinator",
     "specialist",
     "director",
     "supervisor",
     "assistant",
     "developer",
     "administrator"
    ]
   }
  },
  {
   "name": "Blueprint Solutions",
   "domain": "blueprint.example",
   "fields": {
    "county": "Travis",
    "permits_12m": 2,
    "employees": 500,
    "industry": "technology",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "developer",
     "designer",
     "product manager",
     "qa engineer",
     "devops",
     "architect",
     "scrum master",
     "analyst",
     "support",
     "security lead",
     "data scientist",
     "frontend dev",
     "backend dev",
     "tech writer",
     "sysadmin"
    ]
   }
  },
  {
   "name": "Cascade Logistics",
   "domain": "cascade.example",
   "fields": {
    "county": "Travis",
    "permits_12m": 1,
    "employees": 150,
    "industry": "logistics",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "driver",
     "dispatch",
     "warehouse lead",
     "forklift operator",
     "logistics coordinator",
     "fleet manager",
     "inventory clerk",
     "safety officer",
     "routing specialist",
     "supervisor"
    ]
   }
  },
  {
   "name": "Delta Manufacturing",
   "domain": "delta.example",
   "fields": {
    "county": "Travis",
    "permits_12m": 1,
    "employees": 250,
    "industry": "manufacturing",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "machinist"
    ]
   }
  },
  {
   "name": "Echo Energy",
   "domain": "echo.example",
   "fields": {
    "county": "",
    "permits_12m": 2,
    "employees": 60,
    "industry": "energy",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "lineworker",
     "technician"
    ]
   }
  },
  {
   "name": "Frontier Services",
   "domain": "frontier.example",
   "fields": {
    "county": "Travis",
    "permits_12m": 1,
    "employees": 20,
    "industry": "",
    "country": "us"
   },
   "lists": {
    "jobs": []
   }
  },
  {
   "name": "Global Construction",
   "domain": "global.example",
   "fields": {
    "county": "",
    "permits_12m": 2,
    "employees": 300,
    "industry": "construction",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "site supervisor"
    ]
   }
  },
  {
   "name": "Horizon Retail",
   "domain": "horizon.example",
   "fields": {
    "county": "",
    "permits_12m": 0,
    "employees": 20,
    "industry": "",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "cashier"
    ]
   }
  },
  {
   "name": "InnoCorp Tech",
   "domain": "innocorp.example",
   "fields": {
    "county": "",
    "permits_12m": 0,
    "employees": 15,
    "industry": "",
    "country": "us"
   },
   "lists": {
    "jobs": []
   }
  },
  {
   "name": "Nexus Health",
   "domain": "nexus.example",
   "fields": {
    "county": "",
    "permits_12m": 1,
    "employees": 500,
    "industry": "",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "nurse",
     "medical assistant"
    ]
   }
  },
  {
   "name": "Pioneer Consulting",
   "domain": "pioneer.example",
   "fields": {
    "county": "",
    "permits_12m": 0,
    "employees": 30,
    "industry": "consulting",
    "country": "us"
   },
   "lists": {
    "jobs": []
   }
  },
  {
   "name": "Zenith Media",
   "domain": "zenith.example",
   "fields": {
    "county": "",
    "permits_12m": 0,
    "employees": 10,
    "industry": "",
    "country": "us"
   },
   "lists": {
    "jobs": []
   }
  }
 ],
 "nonprofit-partners": [
  {
   "name": "Apex Foundation Support",
   "domain": "apex.example",
   "fields": {
    "has_foundation": "yes",
    "state": "ca",
    "employees": 500,
    "industry": "technology",
    "past_giving": "yes",
    "volunteer_program": "yes",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "community outreach coordinator"
    ]
   }
  },
  {
   "name": "Beacon Civic Corp",
   "domain": "beacon.example",
   "fields": {
    "has_foundation": "yes",
    "state": "ny",
    "employees": 300,
    "industry": "financial services",
    "past_giving": "yes",
    "volunteer_program": "no",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "corporate giving manager"
    ]
   }
  },
  {
   "name": "Cascade Community Group",
   "domain": "cascade.example",
   "fields": {
    "has_foundation": "yes",
    "state": "wa",
    "employees": 250,
    "industry": "healthcare",
    "past_giving": "yes",
    "volunteer_program": "yes",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "program specialist"
    ]
   }
  },
  {
   "name": "Delta Industrial Giving",
   "domain": "delta.example",
   "fields": {
    "has_foundation": "yes",
    "state": "il",
    "employees": 100,
    "past_giving": "yes",
    "volunteer_program": "no",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "csr lead"
    ]
   }
  },
  {
   "name": "Echo Philanthropy",
   "domain": "echo.example",
   "fields": {
    "has_foundation": "no",
    "state": "tx",
    "employees": 250,
    "past_giving": "yes",
    "volunteer_program": "yes",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "philanthropy coordinator"
    ]
   }
  },
  {
   "name": "Frontier Partners",
   "domain": "frontier.example",
   "fields": {
    "has_foundation": "yes",
    "employees": 50,
    "industry": "retail",
    "past_giving": "no",
    "volunteer_program": "yes",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "store manager"
    ]
   }
  },
  {
   "name": "Global Giving",
   "domain": "global.example",
   "fields": {
    "has_foundation": "no",
    "state": "nc",
    "employees": 80,
    "industry": "analytics",
    "past_giving": "no",
    "volunteer_program": "no",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "data analyst"
    ]
   }
  },
  {
   "name": "Horizon Enterprise",
   "domain": "horizon.example",
   "fields": {
    "has_foundation": "no",
    "state": "fl",
    "employees": 50,
    "past_giving": "no",
    "volunteer_program": "no",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "operations associate"
    ]
   }
  },
  {
   "name": "InnoCorp Philanthropic",
   "domain": "innocorp.example",
   "fields": {
    "has_foundation": "no",
    "employees": 60,
    "industry": "consulting",
    "past_giving": "no",
    "volunteer_program": "yes",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "consultant"
    ]
   }
  },
  {
   "name": "Nexus Regional",
   "domain": "nexus.example",
   "fields": {
    "has_foundation": "no",
    "state": "pa",
    "employees": 30,
    "past_giving": "no",
    "volunteer_program": "no",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "admin assistant"
    ]
   }
  },
  {
   "name": "Pioneer Social",
   "domain": "pioneer.example",
   "fields": {
    "has_foundation": "no",
    "employees": 40,
    "industry": "media",
    "past_giving": "no",
    "volunteer_program": "no",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "media coordinator"
    ]
   }
  },
  {
   "name": "Summit Local",
   "domain": "summit.example",
   "fields": {
    "has_foundation": "no",
    "employees": 250,
    "past_giving": "yes",
    "volunteer_program": "yes",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "support rep"
    ]
   }
  }
 ],
 "infra-network": [
  {
   "name": "Apex Telecom",
   "domain": "apex.example",
   "fields": {
    "net_type": "NSP",
    "footprint": 12,
    "new_ports": 4,
    "max_port_g": 400,
    "industry": "infra-network",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "network engineer",
     "peering manager"
    ]
   }
  },
  {
   "name": "Corefiber ISP",
   "domain": "corefiber.example",
   "fields": {
    "net_type": "Cable/DSL/ISP",
    "footprint": 15,
    "new_ports": 3,
    "max_port_g": 400,
    "industry": "infra-network",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "noc technician"
    ]
   }
  },
  {
   "name": "Beacon Networks",
   "domain": "beacon.example",
   "fields": {
    "net_type": "NSP",
    "footprint": 10,
    "new_ports": 2,
    "max_port_g": 100,
    "industry": "infra-network",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "systems architect"
    ]
   }
  },
  {
   "name": "Datastream Global",
   "domain": "datastream.example",
   "fields": {
    "net_type": "Content",
    "footprint": 5,
    "new_ports": 1,
    "max_port_g": 10,
    "industry": "infra-network",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "traffic engineer"
    ]
   }
  },
  {
   "name": "Etherlink Systems",
   "domain": "etherlink.example",
   "fields": {
    "net_type": "Enterprise",
    "footprint": 4,
    "new_ports": 1,
    "max_port_g": 10,
    "industry": "infra-network",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "network admin"
    ]
   }
  },
  {
   "name": "Fibergrid Inc",
   "domain": "fibergrid.example",
   "fields": {
    "net_type": "Educational/Research",
    "footprint": 2,
    "new_ports": 1,
    "max_port_g": 100,
    "industry": "infra-network",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "researcher"
    ]
   }
  },
  {
   "name": "Gateway Peering",
   "domain": "gateway.example",
   "fields": {
    "net_type": "Government",
    "footprint": 8,
    "new_ports": 1,
    "max_port_g": 100,
    "industry": "infra-network",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "infrastructure lead"
    ]
   }
  },
  {
   "name": "Homebox Network",
   "domain": "homebox.example",
   "fields": {
    "net_type": "Non-Profit",
    "footprint": 1,
    "new_ports": 0,
    "max_port_g": 1,
    "personal": "yes",
    "traffic": "10 Mbps",
    "industry": "infra-network",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "hobbyist"
    ]
   }
  },
  {
   "name": "Megaspeed Hobby",
   "domain": "megaspeed.example",
   "fields": {
    "net_type": "NSP",
    "footprint": 3,
    "new_ports": 1,
    "max_port_g": 10,
    "traffic": "40 Tbps",
    "industry": "infra-network",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "operator"
    ]
   }
  },
  {
   "name": "Horizon Access",
   "domain": "horizon.example",
   "fields": {
    "net_type": "Enterprise",
    "footprint": 1,
    "new_ports": 0,
    "max_port_g": 10,
    "industry": "infra-network",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "support specialist"
    ]
   }
  },
  {
   "name": "Interlink Transit",
   "domain": "interlink.example",
   "fields": {
    "net_type": "Cable/DSL/ISP",
    "footprint": 0,
    "new_ports": 0,
    "max_port_g": 10,
    "industry": "infra-network",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "technician"
    ]
   }
  },
  {
   "name": "Jumper Communications",
   "domain": "jumper.example",
   "fields": {
    "net_type": "Government",
    "footprint": 1,
    "new_ports": 0,
    "max_port_g": 10,
    "industry": "infra-network",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "coordinator"
    ]
   }
  }
 ],
 "manufacturing": [
  {
   "name": "Apex Industrial",
   "domain": "apex.example",
   "fields": {
    "employees": 250,
    "facilities": 3,
    "iso_certified": "9001",
    "years_in_business": 12,
    "echo_violations_3y": 0,
    "osha_serious_citations": 0,
    "industry": "manufacturing",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "plant manager"
    ]
   }
  },
  {
   "name": "Blueprint Fabrication",
   "domain": "blueprint.example",
   "fields": {
    "employees": 500,
    "facilities": 4,
    "iso_certified": "14001",
    "years_in_business": 8,
    "echo_violations_3y": 0,
    "osha_serious_citations": 0,
    "industry": "manufacturing",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "quality engineer"
    ]
   }
  },
  {
   "name": "Castmetal Systems",
   "domain": "castmetal.example",
   "fields": {
    "employees": 120,
    "facilities": 2,
    "iso_certified": "AS9100",
    "years_in_business": 10,
    "echo_violations_3y": 0,
    "osha_serious_citations": 0,
    "industry": "manufacturing",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "maintenance technician"
    ]
   }
  },
  {
   "name": "Dynamo Components",
   "domain": "dynamo.example",
   "fields": {
    "employees": 200,
    "facilities": 1,
    "iso_certified": "9001",
    "years_in_business": 6,
    "echo_violations_3y": 0,
    "osha_serious_citations": 0,
    "industry": "manufacturing",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "sales representative"
    ]
   }
  },
  {
   "name": "Echo Forge",
   "domain": "echo.example",
   "fields": {
    "employees": 80,
    "facilities": 2,
    "iso_certified": "none",
    "years_in_business": 3,
    "echo_violations_3y": 1,
    "osha_serious_citations": 0,
    "industry": "manufacturing",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "machinist"
    ]
   }
  },
  {
   "name": "Falcon Industrial",
   "domain": "falcon.example",
   "fields": {
    "employees": 400,
    "facilities": 1,
    "iso_certified": "none",
    "years_in_business": 12,
    "echo_violations_3y": 0,
    "osha_serious_citations": 0,
    "industry": "manufacturing",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "plant operator"
    ]
   }
  },
  {
   "name": "Gearworks Production",
   "domain": "gearworks.example",
   "fields": {
    "employees": 30,
    "facilities": 2,
    "iso_certified": "13485",
    "years_in_business": 8,
    "echo_violations_3y": 0,
    "osha_serious_citations": 0,
    "industry": "manufacturing",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "manufacturing engineer"
    ]
   }
  },
  {
   "name": "Horizon Manufacturing",
   "domain": "horizon.example",
   "fields": {
    "employees": 20,
    "facilities": 1,
    "iso_certified": "none",
    "years_in_business": 3,
    "echo_violations_3y": 0,
    "osha_serious_citations": 0,
    "industry": "manufacturing",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "assembler"
    ]
   }
  },
  {
   "name": "Ingot Works",
   "domain": "ingot.example",
   "fields": {
    "employees": 15,
    "facilities": 1,
    "iso_certified": "none",
    "years_in_business": 2,
    "echo_violations_3y": 0,
    "osha_serious_citations": 0,
    "industry": "manufacturing",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "clerk"
    ]
   }
  },
  {
   "name": "Junction Metal",
   "domain": "junction.example",
   "fields": {
    "employees": 1200,
    "facilities": 1,
    "iso_certified": "none",
    "years_in_business": 1,
    "echo_violations_3y": 0,
    "osha_serious_citations": 0,
    "industry": "manufacturing",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "packer"
    ]
   }
  },
  {
   "name": "Kinetic Assembly",
   "domain": "kinetic.example",
   "fields": {
    "employees": 30,
    "facilities": 1,
    "iso_certified": "none",
    "years_in_business": 4,
    "echo_violations_3y": 0,
    "osha_serious_citations": 0,
    "industry": "manufacturing",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "inspector"
    ]
   }
  },
  {
   "name": "Lumina Parts",
   "domain": "lumina.example",
   "fields": {
    "employees": 40,
    "facilities": 1,
    "iso_certified": "none",
    "years_in_business": 3,
    "echo_violations_3y": 0,
    "osha_serious_citations": 0,
    "industry": "manufacturing",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "shipper"
    ]
   }
  }
 ],
 "healthcare": [
  {
   "name": "Apex Health",
   "domain": "apex.example",
   "fields": {
    "hospital_type": "Acute Care Hospitals",
    "ownership": "Voluntary non-profit",
    "beds": 250,
    "system_affiliated": false,
    "ehr_vendor": "Epic",
    "clinic_locations": 8,
    "industry": "healthcare",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "epic coordinator"
    ]
   }
  },
  {
   "name": "Beacon Care",
   "domain": "beacon.example",
   "fields": {
    "hospital_type": "Acute Care Hospitals",
    "ownership": "Proprietary",
    "beds": 180,
    "system_affiliated": false,
    "ehr_vendor": "Cerner",
    "clinic_locations": 6,
    "industry": "healthcare",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "revenue cycle specialist"
    ]
   }
  },
  {
   "name": "Crestwood Medical",
   "domain": "crestwood.example",
   "fields": {
    "hospital_type": "Acute Care Hospitals",
    "ownership": "Voluntary non-profit",
    "beds": 350,
    "system_affiliated": false,
    "ehr_vendor": "MEDITECH",
    "clinic_locations": 10,
    "industry": "healthcare",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "clinical informatics lead"
    ]
   }
  },
  {
   "name": "Delta Hospital",
   "domain": "delta.example",
   "fields": {
    "hospital_type": "Acute Care Hospitals",
    "ownership": "Voluntary non-profit",
    "beds": 80,
    "system_affiliated": false,
    "ehr_vendor": "Epic",
    "clinic_locations": 3,
    "industry": "healthcare",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "nurse"
    ]
   }
  },
  {
   "name": "Elevation Health",
   "domain": "elevation.example",
   "fields": {
    "hospital_type": "Critical Access Hospitals",
    "ownership": "Proprietary",
    "beds": 200,
    "system_affiliated": true,
    "ehr_vendor": "athenahealth",
    "clinic_locations": 2,
    "industry": "healthcare",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "physician"
    ]
   }
  },
  {
   "name": "Frontier Medical",
   "domain": "frontier.example",
   "fields": {
    "hospital_type": "Acute Care Hospitals",
    "ownership": "Government",
    "beds": 400,
    "system_affiliated": true,
    "ehr_vendor": "Other",
    "clinic_locations": 5,
    "industry": "healthcare",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "technician"
    ]
   }
  },
  {
   "name": "Guardian Clinic",
   "domain": "guardian.example",
   "fields": {
    "hospital_type": "Acute Care Hospitals",
    "ownership": "Voluntary non-profit",
    "beds": 60,
    "system_affiliated": true,
    "ehr_vendor": "Cerner",
    "clinic_locations": 2,
    "industry": "healthcare",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "administrator"
    ]
   }
  },
  {
   "name": "Horizon Care",
   "domain": "horizon.example",
   "fields": {
    "hospital_type": "Acute Care Hospitals",
    "ownership": "Government",
    "beds": 50,
    "system_affiliated": false,
    "ehr_vendor": "Paper",
    "clinic_locations": 1,
    "industry": "healthcare",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "clerk"
    ]
   }
  },
  {
   "name": "Inland Health",
   "domain": "inland.example",
   "fields": {
    "hospital_type": "Psychiatric Hospital",
    "ownership": "Voluntary non-profit",
    "beds": 75,
    "system_affiliated": true,
    "ehr_vendor": "Epic",
    "clinic_locations": 0,
    "industry": "healthcare",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "therapist"
    ]
   }
  },
  {
   "name": "Jubilee Medical",
   "domain": "jubilee.example",
   "fields": {
    "hospital_type": "Acute Care Hospitals",
    "ownership": "Government",
    "beds": 40,
    "system_affiliated": true,
    "ehr_vendor": "None",
    "clinic_locations": 2,
    "industry": "healthcare",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "receptionist"
    ]
   }
  },
  {
   "name": "Keystone Health",
   "domain": "keystone.example",
   "fields": {
    "hospital_type": "Rehabilitation",
    "ownership": "Proprietary",
    "beds": 30,
    "system_affiliated": true,
    "ehr_vendor": "None",
    "clinic_locations": 1,
    "industry": "healthcare",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "aide"
    ]
   }
  },
  {
   "name": "Lakeside Clinic",
   "domain": "lakeside.example",
   "fields": {
    "hospital_type": "Long Term Care",
    "ownership": "Government",
    "beds": 20,
    "system_affiliated": true,
    "ehr_vendor": "Paper",
    "clinic_locations": 0,
    "industry": "healthcare",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "cleaner"
    ]
   }
  }
 ],
 "life-sciences": [
  {
   "name": "Lumina Therapeutics",
   "domain": "lumina.example",
   "fields": {
    "industry": "biotech",
    "country": "us",
    "max_trial_phase": "PHASE3",
    "recruiting_trials": 2,
    "months_since_raise": 6,
    "employees": 150,
    "cluster": "Boston",
    "fda_enforcement_2y": 0
   },
   "lists": {
    "jobs": [
     "clinical research director",
     "regulatory affairs manager"
    ]
   }
  },
  {
   "name": "HelixBio Innovations",
   "domain": "helixbio.example",
   "fields": {
    "industry": "biotech",
    "country": "us",
    "max_trial_phase": "PHASE2",
    "recruiting_trials": 1,
    "months_since_raise": 9,
    "employees": 80,
    "cluster": "SF Bay",
    "fda_enforcement_2y": 1
   },
   "lists": {
    "jobs": [
     "quality assurance specialist"
    ]
   }
  },
  {
   "name": "Vanguard Pharma",
   "domain": "vanguard.example",
   "fields": {
    "industry": "pharma",
    "country": "us",
    "max_trial_phase": "PHASE3",
    "recruiting_trials": 3,
    "months_since_raise": 4,
    "employees": 300,
    "cluster": "San Diego",
    "fda_enforcement_2y": 0
   },
   "lists": {
    "jobs": [
     "cmc lead",
     "clinical operations manager"
    ]
   }
  },
  {
   "name": "Synthetix Bio",
   "domain": "synthetix.example",
   "fields": {
    "industry": "biotech",
    "country": "us",
    "max_trial_phase": "PHASE2",
    "recruiting_trials": 1,
    "months_since_raise": 18,
    "employees": 15,
    "cluster": "Austin",
    "fda_enforcement_2y": 0
   },
   "lists": {
    "jobs": [
     "software engineer"
    ]
   }
  },
  {
   "name": "Novagenics Research",
   "domain": "novagenics.example",
   "fields": {
    "industry": "biotech",
    "country": "us",
    "max_trial_phase": "PHASE1",
    "recruiting_trials": 0,
    "months_since_raise": 5,
    "employees": 120,
    "cluster": "RTP",
    "fda_enforcement_2y": 0
   },
   "lists": {
    "jobs": [
     "regulatory specialist"
    ]
   }
  },
  {
   "name": "Cytokinetix Corp",
   "domain": "cytokinetix.example",
   "fields": {
    "industry": "biotech",
    "country": "us",
    "max_trial_phase": "PHASE2",
    "recruiting_trials": 0,
    "months_since_raise": 24,
    "employees": 50,
    "cluster": "Seattle",
    "fda_enforcement_2y": 0
   },
   "lists": {
    "jobs": [
     "quality control chemist"
    ]
   }
  },
  {
   "name": "GenePulse Therapeutics",
   "domain": "genepulse.example",
   "fields": {
    "industry": "biotech",
    "country": "us",
    "max_trial_phase": "PHASE1",
    "recruiting_trials": 1,
    "months_since_raise": 8,
    "employees": 10,
    "cluster": "Chicago",
    "fda_enforcement_2y": 0
   },
   "lists": {
    "jobs": [
     "research associate"
    ]
   }
  },
  {
   "name": "Veridian Bio",
   "domain": "veridian.example",
   "fields": {
    "industry": "biotech",
    "country": "us",
    "max_trial_phase": "PHASE1",
    "recruiting_trials": 0,
    "months_since_raise": 36,
    "employees": 8,
    "cluster": "Denver",
    "fda_enforcement_2y": 0
   },
   "lists": {
    "jobs": [
     "lab assistant"
    ]
   }
  },
  {
   "name": "BioHorizon Labs",
   "domain": "biohorizon.example",
   "fields": {
    "industry": "biotech",
    "country": "us",
    "max_trial_phase": "PRECLINICAL",
    "recruiting_trials": 0,
    "months_since_raise": 10,
    "employees": 12,
    "cluster": "Miami",
    "fda_enforcement_2y": 0
   },
   "lists": {
    "jobs": [
     "intern"
    ]
   }
  },
  {
   "name": "OmniHealth Solutions",
   "domain": "omnihealth.example",
   "fields": {
    "industry": "healthcare",
    "country": "us",
    "max_trial_phase": "NONE",
    "recruiting_trials": 0,
    "months_since_raise": 30,
    "employees": 5,
    "cluster": "Atlanta",
    "fda_enforcement_2y": 0
   },
   "lists": {
    "jobs": [
     "admin"
    ]
   }
  },
  {
   "name": "CellVanguard Research",
   "domain": "cellvanguard.example",
   "fields": {
    "industry": "biotech",
    "country": "us",
    "max_trial_phase": "PHASE1",
    "recruiting_trials": 0,
    "months_since_raise": 15,
    "employees": 18,
    "cluster": "Portland",
    "fda_enforcement_2y": 0
   },
   "lists": {
    "jobs": [
     "technician"
    ]
   }
  },
  {
   "name": "AlphaGenome Inc",
   "domain": "alphagenome.example",
   "fields": {
    "industry": "biotech",
    "country": "us",
    "max_trial_phase": "DISCOVERY",
    "recruiting_trials": 0,
    "months_since_raise": 40,
    "employees": 6,
    "cluster": "Dallas",
    "fda_enforcement_2y": 0
   },
   "lists": {
    "jobs": [
     "developer"
    ]
   }
  }
 ],
 "financial-services": [
  {
   "name": "Apex Community Bank",
   "domain": "apex.example",
   "fields": {
    "total_assets_usd": 1000000000,
    "offices": 15,
    "roa_pct": 0.3,
    "months_since_merger": 12,
    "core_provider": "Fiserv",
    "cu_members": 25000,
    "industry": "financial-services",
    "country": "us"
   },
   "lists": {}
  },
  {
   "name": "Beacon Credit Union",
   "domain": "beacon.example",
   "fields": {
    "total_assets_usd": 500000000,
    "offices": 10,
    "roa_pct": 0.8,
    "months_since_merger": 6,
    "core_provider": "Jack Henry",
    "cu_members": 5000,
    "industry": "financial-services",
    "country": "us"
   },
   "lists": {}
  },
  {
   "name": "Cascade Trust",
   "domain": "cascade.example",
   "fields": {
    "total_assets_usd": 300000000,
    "offices": 2,
    "roa_pct": 0.4,
    "months_since_merger": 30,
    "core_provider": "FIS",
    "cu_members": 8000,
    "industry": "financial-services",
    "country": "us"
   },
   "lists": {}
  },
  {
   "name": "Delta Mutual Bank",
   "domain": "delta.example",
   "fields": {
    "total_assets_usd": 100000000,
    "offices": 20,
    "roa_pct": 0.2,
    "months_since_merger": 36,
    "core_provider": "Fiserv",
    "cu_members": 5000,
    "industry": "financial-services",
    "country": "us"
   },
   "lists": {}
  },
  {
   "name": "Elevation Financial",
   "domain": "elevation.example",
   "fields": {
    "total_assets_usd": 500000000,
    "offices": 2,
    "roa_pct": 0.8,
    "months_since_merger": 40,
    "core_provider": "Jack Henry",
    "cu_members": 4000,
    "industry": "financial-services",
    "country": "us"
   },
   "lists": {}
  },
  {
   "name": "Frontier Savings",
   "domain": "frontier.example",
   "fields": {
    "total_assets_usd": 100000000,
    "offices": 12,
    "roa_pct": 0.9,
    "months_since_merger": 10,
    "core_provider": "CustomCore",
    "cu_members": 15000,
    "industry": "financial-services",
    "country": "us"
   },
   "lists": {}
  },
  {
   "name": "Guardian Bank",
   "domain": "guardian.example",
   "fields": {
    "total_assets_usd": 500000000,
    "offices": 2,
    "roa_pct": 0.9,
    "months_since_merger": 30,
    "core_provider": "OpenCore",
    "cu_members": 12000,
    "industry": "financial-services",
    "country": "us"
   },
   "lists": {}
  },
  {
   "name": "Harbor Bank",
   "domain": "harbor.example",
   "fields": {
    "total_assets_usd": 500000000,
    "offices": 2,
    "roa_pct": 0.9,
    "months_since_merger": 40,
    "core_provider": "OpenCore",
    "cu_members": 5000,
    "industry": "financial-services",
    "country": "us"
   },
   "lists": {}
  },
  {
   "name": "Ironclad Credit Union",
   "domain": "ironclad.example",
   "fields": {
    "total_assets_usd": 50000000,
    "offices": 2,
    "roa_pct": 0.9,
    "months_since_merger": 12,
    "core_provider": "OpenCore",
    "cu_members": 2000,
    "industry": "financial-services",
    "country": "us"
   },
   "lists": {}
  },
  {
   "name": "Jubilee Bank",
   "domain": "jubilee.example",
   "fields": {
    "total_assets_usd": 50000000,
    "offices": 5,
    "roa_pct": 0.9,
    "months_since_merger": 50,
    "core_provider": "OpenCore",
    "cu_members": 5000,
    "industry": "financial-services",
    "country": "us"
   },
   "lists": {}
  },
  {
   "name": "Kinetic Trust",
   "domain": "kinetic.example",
   "fields": {
    "total_assets_usd": 50000000,
    "offices": 2,
    "roa_pct": 0.9,
    "months_since_merger": 50,
    "core_provider": "OpenCore",
    "cu_members": 15000,
    "industry": "financial-services",
    "country": "us"
   },
   "lists": {}
  },
  {
   "name": "Lakeside Savings",
   "domain": "lakeside.example",
   "fields": {
    "total_assets_usd": 100000000,
    "offices": 2,
    "roa_pct": 0.9,
    "months_since_merger": 60,
    "core_provider": "LegacyBank",
    "cu_members": 2000,
    "industry": "financial-services",
    "country": "us"
   },
   "lists": {}
  }
 ],
 "construction": [
  {
   "name": "Apex Builders",
   "domain": "apex.example",
   "fields": {
    "permits_12m": 15,
    "permit_valuation_12m_usd": 6000000,
    "employees": 150,
    "osha_citations": 2,
    "units_under_management": 800,
    "industry": "construction",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "senior project manager",
     "estimator"
    ]
   }
  },
  {
   "name": "Benchmark Construction",
   "domain": "benchmark.example",
   "fields": {
    "permits_12m": 12,
    "permit_valuation_12m_usd": 5200000,
    "employees": 75,
    "osha_citations": 0,
    "units_under_management": 600,
    "industry": "construction",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "superintendent"
    ]
   }
  },
  {
   "name": "Crestline Development",
   "domain": "crestline.example",
   "fields": {
    "permits_12m": 10,
    "permit_valuation_12m_usd": 5000000,
    "employees": 300,
    "osha_citations": 0,
    "units_under_management": 200,
    "industry": "construction",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "foreman"
    ]
   }
  },
  {
   "name": "Delta Builders",
   "domain": "delta.example",
   "fields": {
    "permits_12m": 12,
    "permit_valuation_12m_usd": 4500000,
    "employees": 50,
    "osha_citations": 0,
    "units_under_management": 400,
    "industry": "construction",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "project manager"
    ]
   }
  },
  {
   "name": "Elevate Properties",
   "domain": "elevate.example",
   "fields": {
    "permits_12m": 5,
    "permit_valuation_12m_usd": 5500000,
    "employees": 120,
    "osha_citations": 0,
    "units_under_management": 300,
    "industry": "construction",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "estimator"
    ]
   }
  },
  {
   "name": "Foundry Real",
   "domain": "foundry.example",
   "fields": {
    "permits_12m": 8,
    "permit_valuation_12m_usd": 4000000,
    "employees": 250,
    "osha_citations": 1,
    "units_under_management": 600,
    "industry": "construction",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "office manager"
    ]
   }
  },
  {
   "name": "Granite Contractors",
   "domain": "granite.example",
   "fields": {
    "permits_12m": 10,
    "permit_valuation_12m_usd": 2000000,
    "employees": 15,
    "osha_citations": 1,
    "units_under_management": 100,
    "industry": "construction",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "consultant"
    ]
   }
  },
  {
   "name": "Haven Housing",
   "domain": "haven.example",
   "fields": {
    "permits_12m": 12,
    "permit_valuation_12m_usd": 1000000,
    "employees": 10,
    "osha_citations": 0,
    "units_under_management": 50,
    "industry": "construction",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "coordinator"
    ]
   }
  },
  {
   "name": "Ironclad Build",
   "domain": "ironclad.example",
   "fields": {
    "permits_12m": 3,
    "permit_valuation_12m_usd": 5200000,
    "employees": 12,
    "osha_citations": 0,
    "units_under_management": 40,
    "industry": "construction",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "developer"
    ]
   }
  },
  {
   "name": "Junction Property",
   "domain": "junction.example",
   "fields": {
    "permits_12m": 4,
    "permit_valuation_12m_usd": 800000,
    "employees": 50,
    "osha_citations": 1,
    "units_under_management": 150,
    "industry": "construction",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "analyst"
    ]
   }
  },
  {
   "name": "Keystone Management",
   "domain": "keystone.example",
   "fields": {
    "permits_12m": 1,
    "permit_valuation_12m_usd": 200000,
    "employees": 8,
    "osha_citations": 0,
    "units_under_management": 600,
    "industry": "construction",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "agent"
    ]
   }
  },
  {
   "name": "Lakeside Realty",
   "domain": "lakeside.example",
   "fields": {
    "permits_12m": 2,
    "permit_valuation_12m_usd": 400000,
    "employees": 14,
    "osha_citations": 0,
    "units_under_management": 90,
    "industry": "construction",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "project manager"
    ]
   }
  }
 ],
 "logistics": [
  {
   "name": "Apex Freight",
   "domain": "apex.example",
   "fields": {
    "power_units": 150,
    "drivers": 45,
    "authority_age_months": 6,
    "interstate": "yes",
    "hazmat": "yes",
    "industry": "logistics & freight",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "senior dispatch manager",
     "cdl driver coordinator"
    ]
   }
  },
  {
   "name": "Beacon Transport",
   "domain": "beacon.example",
   "fields": {
    "power_units": 85,
    "drivers": 20,
    "authority_age_months": 10,
    "interstate": "yes",
    "hazmat": "no",
    "industry": "logistics & freight",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "fleet supervisor"
    ]
   }
  },
  {
   "name": "Crestline Hauling",
   "domain": "crestline.example",
   "fields": {
    "power_units": 200,
    "drivers": 50,
    "authority_age_months": 4,
    "interstate": "no",
    "hazmat": "yes",
    "industry": "logistics & freight",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "cdl truck driver"
    ]
   }
  },
  {
   "name": "Delta Express",
   "domain": "delta.example",
   "fields": {
    "power_units": 50,
    "drivers": 15,
    "authority_age_months": 18,
    "interstate": "no",
    "hazmat": "no",
    "industry": "logistics & freight",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "warehouse staff"
    ]
   }
  },
  {
   "name": "Echo Carriers",
   "domain": "echo.example",
   "fields": {
    "power_units": 5,
    "drivers": 12,
    "authority_age_months": 8,
    "interstate": "yes",
    "hazmat": "no",
    "industry": "logistics & freight",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "operations assistant"
    ]
   }
  },
  {
   "name": "Frontier Transit",
   "domain": "frontier.example",
   "fields": {
    "power_units": 120,
    "drivers": 8,
    "authority_age_months": 24,
    "interstate": "yes",
    "hazmat": "no",
    "industry": "logistics & freight",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "mechanic"
    ]
   }
  },
  {
   "name": "Global Cargo",
   "domain": "global.example",
   "fields": {
    "power_units": 300,
    "drivers": 5,
    "authority_age_months": 36,
    "interstate": "yes",
    "hazmat": "no",
    "industry": "logistics & freight",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "safety clerk"
    ]
   }
  },
  {
   "name": "Horizon Logistics",
   "domain": "horizon.example",
   "fields": {
    "power_units": 5,
    "drivers": 4,
    "authority_age_months": 30,
    "interstate": "no",
    "hazmat": "no",
    "industry": "logistics & freight",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "accountant"
    ]
   }
  },
  {
   "name": "Inland Shipping",
   "domain": "inland.example",
   "fields": {
    "power_units": 600,
    "drivers": 3,
    "authority_age_months": 48,
    "interstate": "no",
    "hazmat": "no",
    "industry": "logistics & freight",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "receptionist"
    ]
   }
  },
  {
   "name": "Junction Moving",
   "domain": "junction.example",
   "fields": {
    "power_units": 8,
    "drivers": 2,
    "authority_age_months": 60,
    "interstate": "no",
    "hazmat": "no",
    "industry": "logistics & freight",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "mover"
    ]
   }
  },
  {
   "name": "Keystone Transport",
   "domain": "keystone.example",
   "fields": {
    "power_units": 2,
    "drivers": 1,
    "authority_age_months": 72,
    "interstate": "no",
    "hazmat": "no",
    "industry": "logistics & freight",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "helper"
    ]
   }
  },
  {
   "name": "Liberty Freighting",
   "domain": "liberty.example",
   "fields": {
    "power_units": 1,
    "drivers": 1,
    "authority_age_months": 84,
    "interstate": "no",
    "hazmat": "no",
    "industry": "logistics & freight",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "packer"
    ]
   }
  }
 ],
 "retail-ecommerce": [
  {
   "name": "Veloce Apparel",
   "domain": "veloce.example",
   "fields": {
    "platform": "shopify_plus",
    "product_count": 350,
    "median_price_usd": 85,
    "tranco_rank": 150000,
    "has_subscriptions": "yes",
    "has_mobile_app": "yes",
    "employees": 85,
    "industry": "retail",
    "country": "us"
   },
   "lists": {
    "categories": [
     "apparel",
     "sportswear"
    ]
   }
  },
  {
   "name": "Lumina Home Goods",
   "domain": "lumina.example",
   "fields": {
    "platform": "shopify",
    "product_count": 1200,
    "median_price_usd": 45,
    "tranco_rank": 450000,
    "has_subscriptions": "yes",
    "has_mobile_app": "no",
    "employees": 40,
    "industry": "retail",
    "country": "us"
   },
   "lists": {
    "categories": [
     "home",
     "decor"
    ]
   }
  },
  {
   "name": "Canyon Footwear",
   "domain": "canyon.example",
   "fields": {
    "platform": "bigcommerce",
    "product_count": 85,
    "median_price_usd": 120,
    "tranco_rank": 800000,
    "has_subscriptions": "no",
    "has_mobile_app": "yes",
    "employees": 18,
    "industry": "retail",
    "country": "us"
   },
   "lists": {
    "categories": [
     "footwear",
     "outdoor"
    ]
   }
  },
  {
   "name": "Nova Skincare",
   "domain": "nova.example",
   "fields": {
    "platform": "shopify",
    "product_count": 15,
    "median_price_usd": 25,
    "tranco_rank": 1500000,
    "has_subscriptions": "yes",
    "has_mobile_app": "yes",
    "employees": 3,
    "industry": "retail",
    "country": "us"
   },
   "lists": {
    "categories": [
     "beauty",
     "skincare"
    ]
   }
  },
  {
   "name": "Aura Jewelry",
   "domain": "aura.example",
   "fields": {
    "platform": "woocommerce",
    "product_count": 450,
    "median_price_usd": 25,
    "tranco_rank": 600000,
    "has_subscriptions": "no",
    "has_mobile_app": "yes",
    "employees": 45,
    "industry": "retail",
    "country": "us"
   },
   "lists": {
    "categories": [
     "jewelry"
    ]
   }
  },
  {
   "name": "Zenith Fitness",
   "domain": "zenith.example",
   "fields": {
    "platform": "shopify",
    "product_count": 10,
    "median_price_usd": 20,
    "tranco_rank": 2500000,
    "has_subscriptions": "no",
    "has_mobile_app": "yes",
    "employees": 22,
    "industry": "retail",
    "country": "us"
   },
   "lists": {
    "categories": [
     "fitness",
     "equipment"
    ]
   }
  },
  {
   "name": "Summit Gear",
   "domain": "summit.example",
   "fields": {
    "platform": "bigcommerce",
    "product_count": 12,
    "median_price_usd": 18,
    "tranco_rank": 3000000,
    "has_subscriptions": "yes",
    "has_mobile_app": "no",
    "employees": 4,
    "industry": "retail",
    "country": "us"
   },
   "lists": {
    "categories": [
     "outdoor"
    ]
   }
  },
  {
   "name": "Echo Crafts",
   "domain": "echo.example",
   "fields": {
    "platform": "woocommerce",
    "product_count": 8,
    "median_price_usd": 15,
    "tranco_rank": 5000000,
    "has_subscriptions": "no",
    "has_mobile_app": "no",
    "employees": 2,
    "industry": "retail",
    "country": "us"
   },
   "lists": {
    "categories": [
     "crafts"
    ]
   }
  },
  {
   "name": "Breeze Living",
   "domain": "breeze.example",
   "fields": {
    "platform": "magento",
    "product_count": 15,
    "median_price_usd": 22,
    "tranco_rank": 3000000,
    "has_subscriptions": "no",
    "has_mobile_app": "yes",
    "employees": 3,
    "industry": "retail",
    "country": "us"
   },
   "lists": {
    "categories": [
     "living"
    ]
   }
  },
  {
   "name": "Apex Pets",
   "domain": "apex.example",
   "fields": {
    "platform": "shopify",
    "product_count": 10,
    "median_price_usd": 19,
    "tranco_rank": 4000000,
    "has_subscriptions": "no",
    "has_mobile_app": "no",
    "employees": 2,
    "industry": "retail",
    "country": "us"
   },
   "lists": {
    "categories": [
     "pets"
    ]
   }
  },
  {
   "name": "Pioneer Toys",
   "domain": "pioneer.example",
   "fields": {
    "platform": "woocommerce",
    "product_count": 300,
    "median_price_usd": 24,
    "tranco_rank": 2000000,
    "has_subscriptions": "no",
    "has_mobile_app": "no",
    "employees": 40,
    "industry": "retail",
    "country": "us"
   },
   "lists": {
    "categories": [
     "toys"
    ]
   }
  },
  {
   "name": "Vector Books",
   "domain": "vector.example",
   "fields": {
    "platform": "prestashop",
    "product_count": 12,
    "median_price_usd": 14,
    "tranco_rank": 3500000,
    "has_subscriptions": "no",
    "has_mobile_app": "yes",
    "employees": 3,
    "industry": "retail",
    "country": "us"
   },
   "lists": {
    "categories": [
     "books"
    ]
   }
  }
 ],
 "education": [
  {
   "name": "Academics Unified",
   "domain": "academics.example",
   "fields": {
    "enrollment": 10000,
    "frl_share": 50,
    "recent_form_470_months": 6,
    "months_to_fiscal_year_start": 2,
    "control": "public",
    "industry": "education",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "teacher",
     "principal"
    ]
   }
  },
  {
   "name": "Beacon Schools",
   "domain": "beacon.example",
   "fields": {
    "enrollment": 15000,
    "frl_share": 30,
    "recent_form_470_months": 4,
    "months_to_fiscal_year_start": 4,
    "control": "public",
    "industry": "education",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "instructor",
     "dean"
    ]
   }
  },
  {
   "name": "Colonial District",
   "domain": "colonial.example",
   "fields": {
    "enrollment": 30000,
    "frl_share": 60,
    "recent_form_470_months": 10,
    "months_to_fiscal_year_start": 5,
    "control": "private for-profit",
    "industry": "education",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "administrator"
    ]
   }
  },
  {
   "name": "Delta Public",
   "domain": "delta.example",
   "fields": {
    "enrollment": 10000,
    "frl_share": 30,
    "recent_form_470_months": 18,
    "months_to_fiscal_year_start": 4,
    "control": "private for-profit",
    "industry": "education",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "teacher"
    ]
   }
  },
  {
   "name": "Eagle Academy",
   "domain": "eagle.example",
   "fields": {
    "enrollment": 1000,
    "frl_share": 50,
    "recent_form_470_months": 6,
    "months_to_fiscal_year_start": 8,
    "control": "private for-profit",
    "industry": "education",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "tutor"
    ]
   }
  },
  {
   "name": "Founders College",
   "domain": "founders.example",
   "fields": {
    "enrollment": 10000,
    "frl_share": 45,
    "recent_form_470_months": 18,
    "months_to_fiscal_year_start": 2,
    "control": "private for-profit",
    "industry": "education",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "professor"
    ]
   }
  },
  {
   "name": "Gateway Learning",
   "domain": "gateway.example",
   "fields": {
    "enrollment": 1000,
    "frl_share": 30,
    "recent_form_470_months": 5,
    "months_to_fiscal_year_start": 2,
    "control": "private nonprofit",
    "industry": "education",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "counselor"
    ]
   }
  },
  {
   "name": "Horizon Institute",
   "domain": "horizon.example",
   "fields": {
    "enrollment": 1000,
    "frl_share": 30,
    "recent_form_470_months": 18,
    "months_to_fiscal_year_start": 2,
    "control": "private for-profit",
    "industry": "education",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "staff"
    ]
   }
  },
  {
   "name": "Innovation Prep",
   "domain": "innovation.example",
   "fields": {
    "enrollment": 10000,
    "frl_share": 30,
    "recent_form_470_months": 24,
    "months_to_fiscal_year_start": 2,
    "control": "private for-profit",
    "industry": "education",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "teacher"
    ]
   }
  },
  {
   "name": "Juris University",
   "domain": "juris.example",
   "fields": {
    "enrollment": 1000,
    "frl_share": 50,
    "recent_form_470_months": 24,
    "months_to_fiscal_year_start": 2,
    "control": "private for-profit",
    "industry": "education",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "lecturer"
    ]
   }
  },
  {
   "name": "Keystone Schools",
   "domain": "keystone.example",
   "fields": {
    "enrollment": 1000,
    "frl_share": 30,
    "recent_form_470_months": 24,
    "months_to_fiscal_year_start": 4,
    "control": "private for-profit",
    "industry": "education",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "aide"
    ]
   }
  },
  {
   "name": "Liberty District",
   "domain": "liberty.example",
   "fields": {
    "enrollment": 1000,
    "frl_share": 30,
    "recent_form_470_months": 24,
    "months_to_fiscal_year_start": 2,
    "control": "public",
    "industry": "education",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "worker"
    ]
   }
  }
 ],
 "energy": [
  {
   "name": "Aura Power",
   "domain": "aura.example",
   "fields": {
    "ownership": "Investor Owned",
    "customers": 50000,
    "queued_mw": 80,
    "solar_permits_quarter": 5,
    "nabcep_certified": "no",
    "industry": "energy",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "grid engineer"
    ]
   }
  },
  {
   "name": "Beacon Cooperative",
   "domain": "beacon.example",
   "fields": {
    "ownership": "Cooperative",
    "customers": 250000,
    "queued_mw": 10,
    "solar_permits_quarter": 35,
    "nabcep_certified": "yes",
    "industry": "energy",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "solar installer"
    ]
   }
  },
  {
   "name": "Current Grid",
   "domain": "current.example",
   "fields": {
    "ownership": "Investor Owned",
    "customers": 100000,
    "queued_mw": 100,
    "solar_permits_quarter": 50,
    "nabcep_certified": "no",
    "industry": "energy",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "analyst"
    ]
   }
  },
  {
   "name": "Dynamo Electric",
   "domain": "dynamo.example",
   "fields": {
    "ownership": "Cooperative",
    "customers": 15000,
    "queued_mw": 10,
    "solar_permits_quarter": 5,
    "nabcep_certified": "no",
    "industry": "energy",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "lineworker trainee"
    ]
   }
  },
  {
   "name": "Electron Utilities",
   "domain": "electron.example",
   "fields": {
    "ownership": "Municipal",
    "customers": 50000,
    "queued_mw": 60,
    "solar_permits_quarter": 10,
    "nabcep_certified": "yes",
    "industry": "energy",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "clerk"
    ]
   }
  },
  {
   "name": "Frontier Energy",
   "domain": "frontier.example",
   "fields": {
    "ownership": "Investor Owned",
    "customers": 5000,
    "queued_mw": 60,
    "solar_permits_quarter": 5,
    "nabcep_certified": "yes",
    "industry": "energy",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "manager"
    ]
   }
  },
  {
   "name": "Greenway Solar",
   "domain": "greenway.example",
   "fields": {
    "ownership": "Private",
    "customers": 100000,
    "queued_mw": 55,
    "solar_permits_quarter": 10,
    "nabcep_certified": "no",
    "industry": "energy",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "technician"
    ]
   }
  },
  {
   "name": "Helix Power",
   "domain": "helix.example",
   "fields": {
    "ownership": "Cooperative",
    "customers": 5000,
    "queued_mw": 10,
    "solar_permits_quarter": 5,
    "nabcep_certified": "no",
    "industry": "energy",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "grid operator"
    ]
   }
  },
  {
   "name": "Ion Utilities",
   "domain": "ion.example",
   "fields": {
    "ownership": "Private",
    "customers": 50000,
    "queued_mw": 5,
    "solar_permits_quarter": 2,
    "nabcep_certified": "yes",
    "industry": "energy",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "sales"
    ]
   }
  },
  {
   "name": "Joule Energy",
   "domain": "joule.example",
   "fields": {
    "ownership": "Investor Owned",
    "customers": 2000,
    "queued_mw": 0,
    "solar_permits_quarter": 0,
    "nabcep_certified": "yes",
    "industry": "energy",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "support"
    ]
   }
  },
  {
   "name": "Kinetic Co-op",
   "domain": "kinetic.example",
   "fields": {
    "ownership": "Cooperative",
    "customers": 1000,
    "queued_mw": 0,
    "solar_permits_quarter": 0,
    "nabcep_certified": "no",
    "industry": "energy",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "intern"
    ]
   }
  },
  {
   "name": "Lumens Municipal",
   "domain": "lumens.example",
   "fields": {
    "ownership": "Government",
    "customers": 500,
    "queued_mw": 0,
    "solar_permits_quarter": 0,
    "nabcep_certified": "no",
    "industry": "energy",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "consultant"
    ]
   }
  }
 ],
 "professional-services": [
  {
   "name": "Apex Legal Partners",
   "domain": "apex.example",
   "fields": {
    "professionals": 120,
    "offices": 5,
    "partner_tier": "elite",
    "pe_backed": "yes",
    "industry": "legal",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "Senior Associate",
     "Tax Partner",
     "Litigation Lead",
     "Legal Assistant"
    ]
   }
  },
  {
   "name": "Vanguard Consulting Group",
   "domain": "vanguard.example",
   "fields": {
    "professionals": 85,
    "offices": 3,
    "partner_tier": "platinum",
    "pe_backed": "yes",
    "industry": "consulting",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "Analyst",
     "Manager"
    ]
   }
  },
  {
   "name": "Meridian Accounting Firm",
   "domain": "meridian.example",
   "fields": {
    "professionals": 50,
    "offices": 2,
    "partner_tier": "gold",
    "pe_backed": "",
    "industry": "accounting",
    "country": "us"
   },
   "lists": {
    "jobs": []
   }
  },
  {
   "name": "Beacon Advisory",
   "domain": "beacon.example",
   "fields": {
    "professionals": 45,
    "offices": 1,
    "partner_tier": "standard",
    "pe_backed": "",
    "industry": "advisory",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "Consultant",
     "Director",
     "Associate",
     "Intern"
    ]
   }
  },
  {
   "name": "Crestline Partners",
   "domain": "crestline.example",
   "fields": {
    "professionals": 8,
    "offices": 3,
    "partner_tier": "gold",
    "pe_backed": "yes",
    "industry": "professional services",
    "country": "us"
   },
   "lists": {
    "jobs": []
   }
  },
  {
   "name": "Delta Law Group",
   "domain": "delta.example",
   "fields": {
    "professionals": 30,
    "offices": 2,
    "partner_tier": "standard",
    "pe_backed": "",
    "industry": "legal",
    "country": "us"
   },
   "lists": {
    "jobs": []
   }
  },
  {
   "name": "Nexus Consulting",
   "domain": "nexus.example",
   "fields": {
    "professionals": 5,
    "offices": 2,
    "partner_tier": "standard",
    "pe_backed": "",
    "industry": "consulting",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "Open Role 1",
     "Open Role 2",
     "Open Role 3"
    ]
   }
  },
  {
   "name": "Summit Tax Services",
   "domain": "summit.example",
   "fields": {
    "professionals": 6,
    "offices": 2,
    "partner_tier": "standard",
    "pe_backed": "yes",
    "industry": "accounting",
    "country": "us"
   },
   "lists": {
    "jobs": []
   }
  },
  {
   "name": "Pioneer Design Agency",
   "domain": "pioneer.example",
   "fields": {
    "professionals": 25,
    "offices": 1,
    "partner_tier": "standard",
    "pe_backed": "",
    "industry": "design",
    "country": "us"
   },
   "lists": {
    "jobs": []
   }
  },
  {
   "name": "Zenith Marketing",
   "domain": "zenith.example",
   "fields": {
    "professionals": 4,
    "offices": 1,
    "partner_tier": "standard",
    "pe_backed": "",
    "industry": "marketing",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "Copywriter",
     "Designer",
     "Account Exec"
    ]
   }
  },
  {
   "name": "Horizon Engineering Consultants",
   "domain": "horizon.example",
   "fields": {
    "professionals": 7,
    "offices": 2,
    "partner_tier": "standard",
    "pe_backed": "",
    "industry": "engineering",
    "country": "us"
   },
   "lists": {
    "jobs": []
   }
  },
  {
   "name": "Alpha Creative Studio",
   "domain": "alpha.example",
   "fields": {
    "professionals": 3,
    "offices": 1,
    "partner_tier": "standard",
    "pe_backed": "",
    "industry": "creative",
    "country": "us"
   },
   "lists": {
    "jobs": []
   }
  }
 ],
 "hospitality": [
  {
   "name": "Amberwood Hotels & Resorts",
   "domain": "amberwood.example",
   "fields": {
    "locations": 15,
    "days_to_opening": 30,
    "liquor_license_type": "full on-premises license",
    "inspection_critical_violations": 2,
    "rooms_or_seats": 150,
    "industry": "hospitality",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "executive chef",
     "general manager"
    ]
   }
  },
  {
   "name": "Bayside Dining Group",
   "domain": "bayside.example",
   "fields": {
    "locations": 8,
    "days_to_opening": 45,
    "liquor_license_type": "class c on-premises",
    "inspection_critical_violations": 0,
    "rooms_or_seats": 90,
    "industry": "hospitality",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "line cook"
    ]
   }
  },
  {
   "name": "Crescent Culinary",
   "domain": "crescent.example",
   "fields": {
    "locations": 12,
    "days_to_opening": 180,
    "liquor_license_type": "full on-premises permit",
    "inspection_critical_violations": 1,
    "rooms_or_seats": 60,
    "industry": "hospitality",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "head chef"
    ]
   }
  },
  {
   "name": "Downtown Bistro",
   "domain": "downtown.example",
   "fields": {
    "locations": 10,
    "days_to_opening": 150,
    "liquor_license_type": "beer and wine only",
    "inspection_critical_violations": 1,
    "rooms_or_seats": 50,
    "industry": "hospitality",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "opening crew lead"
    ]
   }
  },
  {
   "name": "Elevation Lodge",
   "domain": "elevation.example",
   "fields": {
    "locations": 2,
    "days_to_opening": 15,
    "liquor_license_type": "full on-premises bar",
    "inspection_critical_violations": 0,
    "rooms_or_seats": 40,
    "industry": "hospitality",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "front desk"
    ]
   }
  },
  {
   "name": "Harborview Taverns",
   "domain": "harborview.example",
   "fields": {
    "locations": 6,
    "days_to_opening": 120,
    "liquor_license_type": "on-premises tavern",
    "inspection_critical_violations": 0,
    "rooms_or_seats": 85,
    "industry": "hospitality",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "bartender"
    ]
   }
  },
  {
   "name": "Summit Hospitality",
   "domain": "summit.example",
   "fields": {
    "locations": 4,
    "days_to_opening": -30,
    "liquor_license_type": "beer wine only",
    "inspection_critical_violations": 0,
    "rooms_or_seats": 50,
    "industry": "hospitality",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "server"
    ]
   }
  },
  {
   "name": "Pinecrest Eatery",
   "domain": "pinecrest.example",
   "fields": {
    "locations": 1,
    "days_to_opening": 10,
    "liquor_license_type": "none",
    "inspection_critical_violations": 0,
    "rooms_or_seats": 30,
    "industry": "hospitality",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "dishwasher"
    ]
   }
  },
  {
   "name": "Meadowbrook Cafe",
   "domain": "meadowbrook.example",
   "fields": {
    "locations": 15,
    "days_to_opening": 200,
    "liquor_license_type": "none",
    "inspection_critical_violations": 0,
    "rooms_or_seats": 40,
    "industry": "hospitality",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "barista"
    ]
   }
  },
  {
   "name": "Oakridge Diner",
   "domain": "oakridge.example",
   "fields": {
    "locations": 1,
    "days_to_opening": 180,
    "liquor_license_type": "none",
    "inspection_critical_violations": 1,
    "rooms_or_seats": 35,
    "industry": "hospitality",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "cook"
    ]
   }
  },
  {
   "name": "Riverfront Grill",
   "domain": "riverfront.example",
   "fields": {
    "locations": 2,
    "days_to_opening": 150,
    "liquor_license_type": "on-premises patio",
    "inspection_critical_violations": 0,
    "rooms_or_seats": 45,
    "industry": "hospitality",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "host"
    ]
   }
  },
  {
   "name": "Sunset Pizzeria",
   "domain": "sunset.example",
   "fields": {
    "locations": 1,
    "days_to_opening": 250,
    "liquor_license_type": "none",
    "inspection_critical_violations": 0,
    "rooms_or_seats": 25,
    "industry": "hospitality",
    "country": "us"
   },
   "lists": {
    "jobs": [
     "delivery driver"
    ]
   }
  }
 ],
 "nonprofits": [
  {
   "name": "BrightHope",
   "domain": "bright.example",
   "fields": {
    "total_revenue_usd": 5000000,
    "revenue_growth_3y_pct": 20,
    "subsection": "501(c)(3) public charity",
    "employees": 50,
    "contributions_share": 75,
    "years_since_ruling": 5,
    "industry": "nonprofit",
    "country": "us"
   },
   "lists": {
    "programs": [
     "outreach",
     "support"
    ]
   }
  },
  {
   "name": "CommunityReach",
   "domain": "community.example",
   "fields": {
    "total_revenue_usd": 10000000,
    "revenue_growth_3y_pct": 15,
    "subsection": "501(c)(3)",
    "employees": 200,
    "contributions_share": 40,
    "years_since_ruling": 2,
    "industry": "nonprofit",
    "country": "us"
   },
   "lists": {
    "programs": [
     "advocacy"
    ]
   }
  },
  {
   "name": "GlobalAid",
   "domain": "global.example",
   "fields": {
    "total_revenue_usd": 3000000,
    "revenue_growth_3y_pct": 25,
    "subsection": "501(c)(3) educational",
    "employees": 80,
    "contributions_share": 30,
    "years_since_ruling": 6,
    "industry": "nonprofit",
    "country": "us"
   },
   "lists": {
    "programs": [
     "relief"
    ]
   }
  },
  {
   "name": "ActionFund",
   "domain": "action.example",
   "fields": {
    "total_revenue_usd": 2000000,
    "revenue_growth_3y_pct": 10,
    "subsection": "501(c)(3)",
    "employees": 5,
    "contributions_share": 50,
    "years_since_ruling": 1,
    "industry": "nonprofit",
    "country": "us"
   },
   "lists": {
    "programs": [
     "grants"
    ]
   }
  },
  {
   "name": "CareNetwork",
   "domain": "care.example",
   "fields": {
    "total_revenue_usd": 500000,
    "revenue_growth_3y_pct": 20,
    "subsection": "501(c)(3)",
    "employees": 30,
    "contributions_share": 20,
    "years_since_ruling": 4,
    "industry": "nonprofit",
    "country": "us"
   },
   "lists": {
    "programs": [
     "care"
    ]
   }
  },
  {
   "name": "DirectAction",
   "domain": "direct.example",
   "fields": {
    "total_revenue_usd": 15000000,
    "revenue_growth_3y_pct": 8,
    "subsection": "501(c)(3)",
    "employees": 45,
    "contributions_share": 30,
    "years_since_ruling": 2,
    "industry": "nonprofit",
    "country": "us"
   },
   "lists": {
    "programs": [
     "direct"
    ]
   }
  },
  {
   "name": "Empower",
   "domain": "empower.example",
   "fields": {
    "total_revenue_usd": 800000,
    "revenue_growth_3y_pct": 22,
    "subsection": "501(c)(3)",
    "employees": 15,
    "contributions_share": 40,
    "years_since_ruling": 1,
    "industry": "nonprofit",
    "country": "us"
   },
   "lists": {
    "programs": [
     "youth"
    ]
   }
  },
  {
   "name": "Foundation",
   "domain": "foundation.example",
   "fields": {
    "total_revenue_usd": 500000,
    "revenue_growth_3y_pct": 5,
    "subsection": "501(c)(4)",
    "employees": 5,
    "contributions_share": 20,
    "years_since_ruling": 1,
    "industry": "nonprofit",
    "country": "us"
   },
   "lists": {
    "programs": [
     "general"
    ]
   }
  },
  {
   "name": "GreenEarth",
   "domain": "green.example",
   "fields": {
    "total_revenue_usd": 200000,
    "revenue_growth_3y_pct": 10,
    "subsection": "501(c)(3)",
    "employees": 4,
    "contributions_share": 10,
    "years_since_ruling": 2,
    "industry": "nonprofit",
    "country": "us"
   },
   "lists": {
    "programs": [
     "environment"
    ]
   }
  },
  {
   "name": "HopeCenter",
   "domain": "hope.example",
   "fields": {
    "total_revenue_usd": 450000,
    "revenue_growth_3y_pct": 12,
    "subsection": "501(c)(3)",
    "employees": 8,
    "contributions_share": 30,
    "years_since_ruling": 1,
    "industry": "nonprofit",
    "country": "us"
   },
   "lists": {
    "programs": [
     "community"
    ]
   }
  },
  {
   "name": "KindnessCorp",
   "domain": "kindness.example",
   "fields": {
    "total_revenue_usd": 600000,
    "revenue_growth_3y_pct": 5,
    "subsection": "501(c)(3)",
    "employees": 6,
    "contributions_share": 15,
    "years_since_ruling": 0,
    "industry": "nonprofit",
    "country": "us"
   },
   "lists": {
    "programs": [
     "charity"
    ]
   }
  },
  {
   "name": "UnityFund",
   "domain": "unity.example",
   "fields": {
    "total_revenue_usd": 900000,
    "revenue_growth_3y_pct": 8,
    "subsection": "501(c)(3)",
    "employees": 9,
    "contributions_share": 25,
    "years_since_ruling": 2,
    "industry": "nonprofit",
    "country": "us"
   },
   "lists": {
    "programs": [
     "unity"
    ]
   }
  }
 ]
};
