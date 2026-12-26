import { Check } from "lucide-react";
import { Chip, Modal } from "@/components/ui";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";

/** One tap to allow a feature's sites, with every site listed. */
export function TurnOn({ open, onClose, onOk, hosts }: { open: boolean; onClose: () => void; onOk: () => void; hosts: string[] }) {
  return (
    <Modal open={open} onClose={onClose} title="Turn on free sources?">
      <p className="mb-3 text-sm text-mute">Potluck will look things up on {hosts.length === 1 ? "this site" : "these sites"}. You can turn {hosts.length === 1 ? "it" : "them"} off in Settings.</p>
      <ul className="mb-5 flex flex-wrap gap-1.5">{hosts.map((h) => <li key={h}><Chip>{h}</Chip></li>)}</ul>
      <div className="flex justify-end gap-2"><ShimmerButton variant="ghost" onClick={onClose}>Not now</ShimmerButton><ShimmerButton onClick={onOk}><Check size={16} /> Turn on</ShimmerButton></div>
    </Modal>
  );
}
