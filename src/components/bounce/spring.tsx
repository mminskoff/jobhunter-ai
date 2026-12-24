import { cn } from "cn";

/** Bounce: a small spring. It hops while thinking, and stays still for people who turn motion off. */
export function Spring({ hop = false, className }: { hop?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 28" fill="none" aria-hidden className={cn("size-6 origin-bottom", hop && "bounce-hop", className)}>
      <g stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M19 20 5 16M19 13 5 9" opacity="0.55" />
        <path d="M5 24 19 20M5 16 19 13M5 9 19 4" />
      </g>
    </svg>
  );
}
