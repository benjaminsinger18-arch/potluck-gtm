import type { Account } from "@potluck/core";
import { SOURCES, type Source } from "@potluck/sources";
import { canRun, findInfo } from "./find-info";
import { CAN_APOLLO } from "./meta";
import { today } from "./utils";

/** Where a contact can come from, in the order we believe them. The map is asked last, only when there is still no number. */
const FIRST = ["website", "npi", "nhtsa", "ncua", "norway", "france", "edgar", "wikidata", "trucks"], MAP = "mapphone";
export const CONTACT_SOURCES = [...FIRST, MAP];
const pick = (ids: string[], bridge: boolean) => SOURCES.filter((s) => ids.includes(s.id) && canRun(s, bridge));
export const contactHosts = (bridge: boolean) => pick(CONTACT_SOURCES, bridge).flatMap((s: Source) => s.hosts);

const has = (a: Account, k: string) => String(a.fields[k] ?? "").trim() !== "";
/** Any way in at all: a person, a number, an address or their own form. */
export const reachable = (a: Account) => ["contact", "phone", "email", "email_likely", "contact_page"].some((k) => has(a, k)) || !!a.lists?.role_emails?.length;
/** Every place was asked. Only then may the app say there is nobody to be found. */
export const wasChecked = (a: Account) => has(a, "contact_checked");
/** Worth asking about: something is missing and nobody looked yet. */
export const wants = (a: Account) => !wasChecked(a) && !(has(a, "contact") && has(a, "phone") && has(a, "email"));

/** Asks every place for these companies. A company is marked as checked only when each place answered. */
export async function findContacts(list: Account[], signal: AbortSignal, bridge: boolean, buyer?: string): Promise<{ accounts: Account[]; failed?: string }> {
  const one = await findInfo(list.filter((a) => a.domain || a.name), pick(FIRST, bridge), signal, undefined, buyer);
  let accounts = one.accounts; const errors = [...one.errors];
  const none = accounts.filter((a) => !has(a, "phone"));
  if (none.length && !signal.aborted && !one.failed) {
    const two = await findInfo(none, pick([MAP], bridge), signal, undefined, buyer), by = new Map(two.accounts.map((a) => [a.id, a]));
    accounts = accounts.map((a) => by.get(a.id) ?? a); errors.push(...two.errors);
  }
  if (signal.aborted || one.failed) return { accounts, failed: one.failed };
  // Without a server or the helper their own website was never read, so nothing is settled. A website that is down is an answer.
  const read = CAN_APOLLO || bridge, open = new Set(errors.filter((e) => e.source !== "website").map((e) => e.account));
  return { accounts: accounts.map((a) => (read && !open.has(a.name) ? { ...a, fields: { ...a.fields, contact_checked: today() } } : a)) };
}
