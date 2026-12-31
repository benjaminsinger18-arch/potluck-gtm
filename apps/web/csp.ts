/** Every host the app may ever talk to. The runtime firewall narrows this to what the user turned on. */
export const CONNECT_HOSTS = [
  "https://api.anthropic.com", "https://api.openai.com", "https://generativelanguage.googleapis.com",
  "https://openrouter.ai", "https://api.groq.com", "https://api.mistral.ai",
  "https://api.x.ai", "https://api.deepseek.com", "https://api.cerebras.ai", "https://api.together.xyz", "https://api.cohere.ai", "https://api.moonshot.ai",
  "http://localhost:11434", "http://127.0.0.1:11434", "http://localhost:1234", "http://127.0.0.1:1234",
  "http://127.0.0.1:4777", "http://localhost:4777",
  "https://cloudflare-dns.com", "https://boards-api.greenhouse.io", "https://api.lever.co", "https://api.ashbyhq.com", "https://api.smartrecruiters.com", "https://apply.workable.com", "https://echodata.epa.gov", "https://api.nsf.gov", "https://ares.gov.cz", "https://vpic.nhtsa.dot.gov", "https://data.transportation.gov", "https://huggingface.co",
  "https://api.github.com", "https://hn.algolia.com", "https://query.wikidata.org", "https://www.peeringdb.com", "https://crt.sh",
  "https://api.gleif.org", "https://rdap.verisign.com", "https://tranco-list.eu", "https://recherche-entreprises.api.gouv.fr", "https://data.brreg.no", "https://avoindata.prh.fi", "https://wikimedia.org", "https://registry.npmjs.org", "https://www.saferproducts.gov", "https://rdap.publicinterestregistry.org", "https://itunes.apple.com", "https://api.fda.gov", "https://clinicaltrials.gov",
  // Find and Market
  "https://photon.komoot.io", "https://nominatim.openstreetmap.org", "https://overpass-api.de", "https://api.openbrewerydb.org", "https://api.fdic.gov",
  "https://api.data.gov", "https://api.usaspending.gov", "https://datahub.usac.org", "https://api.gdeltproject.org", "https://api.datausa.io", "https://api.worldbank.org",
  "https://data.wa.gov", "https://data.oregon.gov", "https://data.texas.gov", "https://data.cityofnewyork.us", "https://health.data.ny.gov",
];

export function cspFor(extra: string[] = []): string {
  return [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self' ${[...CONNECT_HOSTS, ...extra].join(" ")}`,
    "frame-src 'self'", // the Guide runs the sample in a window
    "manifest-src 'self'",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");
}
