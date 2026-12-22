import { cn } from "cn";

/** The Sprung Back spring, same shape and yellow as sprungback.com. Decorative: the name is always next to it or in the heading. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("grid size-8 shrink-0 place-items-center rounded-xl bg-primary shadow-[0_2px_8px_-2px_rgb(107_78_255/0.5)]", className)}>
      <svg viewBox="0 0 32 32" fill="none" className="size-[68%]">
        <path d="M4 26h7c9 0 9-7 2-7s-7-7 2-7 9 3 14-8" stroke="#FFC24B" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}
