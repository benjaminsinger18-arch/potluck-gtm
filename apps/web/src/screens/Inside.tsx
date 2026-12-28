import { WorkspaceProvider } from "@/lib/store";
import { dropOldDemo } from "@/lib/old-demo";
import { freshWorkspace, openWorkspace, type Workspace } from "@/lib/workspace";
import { Shell } from "./Shell";

export const readSaved = (saved: Partial<Workspace> | undefined) => (saved ? { ...dropOldDemo(openWorkspace(saved)), cleaned: true } : { ...freshWorkspace(), cleaned: true });

export { demoWorkspace } from "@/lib/demo";

/** Everything behind the password. */
export function Inside({ initial, demo, onLock, onElsewhere }: { initial: Workspace; demo?: boolean; onLock: () => void; onElsewhere: () => void }) {
  return <WorkspaceProvider initial={initial} demo={demo} onLock={onLock} onElsewhere={onElsewhere}><Shell /></WorkspaceProvider>;
}
