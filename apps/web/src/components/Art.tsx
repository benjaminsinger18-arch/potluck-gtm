import { cn } from "@/lib/utils";
import river from "@/art/river.webp";
import wanderer from "@/art/wanderer.webp";

/** The painting behind the Dashboard title. Only the front page and the Dashboard have one; the other pages stay plain so the work stands out. */
export const Art = () => <div className="art art-wide" aria-hidden><img src={river} alt="" style={{ objectPosition: "50% 56%" }} decoding="async" /></div>;

/** The Wanderer and the dwarf, at the foot of the menu on the Dashboard. */
export const Wanderer = ({ className }: { className?: string }) => <img src={wanderer} alt="" className={cn("object-cover object-[50%_20%]", className)} decoding="async" />;
