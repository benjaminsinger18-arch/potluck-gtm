import { UserSearch } from "lucide-react";
import { startRun, stopRun, useRun } from "@/lib/contact-run";
import { useWs } from "@/lib/store";
import { useMissing } from "./ContactRunner";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";

/** How many companies still have nobody to reach, and the button that fixes it. */
export function FindContacts() {
  const { demo } = useWs(), todo = useMissing().length, at = useRun();
  if (demo || (!at && !todo)) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-ink-2/60 px-4 py-3" role="status">
      <UserSearch size={18} className="shrink-0 text-rind" aria-hidden />
      {at ? <p className="min-w-0 flex-1 text-sm font-medium tabular-nums">Finding contacts, {at.done} of {at.of}</p>
        : <p className="min-w-0 flex-1 basis-56 text-sm"><b className="font-semibold">{todo === 1 ? "1 company is" : `${todo.toLocaleString()} companies are`} missing a contact.</b> <span className="text-mute">Reads their website, then public registers, Wikidata and the map. They see the company's name, town or web address, never your list.</span></p>}
      {at ? <ShimmerButton size="sm" variant="ghost" onClick={stopRun}>Stop</ShimmerButton> : <ShimmerButton size="sm" variant="rind" onClick={() => startRun()}>Find contacts</ShimmerButton>}
    </div>
  );
}
