import { Info, UserRound } from "lucide-react";
import { cn } from "cn";

/** On every coach page, so nobody thinks these are real people. */
export function ExampleNote() {
  return (
    <p className="mb-5 flex items-start gap-2.5 rounded-2xl border border-primary/20 bg-primary/5 px-4 py-3 text-sm" data-testid="example-note">
      <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
      <span>This is a preview. These coaches are made up and the prices are placeholders. Nothing is booked or charged.</span>
    </p>
  );
}
export function Tag({ children }: { children: React.ReactNode }) {
  return <span className="inline-flex rounded-full bg-accent px-2.5 py-0.5 text-[13px] text-accent-foreground">{children}</span>;
}
export const ExampleTag = () => <span className="inline-flex shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">Example</span>;

/** Where a coach's photo goes. A plain outline until there are real coaches: never a stock or made-up face. */
export function CoachPhoto({ size = "card" }: { size?: "card" | "profile" }) {
  return (
    <span aria-hidden data-testid="coach-photo" className={cn("grid shrink-0 place-items-end justify-center overflow-hidden rounded-full bg-accent text-primary/45 ring-1 ring-border", size === "card" ? "size-16" : "size-24")}>
      <UserRound strokeWidth={1.25} className={size === "card" ? "-mb-1.5 size-14" : "-mb-2 size-20"} />
    </span>
  );
}
