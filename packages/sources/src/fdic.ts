import { norm, rootDomain, type FieldValue } from "@potluck/core";
import type { Source, SourceContext } from "./types";
import { cachedJson } from "./types";

const API = "https://api.fdic.gov/banks";
type Rows = { data?: { data: Record<string, unknown> }[] } | null;
const BANKISH = /\b(?:bank|banks|banc|bancorp|bankers|banking|trust|savings|national association)\b/i;
const pct = (now: unknown, then: unknown) => (typeof now === "number" && typeof then === "number" && then > 0 ? Math.round(((now - then) / then) * 1000) / 10 : undefined);

type Change = { CHANGECODE?: number; EFFDATE?: string; OFF_PCITY?: string; OFF_PSTALP?: string; OUT_INSTNAME?: string };
const town = (c = "") => c.toLowerCase().replace(/(^|[\s.-])(\p{L})/gu, (_m, a: string, b: string) => a + b.toUpperCase()).replace(/\b(O|D)'(\p{L})(?=\p{L}{2})/gu, (_m, a: string, b: string) => `${a}'${b.toUpperCase()}`);

/** Branches opened and closed in the last year, and banks taken over in the last two: the best reasons to call one. */
async function branchNews(ctx: SourceContext, cert: number, fields: Record<string, FieldValue>): Promise<Record<string, string[]>> {
  const since = (days: number) => new Date(Date.now() - days * 864e5).toISOString().slice(0, 10), to = since(0);
  const ask = async (filters: string) => ((await cachedJson(ctx, `${API}/history?filters=${encodeURIComponent(filters)}&fields=CHANGECODE,EFFDATE,OFF_PCITY,OFF_PSTALP,OUT_INSTNAME&sort_by=EFFDATE&sort_order=DESC&limit=200`)) as { data?: { data: Change }[] } | null)?.data?.map((r) => r.data) ?? [];
  const [moves, deals] = await Promise.all([ask(`CERT:${cert} AND CHANGECODE:(711 OR 721) AND EFFDATE:[${since(365)} TO ${to}]`), ask(`SUR_CERT:${cert} AND CHANGECODE:223 AND EFFDATE:[${since(730)} TO ${to}]`)]);
  const opened = moves.filter((m) => m.CHANGECODE === 711), closed = moves.length - opened.length, deal = deals[0];
  if (opened.length) fields.branches_opened_1y = opened.length;
  if (closed) fields.branches_closed_1y = closed;
  if (deal?.EFFDATE) { fields.months_since_merger = Math.max(0, Math.round((Date.now() - Date.parse(deal.EFFDATE)) / 2629800000)); if (deal.OUT_INSTNAME) fields.acquired = deal.OUT_INSTNAME; }
  return opened.length ? { new_branches: opened.slice(0, 5).map((m) => `${town(m.OFF_PCITY)}, ${m.OFF_PSTALP ?? ""} (${(m.EFFDATE ?? "").slice(0, 10)})`) } : {};
}

/** Official numbers every US bank files each quarter. Free and open, no key. */
export const fdicSource: Source = {
  id: "fdic",
  label: "US bank facts (FDIC)",
  emoji: "🏦",
  blurb: "For US banks: staff, assets, profit, growth, branches opened, and banks they bought.",
  sends: "The bank's name or FDIC number, to the FDIC's public API. Companies that aren't banks are skipped.",
  hosts: ["api.fdic.gov"],
  browser: true,
  async run(a, ctx) {
    let cert = Number(a.fields.fdic_cert) || 0;
    if (!cert) {
      if (!BANKISH.test(`${a.name} ${a.fields.industry ?? ""} ${a.fields.segment ?? ""}`)) return {};
      const words = a.name.replace(/[^\p{L}\p{N} ]+/gu, " ").split(/\s+/).filter((w) => w.length > 1 && !/^(?:the|national|association|na|and|of)$/i.test(w)).slice(0, 4);
      if (!words.length) return {};
      const found = (await cachedJson(ctx, `${API}/institutions?search=${encodeURIComponent(`NAME:${words.join(" ")}`)}&filters=ACTIVE:1&fields=NAME,CERT,WEBADDR,STALP&limit=25`)) as Rows;
      // Many banks share a name, so the website has to match. Without one, the full name and the state.
      const rows = (found?.data ?? []).map((r) => r.data);
      const hit = a.domain ? rows.find((r) => rootDomain(String(r.WEBADDR ?? "")) === rootDomain(a.domain!)) : rows.filter((r) => norm(String(r.NAME)) === norm(a.name) && r.STALP === a.fields.state).slice(0, 2);
      const one = Array.isArray(hit) ? (hit.length === 1 ? hit[0] : undefined) : hit;
      cert = Number(one?.CERT) || 0;
      if (!cert) return {};
    }
    const rows = ((await cachedJson(ctx, `${API}/financials?filters=CERT:${cert}&fields=CERT,REPDTE,ASSET,DEP,NUMEMP,LNLSNET,LNCI,OFFDOM,EEFFR,ROA,NETINC,NCLNLSR&sort_by=REPDTE&sort_order=DESC&limit=5`)) as Rows)?.data?.map((r) => r.data) ?? [];
    const now = rows[0];
    if (!now) return {};
    const yearAgo = rows.find((r) => Number(r.REPDTE) === Number(now.REPDTE) - 10000);
    const fields: Record<string, FieldValue> = { fdic_cert: cert };
    const put = (k: string, v: unknown, by = 1) => { if (typeof v === "number" && Number.isFinite(v)) fields[k] = Math.round(v * by * 10) / 10; };
    put("employees", now.NUMEMP); put("total_assets_usd", now.ASSET, 1000); put("deposits_usd", now.DEP, 1000); put("offices", now.OFFDOM); put("cost_to_income_pct", now.EEFFR);
    put("business_loans_usd", now.LNCI, 1000); put("net_income_usd", now.NETINC, 1000); put("bad_loans_pct", now.NCLNLSR);
    if (typeof now.ROA === "number") fields.roa_pct = Math.round(now.ROA * 100) / 100;
    if (typeof now.LNCI === "number" && typeof now.LNLSNET === "number" && now.LNLSNET > 0) fields.business_loan_share_pct = Math.round((now.LNCI / now.LNLSNET) * 1000) / 10;
    put("loan_growth_pct", pct(now.LNLSNET, yearAgo?.LNLSNET)); put("deposit_growth_pct", pct(now.DEP, yearAgo?.DEP));
    const d = String(now.REPDTE ?? "");
    if (/^\d{8}$/.test(d)) fields.bank_facts_date = `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`;
    const lists = await branchNews(ctx, cert, fields);
    return { fields, lists };
  },
};
