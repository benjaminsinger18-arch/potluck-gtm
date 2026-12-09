/**
 * Egress firewall + monitor. Wraps window.fetch so that:
 *  1. every outbound request is logged (host, method, bytes, feature) for the Egress panel, and
 *  2. requests to hosts the user has not turned on are blocked before they leave the browser.
 * The build also ships a strict Content-Security-Policy as a second, browser-enforced layer.
 */
export interface EgressEvent { id: number; at: number; host: string; method: string; bytes: number; status: number | "blocked" | "error"; feature: string }

type Listener = (e: EgressEvent[]) => void;
const events: EgressEvent[] = [];
const listeners = new Set<Listener>();
let allowed = new Set<string>();
let feature = "app";
let seq = 0;
let installed = false;

export function setAllowedHosts(hosts: string[]) { allowed = new Set(hosts.map((h) => h.toLowerCase())); }
export function getAllowedHosts() { return [...allowed]; }
export function onEgress(l: Listener) { listeners.add(l); l([...events]); return () => { listeners.delete(l); }; }
export function clearEgress() { events.length = 0; emit(); }
function emit() { for (const l of listeners) l([...events]); }

/** Tag requests made inside fn with a feature name, for the monitor. */
export async function withFeature<T>(name: string, fn: () => Promise<T>): Promise<T> {
  const prev = feature; feature = name;
  try { return await fn(); } finally { feature = prev; }
}

export class BlockedError extends Error {}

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
    if (url.origin === location.origin) return real(input, init);
    const host = url.host.toLowerCase();
    const ev: EgressEvent = { id: ++seq, at: Date.now(), host, method: (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase(), bytes: bodySize(init?.body), status: "blocked", feature };
    events.unshift(ev);
    if (events.length > 500) events.pop();
    if (!allowed.has(host)) { emit(); throw new BlockedError(`Blocked: ${host} is not turned on. Enable it in Settings → Privacy.`); }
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
