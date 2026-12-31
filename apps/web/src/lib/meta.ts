export const REPO_URL = "https://github.com/benjaminsinger18-arch/potluck-gtm";
/** Set at build time, when the site has its own small server with a mailbox to send from. */
declare const __RESET__: boolean;
/** Set at build time, when the site can pass lookups on to Apollo. */
declare const __RELAY__: boolean;
export const CAN_APOLLO: boolean = __RELAY__;
export const CAN_RESET: boolean = __RESET__;
export const VERSION = "0.1.38";
export const GUIDE_URL = `${REPO_URL}/blob/main/docs/guide.md`;

/** Guide section link, for the ⓘ buttons. */
export const DOCS = {
  about: "about", style: "your-style", setup: "setup-wizard-and-packs", password: "your-password-and-privacy", companies: "companies", prospects: "prospects", market: "market", find: "find", sources: "free-data-sources-find-info",
  ranking: "ranking", similar: "similar", changes: "changes", drafts: "drafts", playbook: "playbook", makers: "decision-makers", ai: "ai-providers", settings: "settings", security: "security-model",
} as const;
export type DocId = keyof typeof DOCS;
export const docUrl = (d: DocId) => `${GUIDE_URL}#${DOCS[d]}`;
