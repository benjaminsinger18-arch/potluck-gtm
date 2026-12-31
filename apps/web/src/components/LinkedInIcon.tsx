/** The two letters everyone knows, so nobody has to guess where the button goes. Drawn here, in the color of the text around it. */
export function LinkedInIcon({ size = 24, className }: { size?: number | string; className?: string; "aria-hidden"?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <rect x="2.5" y="2.5" width="19" height="19" rx="3.5" /><path d="M7.5 10.5V17M11.5 17v-6.5M11.5 13.5c0-1.8 1.2-3 2.6-3s2.4 1 2.4 2.9V17" /><path d="M7.5 7.2v.01" strokeWidth={2.6} />
    </svg>
  );
}
