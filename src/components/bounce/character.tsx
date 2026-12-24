import { cn } from "cn";

export type Mood = "idle" | "talking" | "listening" | "thinking" | "happy";
const SAYS: Record<Mood, string> = { idle: "Bounce is here", talking: "Bounce is talking", listening: "Bounce is listening", thinking: "Bounce is thinking", happy: "Bounce is happy" };

/** Bounce with a face: a head on a spring. Moves with CSS only (globals.css), and stays still for people who turn motion off. */
export function BounceCharacter({ mood, className }: { mood: Mood; className?: string }) {
  return (
    <svg viewBox="0 0 120 150" fill="none" role="img" aria-label={SAYS[mood]} data-mood={mood} data-testid="bounce-character" className={cn("bounce-character text-primary", className)}>
      <ellipse cx="60" cy="143" rx="30" ry="4" fill="currentColor" opacity="0.15" />
      <g className="bc-spring" stroke="currentColor" strokeWidth="8" strokeLinecap="round">
        <path d="M80 128 40 118M80 110 40 100M80 92 40 82" opacity="0.5" />
        <path d="M40 138 80 128M40 118 80 110M40 100 80 92" />
      </g>
      <g className="bc-head">
        <circle cx="60" cy="47" r="38" fill="currentColor" />
        <g className="bc-eyes" fill="white">
          <ellipse cx="46" cy="42" rx="6" ry="8" />
          <ellipse cx="74" cy="42" rx="6" ry="8" />
          <g className="bc-pupils" fill="#1c1917"><circle cx="47" cy="43" r="3.2" /><circle cx="75" cy="43" r="3.2" /></g>
        </g>
        {mood === "talking" ? <ellipse className="bc-mouth" cx="60" cy="64" rx="9" ry="6" fill="white" />
          : <path d={mood === "happy" ? "M44 58Q60 78 76 58" : mood === "thinking" ? "M53 65H67" : "M49 61Q60 70 71 61"} stroke="white" strokeWidth="4" strokeLinecap="round" />}
      </g>
    </svg>
  );
}
