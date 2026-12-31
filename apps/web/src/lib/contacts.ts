import type { Account } from "@potluck/core";
import { SOURCES, type Source } from "@potluck/sources";
import { canRun, findInfo } from "./find-info";
import { CAN_APOLLO } from "./meta";
import { today } from "./utils";

/** Where a contact can come from, in the order we believe them. The slower ones are asked last, only when something is still missing. */
const FIRST = ["website", "npi", "nhtsa", "ncua", "norway", "france", "edgar", "wikidata"], LAST = ["trucks", "mapphone"];
export const CONTACT_SOURCES = [...FIRST, ...LAST];
const pick = (ids: string[], bridge: boolean) => SOURCES.filter((s) => ids.includes(s.id) && canRun(s, bridge));
export const contactHosts = (bridge: boolean) => pick(CONTACT_SOURCES, bridge).flatMap((s: Source) => s.hosts);

const has = (a: Account, k: string) => String(a.fields[k] ?? "").trim() !== "";
/** Any way in at all: a person, a number, an address or their own form. */
export const reachable = (a: Account) => ["contact", "phone", "email", "email_likely", "contact_page"].some((k) => has(a, k)) || !!a.lists?.role_emails?.length;
/** Every place was asked. Only then may the app say there is nobody to be found. */
export const wasChecked = (a: Account) => String(a.fields.contact_checked ?? "").endsWith(DONE);
/** Older marks don't count: some were set after our own server had said no, so those companies are asked about again. */
const DONE = " v2";
/** Worth asking about: something is missing and nobody looked yet. */
export const wants = (a: Account) => !wasChecked(a) && !(has(a, "contact") && has(a, "phone") && has(a, "email"));

/** Asks every place for these companies. A company is marked as checked only when each place answered. `early` gets what the quick places found, so a slow register holds nothing up. */
export async function findContacts(list: Account[], signal: AbortSignal, bridge: boolean, buyerFor?: (a: Account) => string, early?: (accounts: Account[]) => void): Promise<{ accounts: Account[]; failed?: string; busy?: boolean }> {
  const one = await findInfo(list.filter((a) => a.domain || a.name), pick(FIRST, bridge), signal, undefined, buyerFor);
  let accounts = one.accounts; const errors = [...one.errors];
  const none = accounts.filter((a) => !(has(a, "contact") && has(a, "phone") && has(a, "email")));
  if (none.length && !signal.aborted && !one.failed) {
    if (none.some((a) => !list.includes(a))) early?.(accounts);
    const two = await findInfo(none, pick(LAST, bridge), signal, undefined, buyerFor), by = new Map(two.accounts.map((a) => [a.id, a]));
    accounts = accounts.map((a) => by.get(a.id) ?? a); errors.push(...two.errors);
  }
  if (signal.aborted || one.failed) return { accounts, failed: one.failed };
  // Our own server had enough. That says nothing about these companies, so they stay on the list.
  if (errors.some((e) => /too many lookups/i.test(e.error))) return { accounts, busy: true };
  // Without a server or the helper their own website was never read, so nothing is settled. A website that is down is an answer.
  const read = CAN_APOLLO || bridge, open = new Set(errors.filter((e) => e.source !== "website").map((e) => e.account));
  return { accounts: accounts.map((a) => (read && !open.has(a.name) ? { ...a, fields: { ...a.fields, contact_checked: today() + DONE } } : a)) };
}
