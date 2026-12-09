/** The optional local CLI bridge (`npx potluck-gtm serve`) runs sources the browser can't reach (CORS). */
/** When the CLI serves the app, the bridge is the page's own origin (any port); otherwise the default port. */
export const BRIDGE = typeof location !== "undefined" && location.hostname === "127.0.0.1" && location.port !== "4173" ? location.origin : "http://127.0.0.1:4777";

declare global { interface Window { __POTLUCK_BRIDGE_TOKEN__?: string } }

export function bridgeToken(): string | null {
  if (window.__POTLUCK_BRIDGE_TOKEN__) return window.__POTLUCK_BRIDGE_TOKEN__;
  const m = location.hash.match(/[?&]bridge=([A-Za-z0-9_-]{20,})/);
  if (m) sessionStorage.setItem("potluck-bridge", m[1]!);
  return sessionStorage.getItem("potluck-bridge");
}

export async function bridgeAlive(token: string | null): Promise<boolean> {
  if (!token) return false;
  try {
    const r = await fetch(`${BRIDGE}/health`, { headers: { "x-potluck-token": token } });
    return r.ok;
  } catch {
    return false;
  }
}

/** A fetch that sends GET requests through the bridge. */
export function bridgeFetch(token: string): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    return fetch(`${BRIDGE}/proxy?url=${encodeURIComponent(url)}`, { headers: { "x-potluck-token": token, accept: String((init?.headers as Record<string, string> | undefined)?.accept ?? "*/*") }, signal: init?.signal });
  }) as typeof fetch;
}
