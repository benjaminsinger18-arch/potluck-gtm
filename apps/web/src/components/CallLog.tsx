import { PhoneCall, PhoneMissed, Voicemail } from "lucide-react";
import { CALL_SAY, type CallResult } from "@potluck/core";

const ICON = { answered: PhoneCall, voicemail: Voicemail, none: PhoneMissed } as const;

/** One press writes down how the call went, with today's date. */
export function CallLog({ name, onPick }: { name: string; onPick: (got: CallResult) => void }) {
  return (
    <div role="group" aria-label={`How did the call to ${name} go?`} className="flex flex-wrap items-center gap-2">
      {(Object.keys(ICON) as CallResult[]).map((k) => { const Icon = ICON[k]; return (
        <button key={k} type="button" onClick={() => onPick(k)} className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border border-line bg-ink-2 px-3 text-sm font-semibold whitespace-nowrap hover:border-rind hover:text-rind"><Icon size={15} className="shrink-0" aria-hidden /> {CALL_SAY[k]}</button>
      ); })}
    </div>
  );
}
