"use client";
import { useEffect, useId, useRef } from "react";
import { cn } from "cn";
import { MOUTH, heard, mouth } from "./face";

export type Mood = "idle" | "talking" | "listening" | "thinking" | "happy";
const SAYS: Record<Mood, string> = { idle: "Bounce is here", talking: "Bounce is talking", listening: "Bounce is listening", thinking: "Bounce is thinking", happy: "Bounce is happy" };
const DARK = "#1e1147";
/** Least time between nods, and how often to nod when nothing tells us they're talking. */
const NOD_GAP_MS = 2600, NOD_ANYWAY_MS = 5000;
const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Bounce with a face: a head on a spring. Resting movement is CSS (globals.css). The mouth follows the voice, and nods
    follow theirs when `hears` is on. Everything stays still for people who turn motion off. */
export function BounceCharacter({ mood, hears = false, className }: { mood: Mood; hears?: boolean; className?: string }) {
  const id = useId();
  const lips = useRef<SVGGElement>(null);
  const nod = useRef<SVGGElement>(null);

  useEffect(() => {
    if (mood !== "talking" || still()) return;
    return mouth.on((shape) => { if (lips.current) lips.current.style.transform = `scale(${MOUTH[shape].join(",")})`; });
  }, [mood]);

  useEffect(() => {
    if (mood !== "listening" || still()) return;
    let last = Date.now();
    const go = () => {
      if (Date.now() - last < NOD_GAP_MS) return;
      last = Date.now();
      nod.current?.animate?.([{ transform: "none" }, { transform: "translateY(4px) rotate(2deg)" }, { transform: "translateY(0.5px)" }, { transform: "translateY(3px) rotate(1deg)" }, { transform: "none" }], { duration: 1000, easing: "ease-in-out" });
    };
    if (hears) return heard.on(go);
    const timer = setInterval(go, NOD_ANYWAY_MS);
    return () => clearInterval(timer);
  }, [mood, hears]);

  const ref = (name: string) => `url(#${id}${name})`;
  return (
    <svg viewBox="0 0 120 150" fill="none" role="img" aria-label={SAYS[mood]} data-mood={mood} data-testid="bounce-character" className={cn("bounce-character text-primary", className)}>
      <defs>
        <radialGradient id={`${id}ball`} cx="0.36" cy="0.26" r="0.82">
          <stop offset="0" stopColor="#fff" stopOpacity="0.42" /><stop offset="0.4" stopColor="#fff" stopOpacity="0.06" /><stop offset="0.62" stopColor={DARK} stopOpacity="0" /><stop offset="1" stopColor={DARK} stopOpacity="0.42" />
        </radialGradient>
        <linearGradient id={`${id}wire`} x1="38" y1="0" x2="82" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor={DARK} stopOpacity="0.3" /><stop offset="0.35" stopColor="#fff" stopOpacity="0.38" /><stop offset="0.65" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor={DARK} stopOpacity="0.34" />
        </linearGradient>
        <radialGradient id={`${id}floor`}><stop offset="0" stopColor={DARK} stopOpacity="0.28" /><stop offset="1" stopColor={DARK} stopOpacity="0" /></radialGradient>
        <clipPath id={`${id}eyes`}><ellipse cx="45.5" cy="45" rx="8.5" ry="10" /><ellipse cx="74.5" cy="45" rx="8.5" ry="10" /></clipPath>
        <clipPath id={`${id}mouth`}><path d="M49 62Q60 60 71 62Q70 76 60 76Q50 76 49 62Z" /></clipPath>
      </defs>
      <ellipse className="bc-floor" cx="60" cy="143" rx="36" ry="6" fill={ref("floor")} />
      <g className="bc-spring" strokeWidth="8.5" strokeLinecap="round">
        <g stroke="currentColor"><path d="M79 127Q60 127 41 117M79 109Q60 109 41 99M79 91Q60 91 41 81" /><path d="M79 127Q60 127 41 117M79 109Q60 109 41 99M79 91Q60 91 41 81" stroke={DARK} strokeOpacity="0.42" /></g>
        <path d="M41 137Q60 139 79 127M41 117Q60 121 79 109M41 99Q60 103 79 91" stroke="currentColor" />
        <path d="M41 137Q60 139 79 127M41 117Q60 121 79 109M41 99Q60 103 79 91" stroke={ref("wire")} />
      </g>
      <g className="bc-head">
        <g ref={nod} className="bc-nod">
          <circle cx="60" cy="48" r="39" fill="currentColor" />
          <circle cx="60" cy="48" r="39" fill={ref("ball")} />
          <ellipse cx="42" cy="22" rx="9" ry="4.5" fill="white" opacity="0.28" transform="rotate(-34 42 22)" />
          <g className="bc-brows" stroke={DARK} strokeWidth="3.4" strokeLinecap="round" opacity="0.8">
            <path className="bc-brow-left" d="M38 30.5Q44.5 26.5 51 29.5" /><path className="bc-brow-right" d="M69 29.5Q75.5 26.5 82 30.5" />
          </g>
          {mood === "happy" ? <path d="M37.5 47Q45.5 36 53.5 47M66.5 47Q74.5 36 82.5 47" stroke="white" strokeWidth="4.4" strokeLinecap="round" /> : (
            <g clipPath={ref("eyes")}>
              <rect x="35" y="36.5" width="50" height="20.5" fill="white" />
              <g className="bc-pupils">
                <circle cx="46.5" cy="46" r="5.4" fill={DARK} /><circle cx="73.5" cy="46" r="5.4" fill={DARK} />
                <circle cx="48.4" cy="43.8" r="1.8" fill="white" /><circle cx="75.4" cy="43.8" r="1.8" fill="white" />
              </g>
              <g className="bc-lids"><rect x="35" y="12" width="50" height="25.5" fill="currentColor" /><rect x="35" y="12" width="50" height="25.5" fill={DARK} opacity="0.18" /></g>
            </g>
          )}
          <g fill="#ff8fb1" opacity="0.34"><ellipse cx="34" cy="59" rx="5.5" ry="3.4" /><ellipse cx="86" cy="59" rx="5.5" ry="3.4" /></g>
          {mood === "talking" || mood === "happy" ? (
            <g ref={lips} className="bc-mouth">
              <g clipPath={ref("mouth")}><rect x="46" y="58" width="28" height="20" fill={DARK} /><rect x="46" y="58" width="28" height="6.4" fill="white" /><ellipse cx="60" cy="76.5" rx="8" ry="5" fill="#ff7d9c" /></g>
            </g>
          ) : <path d={mood === "thinking" ? "M56 67Q62 65.5 67 66.5" : "M51 64.5Q60 72 69 64.5"} stroke="white" strokeWidth="3.6" strokeLinecap="round" />}
        </g>
      </g>
    </svg>
  );
}
