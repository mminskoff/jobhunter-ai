"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { CELEBRATE_EVENT, CELEBRATIONS_TOGGLED, MESSAGES, type CelebrationKind } from "@/lib/celebrate";

const COLORS = ["var(--indigo-600)", "#b24bf3", "#ff7a59", "var(--yellow-300)", "var(--mint-400)", "#4aa8ff"];
const CONFETTI: Record<CelebrationKind, number> = { applied: 26, screen: 32, interview: 44, offer: 110, followup: 0, rejected: 0 };
const SHOW_MS = 5200;
/** When the spring launches the plane: 40% of the way through celebrate-spring in globals.css. */
const LAUNCH_S = 2.1;

interface Piece { left: number; delay: number; time: number; drift: number; spin: number; color: string; round: boolean }
interface Show { id: number; kind: CelebrationKind; title: string; body: string; flyer: number; pieces: Piece[] }

const pick = (n: number) => Math.floor(Math.random() * n);

/** Lives in the layout and plays one celebration at a time. Never blocks clicks. */
export function Celebrations({ enabled }: { enabled: boolean }) {
  const [show, setShow] = useState<Show | null>(null);
  const on = useRef(enabled);
  useEffect(() => { on.current = enabled; }, [enabled]);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let count = 0;
    const play = (e: Event) => {
      if (!on.current) return;
      const kind = (e as CustomEvent<CelebrationKind>).detail;
      const lines = MESSAGES[kind];
      if (!lines) return;
      const pieces = Array.from({ length: CONFETTI[kind] }, () => ({
        left: Math.random() * 100,
        // Applying waits for the spring to let go of the plane.
        delay: kind === "applied" ? LAUNCH_S + Math.random() * 0.4 : Math.random() * (kind === "offer" ? 1.6 : 0.7),
        time: kind === "applied" ? 1.7 + Math.random() * 0.8 : 2.2 + Math.random() * 1.6,
        drift: Math.random() * 160 - 80, spin: 360 + Math.random() * 720, color: COLORS[pick(COLORS.length)], round: Math.random() > 0.6,
      }));
      clearTimeout(timer);
      setShow({ id: ++count, kind, ...lines[pick(lines.length)], flyer: pick(FLYERS.length), pieces });
      timer = setTimeout(() => setShow(null), SHOW_MS);
    };
    const toggled = (e: Event) => {
      on.current = (e as CustomEvent<boolean>).detail;
      if (!on.current) setShow(null);
    };
    window.addEventListener(CELEBRATE_EVENT, play);
    window.addEventListener(CELEBRATIONS_TOGGLED, toggled);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(CELEBRATE_EVENT, play);
      window.removeEventListener(CELEBRATIONS_TOGGLED, toggled);
    };
  }, []);

  const Flyer = show ? FLYERS[show.flyer] : null;
  const flies = show && (show.kind === "screen" || show.kind === "interview" || show.kind === "offer");
  return (
    <div className="pointer-events-none fixed inset-0 z-[60] overflow-hidden" data-testid="celebrations">
      {show && (
        <div key={show.id} data-kind={show.kind}>
          <div className="celebrate-motion" aria-hidden>
            {show.pieces.map((p, i) => (
              <span
                key={i}
                className="celebrate-confetti"
                style={{ left: `${p.left}%`, background: p.color, borderRadius: p.round ? "50%" : 2, animationDelay: `${p.delay}s`, animationDuration: `${p.time}s`, "--drift": `${p.drift}px`, "--spin": `${p.spin}deg` } as React.CSSProperties}
              />
            ))}
            {flies && Flyer && <div className="celebrate-fly"><div className="celebrate-bob"><Flyer /></div></div>}
          </div>
          <div role="status" className="celebrate-note pointer-events-auto absolute bottom-8 left-1/2 flex w-[min(24rem,calc(100vw-2rem))] -translate-x-1/2 items-start gap-3 rounded-2xl border bg-card px-5 py-4 text-card-foreground shadow-[0_16px_48px_-12px_rgb(28_20_80/0.35)]">
            {show.kind === "applied" && <SpringLaunch />}
            <div className="min-w-0 flex-1">
              <div className="text-base font-semibold tracking-[-0.01em]">{show.title}</div>
              <p className="text-[13px]/5 text-muted-foreground">{show.body}</p>
            </div>
            <button type="button" aria-label="Dismiss" onClick={() => setShow(null)} className="-mr-1 grid size-7 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted"><X className="size-4" /></button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- What flies by (drawn for JobHunter) ---------- */

/** Stands on the note: a spring pops up with a flag, squashes down, and flings the paper plane away. */
function SpringLaunch() {
  return (
    <div className="celebrate-motion celebrate-launch" aria-hidden data-testid="spring-launch">
      <svg className="celebrate-spring" width="64" height="100" viewBox="0 0 64 100" fill="none" preserveAspectRatio="none">
        <g strokeWidth="6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M54 88 10 76M54 64 10 52M54 40 10 28M54 16 10 4" stroke="var(--indigo-800)" vectorEffect="non-scaling-stroke" />
          <path d="M10 98 54 88M10 76 54 64M10 52 54 40M10 28 54 16" stroke="var(--indigo-400)" vectorEffect="non-scaling-stroke" />
        </g>
      </svg>
      <div className="celebrate-spring-top">
        <svg width="150" height="92" viewBox="0 0 150 92" fill="none">
          <rect x="62" y="82" width="76" height="10" rx="5" fill="var(--indigo-800)" />
          <path d="M68 84V8" stroke="var(--indigo-800)" strokeWidth="4" strokeLinecap="round" />
          <g className="celebrate-flag">
            <path d="M68 9C50 3 34 16 6 9l8 15-8 15c28 7 44-6 62 0z" fill="#ff7a59" />
            <text x="42" y="29.5" textAnchor="middle" fontSize="15" fontWeight="700" fill="#3a1206">Sent!</text>
          </g>
        </svg>
      </div>
      <div className="celebrate-plane">
        <svg width="84" height="68" viewBox="112 10 114 92" fill="none">
          <path d="M222 14 116 52l34 14z" fill="var(--indigo-400)" />
          <path d="M222 14 150 66l30 26z" fill="var(--indigo-600)" />
          <path d="M150 66v32l14-19z" fill="var(--indigo-800)" />
          <path d="M222 14 150 66l14 13z" fill="var(--indigo-700)" />
        </svg>
      </div>
    </div>
  );
}

function PaperPlane() {
  return (
    <svg width="230" height="110" viewBox="0 0 230 110" fill="none">
      <path d="M4 84c30 14 52-22 34-30s-26 26 6 30 42-14 62-20" stroke="var(--indigo-300)" strokeWidth="3" strokeLinecap="round" strokeDasharray="2 9" />
      <path d="M222 14 116 52l34 14z" fill="var(--indigo-400)" />
      <path d="M222 14 150 66l30 26z" fill="var(--indigo-600)" />
      <path d="M150 66v32l14-19z" fill="var(--indigo-800)" />
      <path d="M222 14 150 66l14 13z" fill="var(--indigo-700)" />
    </svg>
  );
}

function Rocket() {
  return (
    <svg width="230" height="110" viewBox="0 0 230 110" fill="none">
      <path d="M96 55c-24-13-46-7-82 0 36 7 58 13 82 0z" fill="var(--yellow-300)" />
      <path d="M98 55c-16-8-30-5-52 0 22 5 36 8 52 0z" fill="#ff7a59" />
      <path d="M112 36 88 14c22-4 40 2 52 18zM112 74 88 96c22 4 40-2 52-18z" fill="#b24bf3" />
      <path d="M96 38c40-18 88-14 124 17-36 31-84 35-124 17-5-11-5-23 0-34z" fill="var(--indigo-600)" />
      <path d="M186 34c13 5 24 12 34 21-10 9-21 16-34 21 6-14 6-28 0-42z" fill="#ff7a59" />
      <circle cx="154" cy="55" r="12" fill="#fff" /><circle cx="154" cy="55" r="7.5" fill="#4aa8ff" />
    </svg>
  );
}

function Balloon() {
  return (
    <svg width="130" height="180" viewBox="0 0 130 180" fill="none">
      <path d="M65 6c34 0 57 24 57 55 0 30-26 48-38 69H46C34 109 8 91 8 61 8 30 31 6 65 6z" fill="var(--indigo-600)" />
      <path d="M65 6c17 0 28 24 28 55 0 30-12 48-18 69H55c-6-21-18-39-18-69C37 30 48 6 65 6z" fill="#ff7a59" />
      <path d="M65 6c6 0 10 24 10 55s-4 48-6 69h-8c-2-21-6-39-6-69S59 6 65 6z" fill="var(--yellow-300)" />
      <path d="M48 130l5 22M82 130l-5 22" stroke="#7a5b3e" strokeWidth="2" />
      <rect x="49" y="151" width="32" height="23" rx="5" fill="#b07a4a" /><path d="M49 159h32" stroke="#8d5f37" strokeWidth="2" />
    </svg>
  );
}

const FLYERS = [PaperPlane, Rocket, Balloon];
