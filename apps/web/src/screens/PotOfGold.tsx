import { useId } from "react";
import { motion, useReducedMotion } from "motion/react";

const BANDS = ["#e5484d", "#f5933a", "#f5c542", "#2fa86a", "#3b82d6", "#7c5cd6"];
/** Coins from the rim up. Drawn top first, so lower ones sit in front. */
const PILE: [number, number][] = [[31, 22.5], [21, 22.5], [41, 22], [12, 23], [51, 23], [29, 18.5], [40, 18], [18, 19], [48, 19.500], [25, 15], [36, 14.500], [31, 11.500]];

/** The Potluck mark: a pot of gold, in gold. */
export function PotMark({ className }: { className?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 64 58" className={className} aria-hidden focusable="false">
      <defs><linearGradient id={id} x1="0" y1="0" x2=".4" y2="1"><stop offset="0" stopColor="#f7dd97" /><stop offset=".5" stopColor="#e0ad4a" /><stop offset="1" stopColor="#b9822f" /></linearGradient></defs>
      <g fill={`url(#${id})`}>
        {/* a neat pile of coins, seen from the side */}
        <rect x="24" y="2" width="16" height="4.600" rx="2.300" /><rect x="15.500" y="8" width="16" height="4.600" rx="2.300" /><rect x="33" y="8" width="16" height="4.600" rx="2.300" />
        <rect x="8" y="14" width="15" height="4.600" rx="2.300" /><rect x="24.500" y="14" width="15" height="4.600" rx="2.300" /><rect x="41" y="14" width="15" height="4.600" rx="2.300" />
        <rect x="4" y="20.500" width="56" height="5" rx="2.500" />
        <path fillRule="evenodd" d="M8.500 28.500h47c3.200 9.500.3 18-7.300 22.300l1.400 5.700h-4.400l-1.700-3.700c-6.800 2.200-16.200 2.200-23 0l-1.700 3.700h-4.400l1.400-5.700C8.200 46.500 5.300 38 8.500 28.500ZM32 33.300a3.300 3.300 0 0 0-2.800 5 3.300 3.300 0 1 0 1.900 5.300l-.9 3.200h3.600l-.9-3.200a3.300 3.300 0 1 0 1.900-5.300 3.300 3.300 0 0 0-2.800-5Z" />
      </g>
    </svg>
  );
}

/** The flat picture of the pot, for computers that can't draw the 3D one: same iron, brass and soft light. Holds `coins` coins (13 is full). */
export function PotOfGold({ className, coins = 13 }: { className?: string; coins?: number }) {
  const still = !!useReducedMotion(), id = useId();
  return (
    <svg viewBox="0 0 140 96" className={className} aria-hidden focusable="false">
      <defs>
        <radialGradient id={`${id}i`} cx=".36" cy=".22" r=".9"><stop offset="0" stopColor="#4a6257" /><stop offset=".4" stopColor="#1d3129" /><stop offset="1" stopColor="#0a1510" /></radialGradient>
        <linearGradient id={`${id}c`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fbe6ab" /><stop offset=".5" stopColor="#dfab47" /><stop offset="1" stopColor="#a8752a" /></linearGradient>
        <linearGradient id={`${id}f`} x1="0" y1="0" x2="0" y2="1"><stop offset=".45" stopColor="#fff" /><stop offset="1" stopColor="#000" /></linearGradient>
        <mask id={`${id}m`}><rect width="140" height="76" fill={`url(#${id}f)`} /></mask>
        <filter id={`${id}b`} x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="1.700" /></filter>
        <radialGradient id={`${id}s`}><stop offset="0" stopOpacity=".5" /><stop offset="1" stopOpacity="0" /></radialGradient>
      </defs>
      <g mask={`url(#${id}m)`} opacity=".8"><g filter={`url(#${id}b)`}>
        {BANDS.map((c, i) => { const r = 60 - i * 4.500; return (
          <motion.path key={c} d={`M ${70 - r} 76 V 72 A ${r} ${r} 0 0 1 ${70 + r} 72 V 76`} fill="none" stroke={c} strokeWidth="5"
            initial={{ pathLength: still ? 1 : 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.1, delay: still ? 0 : 0.15 + i * 0.05, ease: [0.22, 1, 0.36, 1] }} />
        ); })}
      </g></g>
      <ellipse cx="70" cy="91" rx="38" ry="5" fill={`url(#${id}s)`} />
      <g transform="translate(38 36)">
        {[17, 43].map((x) => <path key={x} d={`M${x} 48h5l-1 8h-3Z`} fill="#0a1510" />)}
        <path d="M9 27C7 43 17 53 32 53s25-10 23-26Z" fill={`url(#${id}i)`} />
        <ellipse cx="32" cy="26" rx="26" ry="4.200" fill="#120c04" />
        {PILE.slice(0, coins).reverse().map(([x, y]) => <g key={`${x} ${y}`}><ellipse cx={x} cy={y + 1.100} rx="5.200" ry="2.200" fill="#8a5d17" /><ellipse cx={x} cy={y} rx="5.200" ry="2.200" fill={`url(#${id}c)`} /><ellipse cx={x} cy={y} rx="3.700" ry="1.500" fill="none" stroke="#a8752a" strokeWidth=".4" /></g>)}
        <path d="M6 26c0 2.600 11.600 4.700 26 4.700S58 28.600 58 26" fill="none" stroke={`url(#${id}c)`} strokeWidth="1.500" strokeLinecap="round" />
        <g fill={`url(#${id}c)`} transform="translate(32 41)"><circle cy="-2.600" r="2.200" /><circle cx="-2.400" cy="1" r="2.200" /><circle cx="2.400" cy="1" r="2.200" /><path d="m-.5 1h1l.8 4.500h-2.600Z" /></g>
      </g>
    </svg>
  );
}
