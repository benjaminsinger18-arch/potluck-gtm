export const REPO_URL = "https://github.com/benjaminsinger18-arch/potluck-gtm";
export const VERSION = "0.1.10";
export const GUIDE_URL = `${REPO_URL}/blob/main/docs/guide.md`;

/** Guide section link, for the ⓘ buttons. */
export const DOCS = {
  about: "about", setup: "setup-wizard-and-packs", password: "your-password-and-privacy", companies: "companies", market: "market", find: "find", sources: "free-data-sources-find-info",
  ranking: "ranking", similar: "similar", changes: "changes", drafts: "drafts", playbook: "playbook", ai: "ai-providers", settings: "settings", security: "security-model",
} as const;
export type DocId = keyof typeof DOCS;
export const docUrl = (d: DocId) => `${GUIDE_URL}#${DOCS[d]}`;
