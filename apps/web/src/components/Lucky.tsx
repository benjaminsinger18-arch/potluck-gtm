import type { ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

/** What Lucky is doing: one job per main page. */
export type Job = "dashboard" | "find" | "prospects" | "drafts" | "settings";

const Fist = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <path d="M-13 9h26l3 13h-32Z" fill="#0c5c37" /><path d="M-12 7h24v6h-24Z" fill="#ffcf4a" />
    <rect x="-11" y="-11" width="22" height="19" rx="8" fill="#f4bd90" /><path d="M-9-4.500h18M-9 1h18" stroke="#d9925f" strokeWidth="1.6" strokeLinecap="round" />
  </g>
);

const TOOL: Record<Job, ReactNode> = {
  // A coin, held up.
  dashboard: <><g className="lucky-coin"><circle cx="146" cy="82" r="17" fill="#c98a06" /><circle cx="145" cy="81" r="15.500" fill="#ffcf4a" /><circle cx="145" cy="81" r="11" fill="none" stroke="#c98a06" strokeWidth="1.8" /><path d="M145 73.500 147.200 79l5.800.4-4.500 3.700 1.500 5.700-5-3.100-5 3.100 1.500-5.700-4.500-3.700 5.800-.4Z" fill="#c98a06" /><path d="M134 76a12 12 0 0 1 6-6" stroke="#fff3c4" strokeWidth="2.600" fill="none" strokeLinecap="round" /></g><Fist x={146} y={108} /></>,
  // A lit lantern.
  find: <><circle className="lucky-glow" cx="146" cy="84" r="34" fill="#ffd873" opacity=".2" /><circle cx="146" cy="84" r="23" fill="#ffd873" opacity=".28" /><path d="M136 68a10 10 0 0 1 20 0" fill="none" stroke="#c98a06" strokeWidth="3" /><path d="M134 67h24l-3 6h-18ZM133 96h26v6h-26Z" fill="#8a5a10" /><path d="M136 73h20l2 23h-24Z" fill="#fff0b3" /><path d="M146 78c5 6 5 8 5 11a5 5 0 0 1-10 0c0-3 1-5 5-11Z" fill="#ff9d3c" /><path d="M136 73h20l2 23h-24ZM146 73v23" fill="none" stroke="#8a5a10" strokeWidth="1.800" /><g transform="translate(0 6)"><Fist x={146} y={110} /></g></>,
  // A pickaxe.
  prospects: <><path d="M143.500 60h6v74h-6Z" fill="#8a5a2e" /><path d="M143.500 60h2.500v74h-2.500Z" fill="#ad7a45" /><path d="M116 72c8-14 20-19 30.500-19S169 58 177 72c-10-8-20-10-30.500-10S126 64 116 72Z" fill="#b9c6ca" /><path d="M116 72c8-14 20-19 30.500-19v4C136 57 126 61 116 72Z" fill="#eef4f5" /><path d="M140.500 51h12v13h-12Z" fill="#6d7c82" /><Fist x={146.500} y={108} /></>,
  // A quill.
  drafts: <><path d="M139 112C142 88 150 66 170 48c3 22-6 44-24 53Z" fill="#fbfdf8" /><path d="M139 112C142 88 150 66 170 48c-8 20-16 36-26 53Z" fill="#cfe6d7" /><path d="M136 122C142 96 152 72 170 48" stroke="#7da491" strokeWidth="1.800" fill="none" strokeLinecap="round" /><path d="M158 77l8-3M153 88l9-3" stroke="#cfe6d7" strokeWidth="2" /><Fist x={143} y={109} /></>,
  // A cobbler's hammer.
  settings: <><path d="M143 74h6.500v60H143Z" fill="#8a5a2e" /><path d="M143 74h2.600v60H143Z" fill="#ad7a45" /><path d="M126 56h30c6 0 11 4 14 10-6-2-10-1-14 3v6h-30Z" fill="#8f9da3" /><path d="M126 56h30c6 0 11 4 14 10-8-5-14-5-20-5h-24Z" fill="#dfe8ea" /><path d="M121 53h8v25h-8Z" fill="#6d7c82" /><Fist x={146} y={108} /></>,
};

/** Lucky the leprechaun, from the chest up. Drawn here, so nothing is downloaded. */
export function Lucky({ job = "dashboard", className }: { job?: Job; className?: string }) {
  return (
    <svg viewBox="0 0 184 152" className={cn("lucky", className)} aria-hidden focusable="false">
      {/* coat */}
      <path d="M22 152c1-26 14-40 36-45l34 6 34-6c22 5 34 19 36 45Z" fill="#12824d" />
      <path d="M22 152c1-26 14-40 36-45l6 1c-17 8-25 22-25 44Z" fill="#1c9a5e" />
      <path d="M72 108h40l-20 40Z" fill="#fbfdf8" />
      <path d="M72 106 60 116l26 36h6v-7ZM112 106l12 10-26 36h-6v-7Z" fill="#0c5c37" />
      {/* ears */}
      <path d="M52 73C41 66 36 57 35 47c9 2 17 7 21 15ZM132 73c11-7 16-16 17-26-9 2-17 7-21 15Z" fill="#f4bd90" />
      <path d="M52 69c-6-4-10-9-12-15 6 2 10 6 13 11ZM132 69c6-4 10-9 12-15-6 2-10 6-13 11Z" fill="#e39b6b" />
      {/* beard */}
      <path d="M50 58c-4 16-3 32 4 43 2 8 8 13 14 14 4 7 12 10 18 7 3 5 9 5 12 0 6 3 14 0 18-7 6-1 12-6 14-14 7-11 8-27 4-43Z" fill="#d8642a" />
      <path d="M50 58c-4 16-3 32 4 43 2 8 8 13 14 14 4 7 12 10 18 7-14-9-24-26-25-64Z" fill="#ee8240" />
      {/* face */}
      <path d="M57 54h70c3 20-2 36-13 42-12 6-32 6-44 0-11-6-16-22-13-42Z" fill="#f9cda4" />
      <circle cx="69" cy="79" r="7.500" fill="#f2996f" opacity=".6" /><circle cx="115" cy="79" r="7.500" fill="#f2996f" opacity=".6" />
      <path d="M67 63c3-4 9-5 13-2M104 61c4-3 10-2 13 2" stroke="#c4541f" strokeWidth="4.200" fill="none" strokeLinecap="round" />
      <ellipse cx="76" cy="70.500" rx="3.700" ry="4.600" fill="#1d2b22" /><circle cx="77.400" cy="68.800" r="1.400" fill="#fff" />
      <g className="lucky-wink"><ellipse cx="108" cy="70.500" rx="3.700" ry="4.600" fill="#1d2b22" /><circle cx="109.400" cy="68.800" r="1.400" fill="#fff" /></g>
      <path d="M78 91c8 7 20 7 28 0-2 12-8 16-14 16s-12-4-14-16Z" fill="#7c2418" /><path d="M80 92.500c8 5 16 5 24 0l-1 3.500c-7 3-15 3-22 0Z" fill="#fff" />
      <path d="M92 83c-6-3-15-1-22 8 7 3 16 3 22-2 6 5 15 5 22 2-7-9-16-11-22-8Z" fill="#d8642a" /><path d="M92 83c-6-3-15-1-22 8 6-3 14-4 22-3Z" fill="#ee8240" />
      <ellipse cx="92" cy="78.500" rx="7" ry="5.800" fill="#f0a477" /><ellipse cx="90" cy="76.800" rx="2.600" ry="1.800" fill="#fcdcbd" />
      {/* hat */}
      <path d="M60 50 55 9c-.4-4 2-6 6-6 20-3 42-3 62 0 4 0 6.400 2 6 6l-5 41Z" fill="#12824d" />
      <path d="M60 50 55 9c-.4-4 2-6 6-6l12-1.400L76 50Z" fill="#1c9a5e" />
      <path d="M57.600 30h68.800l-2.400 19H60Z" fill="#0a2e1e" />
      <path d="M80 27h24v24H80ZM86 33v12h12V33Z" fill="#ffcf4a" fillRule="evenodd" /><path d="M80 27h24v3H80Z" fill="#ffe9a3" />
      <path d="M36 50c0-4 4-6 9-6 30 5 64 5 94 0 5 0 9 2 9 6 0 5-22 11-56 11S36 55 36 50Z" fill="#0f6e41" /><path d="M36 50c0-4 4-6 9-6 30 5 64 5 94 0 5 0 9 2 9 6-26 7-86 7-112 0Z" fill="#17905a" />
      <g fill="#8fd36a" transform="translate(118 24) rotate(14)"><circle cx="0" cy="-5" r="4.600" /><circle cx="-5" cy="1.500" r="4.600" /><circle cx="5" cy="1.500" r="4.600" /><path d="M0 0c.6 5 2 8 5 11" stroke="#8fd36a" strokeWidth="2" fill="none" strokeLinecap="round" /></g>
      {TOOL[job]}
    </svg>
  );
}

const BOWS = ["#e5484d", "#f5933a", "#f5c542", "#2fa86a", "#3b82d6", "#7c5cd6"];

/** The foot of the side menu: Lucky under a rainbow. The rainbow draws once; Lucky pops up again when his job changes. */
export function LuckyScene({ job }: { job: Job }) {
  const still = !!useReducedMotion();
  return (
    <div className="relative -mx-3 h-40 overflow-hidden" aria-hidden>
      <svg viewBox="0 0 224 160" className="absolute inset-0 h-full w-full">
        {BOWS.map((c, i) => { const r = 108 - i * 8; return <motion.path key={c} d={`M${112 - r} 160v-34A${r} ${r} 0 0 1 ${112 + r} 126v34`} fill="none" stroke={c} strokeWidth="8.300" initial={{ pathLength: still ? 1 : 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.9, delay: still ? 0 : i * 0.05, ease: [0.22, 1, 0.36, 1] }} />; })}
      </svg>
      <motion.div key={job} className="absolute inset-x-0 bottom-0 flex justify-center" initial={still ? false : { y: 60 }} animate={{ y: 0 }} transition={{ type: "spring", stiffness: 260, damping: 20 }}>
        <Lucky job={job} className="h-28 w-auto" />
      </motion.div>
    </div>
  );
}
