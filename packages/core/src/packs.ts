import type { ScoringConfig } from "./types";
import type { Template } from "./drafts";
import type { FeatureDef } from "./lookalike";
import { AUDIENCE_PACKS, INDUSTRY_PACKS, INFRA_PLAYBOOK, tiersFor, type PackDef, type PackMeta } from "./industry-packs";

export interface Pack extends Partial<PackMeta> {
  id: string;
  name: string;
  emoji: string;
  blurb: string;
  sources: string[];
  scoring: ScoringConfig;
  templates: Template[];
  sequence: Template[];
  lookalike: FeatureDef[];
}

const genericTemplates: Template[] = [
  {
    id: "hiring", label: "Hiring signal", when: { list: "jobs" },
    subject: "{{name}} is hiring: {{list:jobs}}",
    body: "Hi {{first_name | there}},\n\nSaw {{name}} is hiring for {{list:jobs}}. Teams that grow that function usually hit the same wall: {{pain | [hypothesis: the pain this role exists to fix]}}.\n\n{{product}} {{valueProp}}.\n\nWorth a 15-minute look?",
  },
  {
    id: "stack", label: "Tech stack", when: { list: "tech" },
    subject: "{{product}} + {{list:tech}}",
    body: "Hi {{first_name | there}},\n\nLooks like {{name}} runs {{list:tech}}. {{product}} plugs in next to that stack: {{valueProp}}.\n\nOpen to a quick comparison?",
  },
  {
    id: "default", label: "Default",
    subject: "Idea for {{name}}",
    body: "Hi {{first_name | there}},\n\n{{product}} {{valueProp}}. Teams like {{name}} use it to {{outcome | [hypothesis: the outcome they care about]}}.\n\nIs this on your radar this quarter?",
  },
];

const genericSequence: Template[] = [
  { id: "s1", label: "1 · Trigger", subject: "Idea for {{name}}", body: "Hi {{first_name | there}},\n\n{{why}}. That's usually when {{product}} helps most: {{valueProp}}.\n\nWorth a look?" },
  { id: "s2", label: "2 · Proof", subject: "Re: Idea for {{name}}", body: "Hi {{first_name | there}},\n\nOne data point: {{proof | [verify: a real, approved proof point]}}.\n\nHappy to share how." },
  { id: "s3", label: "3 · Question", subject: "Quick question", body: "Hi {{first_name | there}},\n\nHow is {{name}} handling {{pain | [hypothesis: the pain]}} today?" },
  { id: "s4", label: "4 · Resource", subject: "Something useful", body: "Hi {{first_name | there}},\n\nNo pitch: {{resource | [verify: a guide or checklist worth sending]}}.\n\nHope it helps." },
  { id: "s5", label: "5 · Close", subject: "Close the loop?", body: "Hi {{first_name | there}},\n\nI'll stop here. If {{product}} becomes relevant, just reply and I'll pick it up." },
];

const BASE_PACKS: Pack[] = [
  {
    id: "generic-b2b",
    name: "Startup or B2B company",
    emoji: "🚀",
    blurb: "Size, industry, hiring and stack signals. Works with any CSV.",
    sources: ["dns", "jobs", "wikidata"],
    scoring: {
      name: "Any B2B",
      tiers: { A: 0, B: 0 }, // set from the rules below (tiersFor)
      rules: [
        { id: "emp-sweet", label: "Sweet-spot size (50–1000)", field: "employees", op: "between", value: [50, 1000], points: 25 },
        { id: "emp-small", label: "Small (10–49)", field: "employees", op: "between", value: [10, 49], points: 10 },
        { id: "industry", label: "Target industry", field: "industry", op: "in", value: ["software", "saas", "fintech", "logistics", "manufacturing"], points: 20 },
        { id: "country", label: "Home market", field: "country", op: "in", value: ["us", "united states", "usa"], points: 10 },
        { id: "hiring", label: "Hiring right now", field: "jobs", op: "listCount", value: 1, points: 15 },
        { id: "hiring-lots", label: "Hiring 10+ roles", field: "jobs", op: "listCount", value: 10, points: 10 },
        { id: "stack", label: "Uses a modern SaaS stack", field: "tech", op: "listCount", value: 3, points: 10 },
        { id: "site", label: "Has a website", field: "domain", op: "exists", points: 5 },
        { id: "personal", label: "Personal or free-mail domain", field: "domain", op: "in", value: ["gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "icloud.com"], points: -50 },
      ],
      overrides: [
        { tier: "ENTERPRISE", label: "10,000+ employees: route to enterprise motion", rule: { field: "employees", op: "gte", value: 10000 } },
      ],
    },
    templates: genericTemplates,
    sequence: genericSequence,
    lookalike: [
      { field: "employees", buckets: [10, 50, 200, 1000, 5000] },
      { field: "industry" },
      { field: "country" },
      { field: "tech", list: true },
    ],
  },
  {
    id: "saas",
    name: "Engineering or dev tools",
    emoji: "⚡",
    blurb: "GitHub activity, engineering hiring and DNS-detected tools.",
    sources: ["dns", "jobs", "github", "hn"],
    scoring: {
      name: "SaaS",
      tiers: { A: 0, B: 0 }, // set from the rules below (tiersFor)
      rules: [
        { id: "eng-hiring", label: "Hiring engineers", field: "jobs", op: "listHas", value: ["engineer", "developer", "sre", "devops", "platform"], points: 25 },
        { id: "gh-active", label: "Active on GitHub (10+ public repos)", field: "github_repos", op: "gte", value: 10, points: 15 },
        { id: "gh-stars", label: "Popular open source (1k+ stars)", field: "github_stars", op: "gte", value: 1000, points: 10 },
        { id: "hn", label: "In the news on Hacker News", field: "mentions", op: "listCount", value: 1, points: 10 },
        { id: "google", label: "Google Workspace", field: "tech", op: "listHas", value: ["google workspace"], points: 5 },
        { id: "hubspot", label: "HubSpot user", field: "tech", op: "listHas", value: ["hubspot"], points: 5 },
        { id: "atlassian", label: "Atlassian user", field: "tech", op: "listHas", value: ["atlassian"], points: 5 },
        { id: "emp", label: "20–2000 employees", field: "employees", op: "between", value: [20, 2000], points: 20 },
      ],
      overrides: [{ tier: "ENTERPRISE", label: "5,000+ employees", rule: { field: "employees", op: "gte", value: 5000 } }],
    },
    templates: genericTemplates,
    sequence: genericSequence,
    lookalike: [{ field: "employees", buckets: [20, 100, 500, 2000] }, { field: "tech", list: true }, { field: "github_repos", buckets: [1, 10, 50] }],
  },
  {
    id: "infra-network",
    name: "Telecom, ISPs & data centers",
    emoji: "🛰️",
    blurb: "PeeringDB footprint, port speeds and growth. Built from a real hardware GTM playbook.",
    sources: ["peeringdb", "dns"],
    scoring: {
      name: "Infra",
      tiers: { A: 0, B: 0 }, // set from the rules below (tiersFor)
      rules: [
        { id: "nsp", label: "Network type: NSP", field: "net_type", op: "eq", value: "NSP", points: 25 },
        { id: "isp", label: "Network type: ISP / Content / Enterprise / R&E / Data center", field: "net_type", op: "in", value: ["Cable/DSL/ISP", "Content", "Enterprise", "Educational/Research", "Data center"], points: 20 },
        { id: "gov", label: "Network type: Government / Non-profit", field: "net_type", op: "in", value: ["Government", "Non-Profit"], points: 10 },
        { id: "fp-l", label: "Footprint: 10+ IX/facilities", field: "footprint", op: "gte", value: 10, points: 20 },
        { id: "fp-m", label: "Footprint: 3–9 IX/facilities", field: "footprint", op: "between", value: [3, 9], points: 15 },
        { id: "fp-s", label: "Footprint: 1–2 IX/facilities", field: "footprint", op: "between", value: [1, 2], points: 5 },
        { id: "new-port", label: "New IX port in last 180 days", field: "new_ports", op: "gte", value: 1, points: 20 },
        { id: "new-3", label: "3+ new IX ports", field: "new_ports", op: "gte", value: 3, points: 5 },
        { id: "100g", label: "Has a 100G port", field: "max_port_g", op: "gte", value: 100, points: 10 },
        { id: "400g", label: "Has a 400G port", field: "max_port_g", op: "gte", value: 400, points: 10 },
        { id: "site", label: "Has a website", field: "domain", op: "exists", points: 5 },
        { id: "personal", label: "Looks like a personal/hobby network", field: "personal", op: "truthy", points: -50 },
        { id: "hyper", label: "Hyperscale traffic", field: "traffic", op: "contains", value: "Tbps", points: -30 },
      ],
      overrides: [
        { tier: "ENTERPRISE", label: "100+ IX/facilities: enterprise motion", rule: { field: "footprint", op: "gte", value: 100 } },
        { tier: "ENTERPRISE", label: "2+ Tbps of ports: enterprise motion", rule: { field: "total_port_g", op: "gte", value: 2000 } },
        { tier: "OFFSHORE", label: "Most IX ports outside home market", rule: { field: "home_port_share", op: "lte", value: 0.25 } },
      ],
    },
    templates: [
      { id: "port", label: "New port", when: { field: "new_ports", present: true }, subject: "{{name}}'s new IX ports", body: "Hi {{first_name | there}},\n\nNoticed {{name}} turned up new ports recently ({{why}}). {{product}} {{valueProp}}.\n\nWant a quote for the optics?" },
      ...genericTemplates.slice(-1),
    ],
    sequence: genericSequence,
    lookalike: [{ field: "net_type" }, { field: "footprint", buckets: [1, 3, 10, 30] }, { field: "max_port_g", buckets: [10, 100, 400] }, { field: "country" }],
  },
];

const fromDef = (d: PackDef): Pack => ({
  ...d,
  scoring: { name: d.name, tiers: tiersFor(d.rules), rules: d.rules, overrides: d.overrides ?? [] },
  templates: d.templates ?? genericTemplates,
  sequence: genericSequence,
});

const META: Record<string, PackMeta> = {
  "generic-b2b": { group: "you", channels: ["Email", "LinkedIn", "Warm intros", "Events"], personas: ["Founder/CEO", "Department head", "Operations lead"], compliance: ["US cold email: CAN-SPAM", "EU/UK: lawful basis and Art. 14 notice"], look: [] },
  saas: { group: "you", channels: ["Email", "LinkedIn", "Slack and Discord communities", "Hacker News", "Product Hunt", "GitHub", "Cloud marketplaces", "Integration partners"], personas: ["Founder/CEO", "CTO", "VP Engineering", "Head of Platform/DevOps", "Head of RevOps", "CISO"], compliance: ["US cold email: CAN-SPAM", "No email harvesting from GitHub (AUP)", "No LinkedIn scraping"], look: [
    { source: "GitHub API", what: "Org repos and activity", auth: "none", browser: true, url: "https://api.github.com/orgs/{org}/repos" },
    { source: "npm / PyPI", what: "Published packages", auth: "none", browser: true, url: "https://registry.npmjs.org/{pkg}" },
    { source: "SEC EDGAR", what: "Form D raises", auth: "none", browser: true, url: "https://data.sec.gov/submissions/CIK{cik10}.json" },
  ] },
  "infra-network": { group: "sell", channels: [], personas: [], compliance: [], look: [] },
};

/** Every pack gets the same cutoffs rule as the guide: A at 55% of the highest reachable score, B at 35%. */
const withTiers = <T extends Pick<Pack, "scoring">>(p: T): T => ({ ...p, scoring: { ...p.scoring, tiers: tiersFor(p.scoring.rules) } });

export const PACKS: Pack[] = [
  ...BASE_PACKS.slice(0, 2).map((p) => withTiers({ ...p, ...META[p.id] })),
  ...AUDIENCE_PACKS.map(fromDef),
  withTiers({ ...BASE_PACKS[2]!, ...META["infra-network"], ...INFRA_PLAYBOOK }),
  ...INDUSTRY_PACKS.map(fromDef),
];

export const getPack = (id: string) => PACKS.find((p) => p.id === id) ?? PACKS[0]!;
