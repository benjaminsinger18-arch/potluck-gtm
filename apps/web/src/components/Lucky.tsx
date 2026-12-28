import { useId } from "react";
import { cn } from "@/lib/utils";

/** Lucky, as a company seal: hat, buckle and beard struck in gold, like the face on a coin. Drawn here, so nothing is downloaded. */
export function Lucky({ className, bow }: { className?: string; bow?: boolean }) {
  const id = useId();
  return (
    <svg viewBox="0 0 120 120" className={cn("block", className)} aria-hidden focusable="false">
      <defs>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2=".5" y2="1"><stop offset="0" stopColor="#f0d28a" /><stop offset=".55" stopColor="#d3a144" /><stop offset="1" stopColor="#a8752a" /></linearGradient>
        <linearGradient id={`${id}r`}>{["#e5484d", "#f5933a", "#f5c542", "#2fa86a", "#3b82d6", "#7c5cd6"].map((c, i) => <stop key={c} offset={i / 5} stopColor={c} />)}</linearGradient>
        <mask id={`${id}m`}>
          <rect width="120" height="120" fill="#fff" />
          <g fill="none" stroke="#000" strokeLinecap="round">
            <path d="M41 37.500h38" strokeWidth="1.600" /><path d="M54.500 34h11v10h-11Z" strokeWidth="1.800" />
            <path d="M44 81c2 8 6 13 10 17M51 84c1 7 3 12 6 16M69 84c-1 7-3 12-6 16M76 81c-2 8-6 13-10 17M60 88v14" strokeWidth="1.300" />
            <path d="M54 80.500q6 3.200 12 0" strokeWidth="2.400" />
          </g>
        </mask>
      </defs>
      <circle cx="60" cy="60" r="57" fill="none" stroke={`url(#${id}g)`} strokeWidth="1.800" />
      <circle cx="60" cy="60" r="52" fill="none" stroke={`url(#${id}g)`} strokeWidth="2.400" strokeDasharray=".1 5.350" strokeLinecap="round" />
      {bow && <path d="M10.500 45a52 52 0 0 1 99 0" fill="none" stroke={`url(#${id}r)`} strokeWidth="3" strokeLinecap="round" />}
      <g fill={`url(#${id}g)`} mask={`url(#${id}m)`}>
        <path d="M42.500 43 39.500 20c-.3-2.600 1-4 3.600-4.300 11-1.200 22.800-1.200 33.800 0 2.600.3 3.900 1.700 3.600 4.300L77.500 43c-11 1.600-24 1.600-35 0Z" />
        <path d="M27 47c0-3 3-4.200 6.500-3.600 17 2.900 36 2.900 53 0C90 42.800 93 44 93 47c0 4.600-14 7.400-33 7.400S27 51.600 27 47Z" />
        <path d="M36.500 67c-6-.6-11-4.200-13.500-10.500 5.500.2 10.500 1.600 13.200 3.800ZM83.500 67c6-.6 11-4.200 13.500-10.500-5.500.2-10.500 1.600-13.200 3.800Z" />
        <path d="M38 56.500c-2 13-.5 27 7.500 35.500C50 97 55.500 101 60 105c4.500-4 10-8 14.500-13 8-8.500 9.500-22.500 7.500-35.500l-5 .8c.8 8-.6 12.900-4.600 15.100-3.800-3.200-8.900-2.900-12.400-.2-3.500-2.700-8.600-3-12.400.2-4-2.200-5.400-7.100-4.600-15.100Z" />
        <path d="M49.500 62.200q3-2.200 6 0M64.500 62.200q3-2.200 6 0" fill="none" stroke={`url(#${id}g)`} strokeWidth="2.200" strokeLinecap="round" />
      </g>
    </svg>
  );
}
