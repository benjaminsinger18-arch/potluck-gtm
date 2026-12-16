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
