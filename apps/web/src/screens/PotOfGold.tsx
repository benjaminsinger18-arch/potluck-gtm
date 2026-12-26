import { motion, useReducedMotion } from "motion/react";

const EDGE = "#c98a06";
const FACE = "#f6c443";
const SHINE = "#fff1b8";
const POT = "#0b7d47";
const POT_DARK = "#075a33";
const BANDS = ["#e5484d", "#f5933a", "#f5c542", "#2fa86a", "#3b82d6", "#7c5cd6"];

function Coin({ x, y, r = 5 }: { x: number; y: number; r?: number }) {
  return (
    <g>
      <ellipse cx={x} cy={y + 1.2} rx={r} ry={r * 0.42} fill={EDGE} />
      <ellipse cx={x} cy={y} rx={r} ry={r * 0.42} fill={FACE} />
      <ellipse cx={x - r * 0.3} cy={y - r * 0.08} rx={r * 0.35} ry={r * 0.12} fill={SHINE} opacity={0.9} />
    </g>
  );
}

/** A three-leaf shamrock centered on (x, y). */
function Shamrock({ x, y, s = 1, fill = FACE }: { x: number; y: number; s?: number; fill?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill={fill}>
      <circle cx="0" cy="-3.2" r="2.6" /><circle cx="-2.9" cy="0.6" r="2.6" /><circle cx="2.9" cy="0.6" r="2.6" />
      <path d="M0 0 Q0.8 4 2.6 6.4" stroke={fill} strokeWidth="1.1" fill="none" strokeLinecap="round" />
    </g>
  );
}

/** Coins from the rim up. Drawn top first, so lower ones sit in front. */
const PILE: [number, number][] = [[31, 22.5], [21, 22.5], [41, 22], [12, 23], [51, 23], [29, 18], [40, 17.5], [18, 18.5], [48, 19], [25, 14], [36, 13.5], [31, 10]];

/** The pot itself, drawn in a 64 x 58 box, holding `coins` coins (13 is full). */
function Pot({ glint, coins }: { glint: boolean; coins: number }) {
  const full = coins > PILE.length;
  return (
    <g>
      {!full && <ellipse cx="32" cy="25" rx="25.5" ry="3.6" fill="#3b2412" />}
      {PILE.slice(0, coins).reverse().map(([x, y]) => <Coin key={`${x} ${y}`} x={x} y={y} />)}
      {full && <>
        <circle cx="33" cy="6.5" r="5" fill={EDGE} />
        <circle cx="32.4" cy="6.2" r="4.6" fill={FACE} />
        <circle cx="32.4" cy="6.2" r="2.9" fill="none" stroke={EDGE} strokeWidth="0.9" />
      </>}
      <rect x="15" y="50" width="7" height="6" rx="2" fill={POT_DARK} />
      <rect x="42" y="50" width="7" height="6" rx="2" fill={POT_DARK} />
      <path d="M9 28 C7 44 17 53 32 53 C47 53 57 44 55 28 Z" fill={POT} />
      <path d="M14 33 C14 40 18 45 24 47.5" fill="none" stroke="#fff" strokeOpacity=".28" strokeWidth="2.4" strokeLinecap="round" />
      <Shamrock x={36} y={39} s={1.25} />
      <rect x="5" y="24.5" width="54" height="7" rx="3.5" fill={POT_DARK} />
      <rect x="5" y="24.5" width="54" height="2.6" rx="1.3" fill="#2a9a68" />
      {glint && full && (
        <motion.path d="M38 1.5 L39 4.5 L42 5.5 L39 6.5 L38 9.5 L37 6.5 L34 5.5 L37 4.5 Z" fill="#fff"
          // Motion sets SVG transform-origin from the element's own box; its centre is the star's centre.
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: [0, 1, 0], opacity: [0, 1, 0], rotate: [0, 45, 90] }}
          transition={{ duration: 0.9, repeat: 3, repeatDelay: 3.2, ease: "easeInOut", delay: 1.4 }} />
      )}
    </g>
  );
}

function Cloud({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`} fill="#fff" stroke="#d6e3d1" strokeWidth="0.8">
      <circle cx="-6" cy="2" r="5" /><circle cx="0" cy="-1" r="6.5" /><circle cx="7" cy="2" r="5" />
      <rect x="-11" y="2" width="23" height="5" rx="2.5" stroke="none" />
    </g>
  );
}

/** The Potluck mark: a pot of gold. With `rainbow`, a rainbow draws itself in once and lands in the pot. */
export function PotOfGold({ className, rainbow, coins = 13 }: { className?: string; rainbow?: boolean; coins?: number }) {
  const still = !!useReducedMotion();
  if (!rainbow) return <svg viewBox="0 0 64 58" className={className} aria-hidden focusable="false"><Pot glint={!still} coins={coins} /></svg>;
  return (
    <svg viewBox="0 0 140 96" className={className} aria-hidden focusable="false">
      {BANDS.map((c, i) => {
        const r = 60 - i * 6;
        return (
          <motion.path key={c} d={`M ${70 - r} 72 A ${r} ${r} 0 0 1 ${70 + r} 72`} fill="none" stroke={c} strokeWidth="6.2"
            initial={{ pathLength: still ? 1 : 0 }} animate={{ pathLength: 1 }}
            transition={{ duration: 1.1, delay: still ? 0 : 0.15 + i * 0.07, ease: [0.22, 1, 0.36, 1] }} />
        );
      })}
      <Cloud x={13} y={70} />
      <Cloud x={127} y={70} />
      <g transform="translate(38 38)"><Pot glint={!still} coins={coins} /></g>
      <Shamrock x={16} y={88} s={0.9} fill="#2fa86a" />
      <Shamrock x={124} y={89} s={0.75} fill="#2fa86a" />
    </svg>
  );
}
