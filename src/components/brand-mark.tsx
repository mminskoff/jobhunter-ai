"use client";
import { useId } from "react";
import { cn } from "cn";

/** The Sprung Back mark: the spring cut out of a circle, so the purple shows through. Decorative: the name is always beside it. */
export function BrandMark({ className }: { className?: string }) {
  const cut = useId();
  return (
    <span aria-hidden className={cn("grid size-9 shrink-0 place-items-center rounded-[28%] bg-primary shadow-[0_2px_8px_-2px_rgb(107_78_255/0.5)]", className)}>
      <svg viewBox="0 0 40 40" className="size-[76%]">
        <mask id={cut} maskUnits="userSpaceOnUse" x="0" y="0" width="40" height="40">
          <circle cx="20" cy="20" r="20" fill="#fff" />
          <path d="M-11 31h25c9 0 9-7 2-7s-7-7 2-7 9 3 14-8l8-17.6" fill="none" stroke="#000" strokeWidth="4.4" strokeLinecap="round" strokeLinejoin="round" />
        </mask>
        <rect width="40" height="40" fill="#FFC24B" mask={`url(#${cut})`} />
      </svg>
    </span>
  );
}
