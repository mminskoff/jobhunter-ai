"use client";
import { useState } from "react";
import { api, ErrorNote } from "@/components/client";
import { Button } from "@/components/ui/button";
import { CELEBRATIONS_TOGGLED, celebrate } from "@/lib/celebrate";

/** Settings → Celebrations toggle, with a preview. */
export function CelebrationsToggle({ initial }: { initial: boolean }) {
  const [on, setOn] = useState(initial);
  const [err, setErr] = useState<string | null>(null);
  const apply = (v: boolean) => { setOn(v); window.dispatchEvent(new CustomEvent(CELEBRATIONS_TOGGLED, { detail: v })); };
  return (
    <section id="celebrations" className="scroll-mt-4 space-y-2 rounded-2xl border bg-card p-5 text-sm" aria-label="Celebrations">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2>Celebrations</h2>
          <p className="text-muted-foreground">A short animation and a kind word when you apply, land an interview or get an offer. Turn it off for a quieter app.</p>
        </div>
        <label className="inline-flex shrink-0 items-center gap-2 text-sm">
          <input type="checkbox" checked={on} data-testid="celebrations-toggle" onChange={async (e) => {
            const v = e.target.checked; apply(v); setErr(null);
            try { await api("/api/settings/celebrations", "PUT", { on: v }); } catch (x) { apply(!v); setErr((x as Error).message); }
          }} />
          {on ? "On" : "Off"}
        </label>
      </div>
      {on && <Button size="sm" variant="tertiary" data-testid="celebrations-preview" onClick={() => celebrate("applied")}>Show me one</Button>}
      <ErrorNote text={err} />
    </section>
  );
}
