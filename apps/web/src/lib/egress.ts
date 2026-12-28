/**
 * Egress firewall + monitor. Wraps window.fetch so that:
 *  1. every outbound request is logged (host, method, bytes, feature) for the Egress panel, and
 *  2. requests to hosts the user has not turned on are blocked before they leave the browser.
 * The build also ships a strict Content-Security-Policy as a second, browser-enforced layer.
 */
export interface EgressEvent { id: number; at: number; host: string; method: string; bytes: number; status: number | "open" | "blocked" | "error"; feature: string }

type Listener = (e: EgressEvent[]) => void;
const events: EgressEvent[] = [];
const listeners = new Set<Listener>();
let allowed = new Set<string>();
let feature = "app";
let seq = 0;
let installed = false;

export function setAllowedHosts(hosts: string[]) { allowed = new Set(hosts.map((h) => h.toLowerCase())); }
/** Lets one more host through until the list is next set, so a key can be tested before it is saved. */
export function allowHost(h: string) { allowed.add(h.toLowerCase()); }
/** Lets hosts through only while fn runs: for a button that says what it sends, when its source is off. */
export async function allowDuring<T>(hosts: string[], fn: () => Promise<T>): Promise<T> {
  const list = allowed, added = hosts.map((h) => h.toLowerCase()).filter((h) => !list.has(h));
  added.forEach((h) => list.add(h));
  try { return await fn(); } finally { added.forEach((h) => list.delete(h)); }
}
export function onEgress(l: Listener) { listeners.add(l); l([...events]); return () => { listeners.delete(l); }; }
export function clearEgress() { events.length = 0; emit(); }
function emit() { for (const l of listeners) l([...events]); }

/** Tag requests made inside fn with a feature name, for the monitor. */
export async function withFeature<T>(name: string, fn: () => Promise<T>): Promise<T> {
  const prev = feature; feature = name;
  try { return await fn(); } finally { feature = prev; }
}

export class BlockedError extends Error { override name = "BlockedError"; }

/** connect-src sources from the page's Content-Security-Policy meta tag, or null when there is none. */
function cspConnectSources(): string[] | null {
  const meta = document.querySelector<HTMLMetaElement>('meta[http-equiv="Content-Security-Policy"]');
  if (!meta) return null;
  const dir = meta.content.split(";").map((d) => d.trim().split(/\s+/)).find((d) => d[0] === "connect-src") ?? meta.content.split(";").map((d) => d.trim().split(/\s+/)).find((d) => d[0] === "default-src");
  return dir ? dir.slice(1) : null;
}

/** True when a CSP source list lets the page connect to `url`. Covers 'self', scheme-only, exact origins and *.host. */
export function cspAllows(url: URL, sources: string[] | null, self: string): boolean {
  if (!sources) return true;
  for (const raw of sources) {
    const s = raw.toLowerCase();
    if (s === "*") return true;
    if (s === "'self'") { if (url.origin === self) return true; continue; }
    if (/^[a-z][a-z0-9+.-]*:$/.test(s)) { if (url.protocol === s) return true; continue; }
    const m = s.match(/^(?:([a-z][a-z0-9+.-]*):\/\/)?(\*\.)?([^/:]+)(?::(\d+|\*))?/);
    if (!m) continue;
    const [, scheme, wild, host, port] = m;
    if (scheme && `${scheme}:` !== url.protocol) continue;
    const h = url.hostname.toLowerCase();
    if (wild ? !h.endsWith(`.${host}`) : h !== host) continue;
    const want = port === "*" ? null : port ?? (url.protocol === "http:" ? "80" : "443");
    const have = url.port || (url.protocol === "http:" ? "80" : "443");
    if (want === null || want === have) return true;
  }
  return false;
}

function bodySize(b: BodyInit | null | undefined): number {
  if (!b) return 0;
  if (typeof b === "string") return new TextEncoder().encode(b).length;
  if (b instanceof Blob) return b.size;
  if (b instanceof ArrayBuffer) return b.byteLength;
  return 0;
}

export function installEgressGuard() {
  if (installed) return;
  installed = true;
  const real = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url, location.href);
    const own = url.origin === location.origin;
    if (own && !url.pathname.startsWith("/api/")) return real(input, init); // the app's own files
    const host = url.host.toLowerCase();
    const ev: EgressEvent = { id: ++seq, at: Date.now(), host, method: (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase(), bytes: bodySize(init?.body), status: "open", feature };
    events.unshift(ev);
    if (events.length > 500) events.pop();
    // Blocked when the user hasn't turned the host on, or the page's CSP would refuse it anyway.
    if (!own && (!allowed.has(host) || !cspAllows(url, cspConnectSources(), location.origin))) { ev.status = "blocked"; emit(); throw new BlockedError(`Blocked: ${host}`); }
    try {
      const res = await real(input, init);
      ev.status = res.status;
      emit();
      return res;
    } catch (e) {
      ev.status = "error";
      emit();
      throw e;
    }
  };
}
