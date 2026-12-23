import { useEffect, useState } from "react";

export type Route = "dashboard" | "market" | "find" | "prospects" | "accounts" | "scoring" | "lookalike" | "signals" | "drafts" | "playbook" | "settings" | "onboarding";
const ROUTES: Route[] = ["dashboard", "market", "find", "prospects", "accounts", "scoring", "lookalike", "signals", "drafts", "playbook", "settings", "onboarding"];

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
