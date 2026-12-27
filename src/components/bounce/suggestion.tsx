"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { Check } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import type { Done, Suggestion } from "@/lib/bounce/types";
import { Spring } from "./spring";

export type Answer = { state: "saving" | "no" } | { state: "failed"; error: string } | { state: "done" | "undone"; done: Done };

/** One thing Bounce offers to do. Nothing happens until the first button is pressed. */
export function SuggestionCard({ s, answer, onYes, onNo, onUndo }: { s: Suggestion; answer?: Answer; onYes: () => void; onNo: () => void; onUndo: () => void }) {
  if (answer?.state === "no") return <Result text={`Okay, I left it as it was. (${s.title})`} />;
  if (answer?.state === "undone") return <Result text={answer.done.text} />;
  if (answer?.state === "done") {
    return (
      <Result ok text={answer.done.text}>
        {answer.done.link && <Link href={answer.done.link.href} className={buttonVariants({ size: "sm", variant: "secondary" })}>{answer.done.link.label}</Link>}
        {answer.done.undo && <Button size="sm" variant="tertiary" onClick={onUndo}>Undo</Button>}
      </Result>
    );
  }
  const saving = answer?.state === "saving";
  return (
    <div role="group" aria-label={s.title} data-testid="bounce-suggestion" className="space-y-3 rounded-2xl border bg-background p-4">
      <div className="space-y-1">
        <p className="text-[15px]/6 font-semibold">{s.title}</p>
        <p className="text-sm text-muted-foreground">{s.detail}</p>
        {s.quote && <p className="rounded-xl border bg-card px-3 py-2 text-sm whitespace-pre-line">{s.quote}</p>}
        {s.cost && <p className="text-sm font-medium">{s.cost}</p>}
      </div>
      {answer?.state === "failed" && <p role="alert" className="text-sm text-danger">{answer.error}</p>}
      {saving ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Spring hop className="size-5 text-primary" /> {s.cost ? "Working on it. You can keep using the app." : "Saving…"}</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={onYes}>{answer?.state === "failed" ? "Try again" : s.yes}</Button>
          <Button size="sm" variant="tertiary" onClick={onNo}>No thanks</Button>
        </div>
      )}
    </div>
  );
}

/** Takes the keyboard focus from the button it replaces. */
function Result({ text, ok, children }: { text: string; ok?: boolean; children?: React.ReactNode }) {
  const line = useRef<HTMLDivElement>(null);
  useEffect(() => { line.current?.focus({ preventScroll: true }); }, []);
  return (
    <div ref={line} tabIndex={-1} className="flex flex-wrap items-center gap-2 text-sm outline-none">
      {ok && <Check className="size-4 shrink-0 text-success" />}
      <span className={ok ? "font-medium" : "text-muted-foreground"}>{text}</span>
      {children}
    </div>
  );
}
