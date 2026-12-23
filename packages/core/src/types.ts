export type FieldValue = string | number | boolean | null | undefined;

export interface Account {
  id: string;
  name: string;
  domain?: string;
  /** Free-form attributes: from CSV columns, sources, or manual edits. */
  fields: Record<string, FieldValue>;
  /** Lists collected by sources, e.g. tech stack, open roles, subdomains. */
  lists?: Record<string, string[]>;
  contacts?: Contact[];
  /** Saved from Find or imported on Prospects: someone to win, not a company of yours. */
  prospect?: boolean;
  updatedAt?: string;
}

export interface Contact {
  name?: string;
  title?: string;
  email?: string;
  /** Role inboxes and technical/NOC contacts must never be marketed to. */
  kind?: "person" | "role" | "technical";
}

export type Op =
  | "eq" | "neq" | "in" | "gte" | "lte" | "between"
  | "exists" | "missing" | "contains" | "truthy" | "listHas" | "listCount";

export interface Rule {
  id: string;
  label: string;
  field: string;
  op: Op;
  value?: FieldValue | FieldValue[];
  /** For listCount: the minimum count. For between: [min, max]. */
  points: number;
  enabled?: boolean;
}

export type Tier = "A" | "B" | "C";
export type OverrideTier = "CUSTOMER" | "CHECK" | "EXCLUDED" | "OFFSHORE" | "ENTERPRISE";

export interface OverrideRule {
  tier: Exclude<OverrideTier, "CUSTOMER" | "CHECK" | "EXCLUDED">;
  label: string;
  rule: Omit<Rule, "points" | "label" | "id"> & { label?: string };
}

export interface ScoringConfig {
  name: string;
  rules: Rule[];
  tiers: { A: number; B: number };
  overrides: OverrideRule[];
}

export interface ScoredAccount {
  account: Account;
  /** Rule points added up. Decides the group. */
  score: number;
  /** The score people see, 0 to 99: A is 80 and up, B 50 to 79, C below 50. */
  fit: number;
  tier: Tier | OverrideTier;
  /** What the score alone says. Set for customers and maybes, whose tier says that instead. */
  grade?: Tier;
  why: string[];
  blend?: number;
  lookalikePct?: number;
  matchedCustomer?: string;
}

export interface LogEntry {
  at: string; // ISO date
  kind: "decision" | "weight" | "note" | "open";
  text: string;
}
