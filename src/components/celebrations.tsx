"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { CELEBRATE_EVENT, CELEBRATIONS_TOGGLED, MESSAGES, type CelebrationKind } from "@/lib/celebrate";

const COLORS = ["#6b4eff", "#b24bf3", "#ff7a59", "#ffc24b", "#2fbf8f", "#4aa8ff"];
const CONFETTI: Record<CelebrationKind, number> = { applied: 26, screen: 32, interview: 44, offer: 110, followup: 0, rejected: 0 };
const SHOW_MS = 5200;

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
        left: Math.random() * 100, delay: Math.random() * (kind === "offer" ? 1.6 : 0.7), time: 2.2 + Math.random() * 1.6,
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
  const flies = show && show.kind !== "rejected" && show.kind !== "followup";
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
            <div className="min-w-0 flex-1">
              <div className="text-[16px] font-semibold tracking-[-0.01em]">{show.title}</div>
              <p className="text-[13px] text-muted-foreground">{show.body}</p>
            </div>
            <button type="button" aria-label="Dismiss" onClick={() => setShow(null)} className="-mr-1 grid size-7 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted"><X className="size-4" /></button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- What flies by (drawn for JobHunter) ---------- */

function PaperPlane() {
  return (
    <svg width="230" height="110" viewBox="0 0 230 110" fill="none">
      <path d="M4 84c30 14 52-22 34-30s-26 26 6 30 42-14 62-20" stroke="#b9acff" strokeWidth="3" strokeLinecap="round" strokeDasharray="2 9" />
      <path d="M222 14 116 52l34 14z" fill="#8f7bff" />
      <path d="M222 14 150 66l30 26z" fill="#6b4eff" />
      <path d="M150 66v32l14-19z" fill="#4630c4" />
      <path d="M222 14 150 66l14 13z" fill="#5a3df0" />
    </svg>
  );
}

function Rocket() {
  return (
    <svg width="230" height="110" viewBox="0 0 230 110" fill="none">
      <path d="M96 55c-24-13-46-7-82 0 36 7 58 13 82 0z" fill="#ffc24b" />
      <path d="M98 55c-16-8-30-5-52 0 22 5 36 8 52 0z" fill="#ff7a59" />
      <path d="M112 36 88 14c22-4 40 2 52 18zM112 74 88 96c22 4 40-2 52-18z" fill="#b24bf3" />
      <path d="M96 38c40-18 88-14 124 17-36 31-84 35-124 17-5-11-5-23 0-34z" fill="#6b4eff" />
      <path d="M186 34c13 5 24 12 34 21-10 9-21 16-34 21 6-14 6-28 0-42z" fill="#ff7a59" />
      <circle cx="154" cy="55" r="12" fill="#fff" /><circle cx="154" cy="55" r="7.5" fill="#4aa8ff" />
    </svg>
  );
}

function Balloon() {
  return (
    <svg width="130" height="180" viewBox="0 0 130 180" fill="none">
      <path d="M65 6c34 0 57 24 57 55 0 30-26 48-38 69H46C34 109 8 91 8 61 8 30 31 6 65 6z" fill="#6b4eff" />
      <path d="M65 6c17 0 28 24 28 55 0 30-12 48-18 69H55c-6-21-18-39-18-69C37 30 48 6 65 6z" fill="#ff7a59" />
      <path d="M65 6c6 0 10 24 10 55s-4 48-6 69h-8c-2-21-6-39-6-69S59 6 65 6z" fill="#ffc24b" />
      <path d="M48 130l5 22M82 130l-5 22" stroke="#7a5b3e" strokeWidth="2" />
      <rect x="49" y="151" width="32" height="23" rx="5" fill="#b07a4a" /><path d="M49 159h32" stroke="#8d5f37" strokeWidth="2" />
    </svg>
  );
}

const FLYERS = [PaperPlane, Rocket, Balloon];
