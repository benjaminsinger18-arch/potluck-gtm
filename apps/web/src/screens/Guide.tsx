import { ChevronRight } from "lucide-react";
import { LiveDemo } from "@/components/LiveDemo";
import { SectionTitle } from "@/components/ui";
import { GUIDE_URL, docUrl, type DocId } from "@/lib/meta";

const TOPICS: { label: string; pages: [DocId, string][] }[] = [
  { label: "Start", pages: [["setup", "Setup"], ["playbook", "Playbook"], ["ai", "Connect an AI"], ["password", "Password and privacy"]] },
  { label: "Find and rank", pages: [["find", "Find"], ["market", "Market"], ["similar", "Similar"], ["ranking", "Ranking"], ["sources", "Data sources"]] },
  { label: "Reach out", pages: [["prospects", "Prospects"], ["makers", "Decision makers"], ["drafts", "Drafts"], ["changes", "Changes"], ["style", "Your style"]] },
];

export function Guide() {
  return (
    <div>
      <SectionTitle title="Guide" right={<a href={GUIDE_URL} target="_blank" rel="noreferrer noopener" className="tap text-sm font-semibold text-rind hover:underline">Read it all</a>} />
      <LiveDemo />
      <div className="grid gap-x-8 gap-y-6 md:grid-cols-3">{TOPICS.map((t) => (
        <section key={t.label}><h2 className="mb-2 text-sm font-semibold">{t.label}</h2>
          <ul className="divide-y divide-line border-y border-line">{t.pages.map(([id, name]) => <li key={id}><a href={docUrl(id)} target="_blank" rel="noreferrer noopener" className="flex items-center justify-between py-2.5 text-sm text-zinc-300 hover:text-rind">{name}<ChevronRight size={15} className="text-mute" aria-hidden /></a></li>)}</ul>
        </section>
      ))}</div>
    </div>
  );
}
