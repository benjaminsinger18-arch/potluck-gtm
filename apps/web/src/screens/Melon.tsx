import { motion } from "motion/react";

/** The Potluck mascot: an animated watermelon slice. */
export function Melon({ className }: { className?: string }) {
  const seeds = [[22, 29], [32, 34], [42, 29], [27, 38], [37, 38], [32, 27]];
  return (
    <svg viewBox="0 0 64 44" className={className} aria-hidden>
      <defs>
        <linearGradient id="flesh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ff5a6e" /><stop offset="1" stopColor="#ff1f4b" /></linearGradient>
      </defs>
      <path d="M4 8a28 28 0 0 0 56 0z" fill="#12a866" />
      <path d="M8 8a24 24 0 0 0 48 0z" fill="#e9ffe9" />
      <path d="M11 8a21 21 0 0 0 42 0z" fill="url(#flesh)" />
      {seeds.map(([x, y], i) => (
        <motion.ellipse key={i} cx={x} cy={y! - 14} rx="1.5" ry="2.4" fill="#1a1020"
          animate={{ ry: [2.4, 0.4, 2.4] }} transition={{ duration: 0.25, repeat: Infinity, repeatDelay: 3 + i * 0.7 }} />
      ))}
    </svg>
  );
}
