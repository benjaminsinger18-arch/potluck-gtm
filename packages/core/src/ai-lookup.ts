import { buildMatcher, hostOf, norm, rootDomain, validDomain } from "./match";
import { stateByCode, stateByName } from "./regions";
import type { Account, FieldValue } from "./types";

/** Marks a company as looked up, with the date, so it isn't asked about twice. */
export const LOOKED_UP = "_src_ai";
export const NET_TYPES = ["NSP", "Cable/DSL/ISP", "Content", "Enterprise", "Educational/Research", "Government", "Non-Profit", "Data center"];

const has = (v: unknown) => v !== undefined && v !== null && v !== "";
/** A value by column name, whatever its capitals: "Country" and "country" are the same. */
const get = (a: Account, ...names: string[]) => { for (const n of names) for (const [k, v] of Object.entries(a.fields)) if (k.toLowerCase() === n && has(v)) return String(v); return ""; };

export const toLookUp = (accounts: Account[]) => accounts.filter((a) => a.name.trim() && !has(a.fields[LOOKED_UP]) && !(a.domain && (has(a.fields.employees) || has(a.fields.net_type))));

/** What is sent for each company: its name, website and place. Nothing else. */
export const lookupLines = (batch: Account[]) => batch.map((a, i) => {
  const place = [get(a, "city"), get(a, "state", "state/province"), get(a, "country")].filter(Boolean).join(", ");
  return `${i + 1}. ${a.name.replace(/\s+/g, " ").trim().slice(0, 100)}${a.domain ? ` | ${a.domain}` : ""}${place ? ` | ${place.slice(0, 80)}` : ""}`;
});

const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const unknown = /^(unknown|n\/?a|none|null|not found|not sure|-)$/i;

function facts(x: Record<string, unknown>): Record<string, FieldValue> {
  const out: Record<string, FieldValue> = {};
  const put = (k: string, v: FieldValue) => { if (has(v) && !(typeof v === "string" && unknown.test(v))) out[k] = v; };
  const staff = typeof x.employees === "number" ? x.employees : Number(text(x.employees, 40).replace(/[,\s]/g, "").match(/\d+/)?.[0] ?? NaN);
  if (Number.isFinite(staff) && staff >= 1 && staff < 5e6) put("employees", Math.round(staff));
  put("industry", text(x.industry, 40).toLowerCase());
  put("net_type", NET_TYPES.find((t) => t.toLowerCase() === text(x.net_type, 40).toLowerCase()));
  put("city", text(x.city, 60));
  put("state", (stateByCode(text(x.state, 40)) ?? stateByName(text(x.state, 40)))?.code);
  if (x.expanding === true || /^(yes|true)$/i.test(text(x.expanding, 10))) {
    put("expanding", "yes");
    put("news", text(x.news, 160));
  }
  const src = text(x.source, 300);
  if (/^https:\/\//i.test(src) && hostOf(src)) put("source", src);
  return out;
}

/** Fills blanks from the AI's answer. What is already there stays. Null when the answer holds no company from the batch. */
export function applyLookup(batch: Account[], answer: unknown, today: string): { accounts: Account[]; found: number } | null {
  const rows = (Array.isArray(answer) ? answer : (answer as { companies?: unknown } | null)?.companies) as Record<string, unknown>[] | undefined;
  if (!Array.isArray(rows)) return null;
  const by = new Map<number, Record<string, unknown>>();
  for (const r of rows) {
    if (!r || typeof r !== "object") continue;
    const n = Number(r.n), a = batch[n - 1];
    if (!a || (typeof r.name === "string" && norm(r.name) && norm(r.name) !== norm(a.name))) continue; // answered about another company
    by.set(n, r);
  }
  if (!by.size) return null;
  let found = 0;
  const accounts = batch.map((a, i) => {
    const r = by.get(i + 1);
    if (!r) return a;
    const fields: Account["fields"] = { ...a.fields, [LOOKED_UP]: today }, domain = a.domain || validDomain(text(r.website, 200)) || undefined;
    let any = domain !== a.domain;
    for (const [k, v] of Object.entries(facts(r))) if (!get(a, k)) { fields[k] = v; fields[`_src_${k}`] = "ai"; if (k !== "source") any = true; }
    if (any) found++;
    return { ...a, ...(domain ? { domain } : {}), fields, updatedAt: new Date().toISOString() };
  });
  return { accounts, found };
}

/** Set once Apollo was asked about a company, so credits aren't used on it twice. */
export const APOLLO_ASKED = "_src_apollo";
export const apolloDetails = (batch: Account[]) => batch.map((a) => ({ name: a.name, ...(a.domain ? { domain: a.domain } : {}) }));

/** Fills blanks from Apollo's answer. A result counts only when its website or name fits the company. */
export function applyApollo(batch: Account[], orgs: unknown[], today: string): { accounts: Account[]; found: number } {
  const left = orgs.filter((o): o is Record<string, unknown> => !!o && typeof o === "object");
  const rows = batch.flatMap((a, i) => {
    const same = buildMatcher([{ name: a.name, domain: a.domain }]);
    const site = (o: Record<string, unknown>) => (typeof o.primary_domain === "string" ? o.primary_domain : "");
    const at = [(o: Record<string, unknown>) => !!a.domain && rootDomain(site(o)) === rootDomain(a.domain), (o: Record<string, unknown>) => norm(String(o.name ?? "")) === norm(a.name), (o: Record<string, unknown>) => !a.domain && !!same(String(o.name ?? ""))]
      .map((f) => left.findIndex(f)).find((x) => x >= 0);
    if (at === undefined) return [];
    const o = left.splice(at, 1)[0]!;
    return [{ n: i + 1, website: site(o), employees: o.estimated_num_employees, industry: o.industry, city: o.city, state: o.state }];
  });
  const r = applyLookup(batch, rows, today) ?? { accounts: batch, found: 0 };
  return { found: r.found, accounts: r.accounts.map((a) => ({ ...a, fields: { ...a.fields, [APOLLO_ASKED]: today } })) };
}
