import { WorkspaceProvider } from "@/lib/store";
import { dropOldDemo } from "@/lib/old-demo";
import { freshWorkspace, openWorkspace, type Workspace } from "@/lib/workspace";
import { Shell } from "./Shell";

export const readSaved = (saved: Partial<Workspace> | undefined) => (saved ? { ...dropOldDemo(openWorkspace(saved)), cleaned: true } : { ...freshWorkspace(), cleaned: true });

/** Everything behind the password. */
export function Inside({ initial, onLock, onElsewhere }: { initial: Workspace; onLock: () => void; onElsewhere: () => void }) {
  return <WorkspaceProvider initial={initial} onLock={onLock} onElsewhere={onElsewhere}><Shell /></WorkspaceProvider>;
}
