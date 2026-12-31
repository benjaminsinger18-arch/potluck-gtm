import { useEffect, useState } from "react";

export type Route = "dashboard" | "market" | "find" | "prospects" | "accounts" | "scoring" | "lookalike" | "signals" | "makers" | "drafts" | "playbook" | "settings" | "guide" | "onboarding";
const ROUTES: Route[] = ["dashboard", "market", "find", "prospects", "accounts", "scoring", "lookalike", "signals", "makers", "drafts", "playbook", "settings", "guide", "onboarding"];

const parse = (): Route => {
  const r = location.hash.replace(/^#\/?/, "").split(/[?/]/)[0] as Route;
  return ROUTES.includes(r) ? r : "dashboard";
};

export function useRoute(): [Route, (r: Route) => void] {
  const [r, setR] = useState<Route>(parse);
  useEffect(() => {
    const on = () => setR(parse());
    on(); // catch a hash change that happened before this effect ran
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return [r, go];
}

/** Navigate. Query strings belong to the screen that set them, so they are dropped when the route changes. */
export function go(r: Route) {
  const cur = location.hash.replace(/^#\/?/, "").split(/[?/]/)[0];
  if (cur === r) return;
  location.hash = `/${r}`;
}

/** The five things in the menu. Each opens the page it is named after; its other pages are tabs on top. */
export const HUBS: { id: "dashboard" | "find" | "prospects" | "drafts" | "settings"; label: string; pages: { id: Route; label: string }[] }[] = [
  { id: "dashboard", label: "Dashboard", pages: [{ id: "dashboard", label: "Dashboard" }] },
  { id: "find", label: "Find", pages: [{ id: "find", label: "Find" }, { id: "market", label: "Market" }, { id: "lookalike", label: "Similar" }] },
  { id: "prospects", label: "Prospects", pages: [{ id: "prospects", label: "Prospects" }, { id: "makers", label: "Decision makers" }, { id: "accounts", label: "Companies" }, { id: "signals", label: "Changes" }] },
  { id: "drafts", label: "Drafts", pages: [{ id: "drafts", label: "Drafts" }] },
  { id: "settings", label: "Settings", pages: [{ id: "settings", label: "Settings" }, { id: "playbook", label: "Playbook" }, { id: "scoring", label: "Ranking" }] },
];
/** Nothing for the guide: it isn't part of a menu item. */
export const hubOf = (r: Route) => HUBS.find((h) => h.pages.some((p) => p.id === r)) ?? (r === "guide" ? undefined : HUBS[0]!);
