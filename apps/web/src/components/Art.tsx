import type { DocId } from "@/lib/meta";
import { cn } from "@/lib/utils";
import cavern from "@/art/cavern.webp";
import dwarf from "@/art/dwarf.webp";
import forge from "@/art/forge.webp";
import mist from "@/art/mist.webp";
import moonlit from "@/art/moonlit.webp";
import ripples from "@/art/ripples.webp";
import seeker from "@/art/seeker.webp";
import seekerSmall from "@/art/seeker-s.webp";
import wanderer from "@/art/wanderer.webp";

/** A painting for each page, all in the public domain. Who painted what is in the guide, under "Paintings". `at` is the part to keep in view. */
const PICTURES: Partial<Record<DocId, { src: string; at: string; wide?: boolean; slim?: boolean }>> = {
  about: { src: cavern, at: "50% 52%", wide: true },
  find: { src: seeker, at: "50% 38%" }, market: { src: seeker, at: "50% 38%" }, similar: { src: seeker, at: "50% 38%" },
  prospects: { src: moonlit, at: "50% 66%" }, companies: { src: mist, at: "50% 42%" }, changes: { src: ripples, at: "50% 26%" },
  drafts: { src: dwarf, at: "50% 45%", slim: true }, playbook: { src: forge, at: "50% 34%" }, ranking: { src: forge, at: "50% 34%" }, settings: { src: forge, at: "50% 34%" },
};

/** The painting behind a page title. It fades into the band, so the words always sit on a plain color. */
export function Art({ doc }: { doc?: DocId }) {
  const p = doc && PICTURES[doc];
  return p ? <div className={cn("art", p.wide && "art-wide", p.slim && "art-slim")} aria-hidden><img src={p.src} alt="" style={{ objectPosition: p.at }} decoding="async" /></div> : null;
}

/** The same painting carried on behind the rest of the page, far out of focus, so the panels stand in the scene. */
const ROOMS: Record<string, string> = { dashboard: cavern, find: seeker, market: seeker, lookalike: seeker, prospects: moonlit, accounts: mist, signals: ripples, drafts: forge, playbook: forge, scoring: forge, settings: forge };
export const Room = ({ page }: { page: string }) => (ROOMS[page] ? <div className="room" aria-hidden><div><img key={page} src={ROOMS[page]} alt="" decoding="async" /></div></div> : null);

/** The gold on the horizon, at the head of a popup. */
export const Horizon = () => <img src={seekerSmall} alt="" aria-hidden decoding="async" />;

/** The Wanderer and the dwarf, at the foot of the menu. */
export const Wanderer = ({ className }: { className?: string }) => <img src={wanderer} alt="" className={cn("object-cover object-[50%_20%]", className)} decoding="async" />;
/** Fog over the hills, for pages with nothing on them yet. */
export const Fog = ({ className }: { className?: string }) => <img src={mist} alt="" className={cn("object-cover object-[85%_50%]", className)} decoding="async" />;
