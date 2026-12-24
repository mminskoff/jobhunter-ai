"use client";

import { useEffect, useRef } from "react";
import { Check as CheckIcon, CircleHelp, type LucideIcon } from "lucide-react";
import { cn } from "cn";

/* Pieces both kinds of practice share: they look like a small video call. */

/** While a call fills the screen, keep the keyboard out of the menu behind it. */
export function useFullScreen(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const nav = document.querySelector("nav");
    nav?.setAttribute("inert", "");
    return () => nav?.removeAttribute("inert");
  }, [on]);
}

export function Name({ children }: { children: React.ReactNode }) {
  return <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1 text-sm font-medium shadow-card">{children}</span>;
}

/** One button in the call bar: a picture with its name under it. */
export function Control({ icon: Icon, label, onClick, danger, disabled }: { icon: LucideIcon; label: string; onClick: () => void; danger?: boolean; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={cn("flex min-h-12 min-w-0 flex-1 flex-col items-center justify-start gap-1 rounded-xl px-0.5 py-1.5 text-xs leading-tight font-medium outline-none transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50 lg:min-w-24 lg:flex-none", danger && "text-red-700 hover:bg-red-50")}>
      <Icon className="size-5" aria-hidden />{label}
    </button>
  );
}

/** The live camera, flipped like a mirror. Muted, so it doesn't echo. */
export function Preview({ stream }: { stream: MediaStream | null }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => { if (video.current) video.current.srcObject = stream; }, [stream]);
  return <video ref={video} autoPlay muted playsInline className="size-full -scale-x-100 object-cover" aria-label="Your camera" data-testid="practice-camera" />;
}

export function Line({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return <li className="flex gap-2.5">{ok ? <CheckIcon className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-label="Good" /> : <CircleHelp className="mt-0.5 size-4 shrink-0 text-amber-700" aria-label="Look at this" />}<span>{children}</span></li>;
}
