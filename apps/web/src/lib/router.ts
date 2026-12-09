import { useEffect, useState } from "react";

export type Route = "dashboard" | "accounts" | "scoring" | "lookalike" | "signals" | "drafts" | "playbook" | "settings" | "onboarding";
const ROUTES: Route[] = ["dashboard", "accounts", "scoring", "lookalike", "signals", "drafts", "playbook", "settings", "onboarding"];

const parse = (): Route => {
  const r = location.hash.replace(/^#\/?/, "").split(/[?/]/)[0] as Route;
  return ROUTES.includes(r) ? r : "dashboard";
};

export function useRoute(): [Route, (r: Route) => void] {
  const [r, setR] = useState<Route>(parse);
  useEffect(() => {
    const on = () => setR(parse());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return [r, go];
}

export function go(r: Route) {
  const q = location.hash.includes("?") ? location.hash.slice(location.hash.indexOf("?")) : "";
  location.hash = `/${r}${q}`;
}
