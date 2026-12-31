import { Suspense, lazy, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Gate } from "./screens/Gate";
import type { Workspace } from "./lib/workspace";
import * as vault from "./lib/vault";
import { tabs } from "./lib/tabs";
import { MotionConfig } from "motion/react";
import { Toaster } from "./components/watermelon/toast";
import { ShimmerButton } from "./components/watermelon/shimmer-button";

const loadInside = () => import("./screens/Inside");
const Inside = lazy(() => loadInside().then((m) => ({ default: m.Inside })));

const wantsDemo = () => /^#\/?demo\b/.test(location.hash);
type State = "boot" | "demo" | "new" | "locked" | "open" | "elsewhere" | "error";

export default function App() {
  const [state, setState] = useState<State>("boot");
  const [ws, setWs] = useState<Workspace | null>(null);
  const release = useRef<(() => void) | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const letGo = () => { release.current?.(); release.current = null; };

  // While you type your password, the app loads.
  useEffect(() => { loadInside().catch(() => {}); }, []);
  useEffect(() => {
    vault.hasVault().then((h) => (wantsDemo() ? look() : setState(h ? "locked" : "new")), () => setState("error"));
  }, []);

  // Keep gates in step with other tabs: a vault made elsewhere means unlock here; a wipe elsewhere means start over.
  useEffect(() => tabs.on((m) => {
    if (m.t === "created" && stateRef.current === "new") setState("locked");
    if (m.t === "wiped") {
      vault.demo.on = false; vault.lock(); letGo(); setWs(null);
      if (location.hash) location.hash = "";
      setState("new");
    }
  }), []);

  // The demo link pressed while the password screen is already open.
  useEffect(() => { const f = () => { if (wantsDemo() && ["new", "locked"].includes(stateRef.current)) void look(); }; addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /** Look around with sample data. Lives in memory; a reload or "Start your own" ends it. A saved workspace stays locked and untouched. */
  const look = async () => {
    const had = await vault.hasVault().catch(() => false);
    try { const w = (await loadInside()).demoWorkspace(); vault.demo.on = true; vault.demo.saved = had; location.hash = /^#\/?demo\/guide\b/.test(location.hash) ? "/guide" : "/dashboard"; setWs(w); setState("demo"); }
    catch { setState(had ? "locked" : "new"); }
  };
  const leave = useCallback(() => { vault.demo.on = false; vault.lock(); location.hash = ""; setWs(null); void vault.hasVault().then((h) => setState(h ? "locked" : "new"), () => setState("error")); }, []);

  /** Called by the gate after the key is ready. Throws on failure so the gate can show an error. */
  const opened = async () => {
    try {
      release.current = await tabs.claim();
      const saved = await vault.load<Workspace>("workspace");
      setWs((await loadInside()).readSaved(saved));
      setState("open");
    } catch (e) {
      letGo();
      vault.lock();
      throw e;
    }
  };

  const onLock = useCallback(() => { letGo(); setWs(null); setState("locked"); }, []);
  const onElsewhere = useCallback(() => { letGo(); setWs(null); setState("elsewhere"); }, []);

  return (
    <MotionConfig reducedMotion="user">
      {state === "demo" && ws ? (
        <Suspense fallback={null}><Inside initial={ws} demo onLock={leave} onElsewhere={leave} /></Suspense>
      ) : state === "open" && ws ? (
        <Suspense fallback={null}><Inside initial={ws} onLock={onLock} onElsewhere={onElsewhere} /></Suspense>
      ) : state === "elsewhere" ? (
        <Center title="Open in another tab"><ShimmerButton size="lg" onClick={() => setState("locked")}>Use here</ShimmerButton></Center>
      ) : state === "error" ? (
        <Center title="Couldn't open"><ShimmerButton size="lg" onClick={() => location.reload()}>Reload</ShimmerButton></Center>
      ) : state !== "boot" ? (
        <Gate mode={state === "new" ? "new" : "locked"} onOpen={opened} onLook={look} onNuked={() => setState("new")} onExists={() => setState("locked")} />
      ) : null}
      <Toaster />
    </MotionConfig>
  );
}

function Center({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="grid min-h-full place-items-center px-5 py-16">
      <div className="panel flex flex-col items-center gap-5 rounded-3xl p-8 text-center">
        <h1 className="font-display text-2xl font-bold">{title}</h1>
        {children}
      </div>
    </main>
  );
}
