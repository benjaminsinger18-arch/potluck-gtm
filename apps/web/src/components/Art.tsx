import river from "@/art/river.webp";

/** The painting behind the Dashboard title. Only the front page and the Dashboard have one; the other pages stay plain so the work stands out. */
export const Art = () => <div className="art art-wide" aria-hidden><img src={river} alt="" style={{ objectPosition: "50% 56%" }} decoding="async" /></div>;

