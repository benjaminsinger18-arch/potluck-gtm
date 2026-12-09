import { motion, useReducedMotion } from "motion/react";

const EDGE = "#c98a06";
const FACE = "#f6c443";
const SHINE = "#fff1b8";
const POT = "#12804f";
const POT_DARK = "#0c5c39";

/** One coin lying flat: darker edge, then the face slightly above it. */
function Coin({ x, y, r = 5 }: { x: number; y: number; r?: number }) {
  return (
    <g>
      <ellipse cx={x} cy={y + 1.2} rx={r} ry={r * 0.42} fill={EDGE} />
      <ellipse cx={x} cy={y} rx={r} ry={r * 0.42} fill={FACE} />
      <ellipse cx={x - r * 0.3} cy={y - r * 0.08} rx={r * 0.35} ry={r * 0.12} fill={SHINE} opacity={0.9} />
    </g>
  );
}

/** The Potluck mark: a pot of gold. One glint on the top coin is the only motion. */
export function PotOfGold({ className }: { className?: string }) {
  const still = useReducedMotion();
  return (
    <svg viewBox="0 0 64 58" className={className} aria-hidden>
      {/* the heap, back row first */}
      {[[31, 10]].map(([x, y]) => <Coin key={`a${x}`} x={x!} y={y!} />)}
      {[[25, 14], [36, 13.5]].map(([x, y]) => <Coin key={`b${x}`} x={x!} y={y!} />)}
      {[[18, 18.5], [29, 18], [40, 17.5], [48, 19]].map(([x, y]) => <Coin key={`c${x}`} x={x!} y={y!} />)}
      {[[12, 23], [21, 22.5], [31, 22.5], [41, 22], [51, 23]].map(([x, y]) => <Coin key={`d${x}`} x={x!} y={y!} />)}
      {/* a coin standing on its edge at the top */}
      <circle cx="33" cy="6.5" r="5" fill={EDGE} />
      <circle cx="32.4" cy="6.2" r="4.6" fill={FACE} />
      <circle cx="32.4" cy="6.2" r="2.9" fill="none" stroke={EDGE} strokeWidth="0.9" />
      {/* pot */}
      <rect x="15" y="50" width="7" height="6" rx="2" fill={POT_DARK} />
      <rect x="42" y="50" width="7" height="6" rx="2" fill={POT_DARK} />
      <path d="M9 28 C7 44 17 53 32 53 C47 53 57 44 55 28 Z" fill={POT} />
      <path d="M14 33 C14 40 18 45 24 47.5" fill="none" stroke="#fff" strokeOpacity=".28" strokeWidth="2.4" strokeLinecap="round" />
      <rect x="5" y="24.5" width="54" height="7" rx="3.5" fill={POT_DARK} />
      <rect x="5" y="24.5" width="54" height="2.6" rx="1.3" fill="#2a9a68" />
      {/* the glint */}
      <motion.path d="M38 1.5 L39 4.5 L42 5.5 L39 6.5 L38 9.5 L37 6.5 L34 5.5 L37 4.5 Z" fill="#fff"
        style={{ originX: "38px", originY: "5.5px" }}
        initial={{ scale: still ? 1 : 0, opacity: still ? 0.9 : 0 }}
        animate={still ? undefined : { scale: [0, 1, 0], opacity: [0, 1, 0], rotate: [0, 45, 90] }}
        transition={{ duration: 0.9, repeat: Infinity, repeatDelay: 3.2, ease: "easeInOut" }} />
    </svg>
  );
}
