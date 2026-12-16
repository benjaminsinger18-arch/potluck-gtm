/**
 * One open workspace at a time across tabs of this origin.
 * A tab that opens the vault broadcasts "claim"; the tab that had it open saves, locks and releases a Web Lock,
 * and only then does the new tab load the workspace. "created" and "wiped" keep gate screens in step.
 */
export type TabMsg = { t: "claim" } | { t: "created" } | { t: "wiped" };

const LOCK = "potluck-active";
const ch: BroadcastChannel | null = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("potluck-gtm") : null;
const subs = new Set<(m: TabMsg) => void>();
if (ch) ch.onmessage = (e: MessageEvent<TabMsg>) => { for (const f of [...subs]) f(e.data); };

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export const tabs = {
  post(m: TabMsg) { try { ch?.postMessage(m); } catch { /* channel closed */ } },
  on(f: (m: TabMsg) => void) { subs.add(f); return () => { subs.delete(f); }; },

  /**
   * Ask other tabs to let go, then hold the active lock. Resolves with a release function once this tab holds it.
   * If the other tab doesn't let go in `waitMs` (frozen, very slow), the lock is taken anyway.
   */
  async claim(waitMs = 4000): Promise<() => void> {
    this.post({ t: "claim" });
    const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
    if (!locks) { await sleep(300); return () => {}; }
    let release!: () => void;
    const held = new Promise<void>((r) => { release = r; });
    const grab = (steal: boolean) => new Promise<boolean>((resolve) => {
      const ac = new AbortController();
      const timer = steal ? 0 : window.setTimeout(() => ac.abort(), waitMs);
      locks.request(LOCK, steal ? { steal: true } : { signal: ac.signal }, () => { window.clearTimeout(timer); resolve(true); return held; })
        .catch(() => resolve(false));
    });
    if (!(await grab(false))) await grab(true);
    return () => release();
  },
};
