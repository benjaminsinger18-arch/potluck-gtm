import { go } from "./router";

/**
 * Go to Companies and open one of its dialogs. Companies listens for the event only once it has mounted, and the
 * screen change animates (the old screen exits first), so wait until the Companies screen is in the DOM, let its
 * effects run, then dispatch. Gives up after `timeout` ms.
 */
export function openOnCompanies(ev: "potluck:import" | "potluck:enrich", timeout = 3000) {
  go("accounts");
  const until = Date.now() + timeout;
  const ready = () => document.querySelector('[data-screen="accounts"]') && !document.querySelector('[data-screen]:not([data-screen="accounts"])');
  const tick = () => {
    if (ready()) { setTimeout(() => window.dispatchEvent(new Event(ev)), 30); return; }
    if (Date.now() < until) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

const OPEN_KEY = "potluck:acct-open";

/** Jump to Companies or Prospects on a group tab, optionally with one company open. */
export function openAccounts(tab: "all" | "A" | "B" | "C" | "other" = "all", id?: string, list: "accounts" | "prospects" = "accounts", stage?: "new") {
  try { sessionStorage.setItem(OPEN_KEY, JSON.stringify({ tab, id, stage })); } catch { /* storage off */ }
  go(list);
}
export function readOpen(): { tab?: string; id?: string; stage?: string } {
  try { const v = sessionStorage.getItem(OPEN_KEY); return v ? JSON.parse(v) : {}; } catch { return {}; }
}

export function clearOpen() { sessionStorage.removeItem(OPEN_KEY); }

/** Which Settings section to open on. */
export const SETTINGS_SECTION = "potluck-settings-section";
export const openSources = () => { try { sessionStorage.setItem(SETTINGS_SECTION, "sources"); } catch { /* storage off */ } go("settings"); };
