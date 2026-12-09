import { useEffect, useState } from "react";
import { Gate } from "./screens/Gate";
import { Shell } from "./screens/Shell";
import { WorkspaceProvider } from "./lib/store";
import { freshWorkspace, type Workspace } from "./lib/workspace";
import * as vault from "./lib/vault";
import { Toaster } from "./components/watermelon/toast";

export default function App() {
  const [state, setState] = useState<"boot" | "new" | "locked" | "open">("boot");
  const [ws, setWs] = useState<Workspace | null>(null);

  useEffect(() => { vault.hasVault().then((h) => setState(h ? "locked" : "new")); }, []);

  const opened = async () => {
    const saved = await vault.load<Workspace>("workspace");
    setWs(saved ?? freshWorkspace());
    setState("open");
  };

  return (
    <>
      {state === "open" && ws ? (
        <WorkspaceProvider initial={ws} onLock={() => { setWs(null); setState("locked"); }}>
          <Shell />
        </WorkspaceProvider>
      ) : state !== "boot" ? (
        <Gate mode={state === "new" ? "new" : "locked"} onOpen={opened} onNuked={() => setState("new")} />
      ) : null}
      <Toaster />
    </>
  );
}
