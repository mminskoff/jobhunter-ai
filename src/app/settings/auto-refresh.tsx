"use client";
import { useState } from "react";
import { api, ErrorNote } from "@/components/client";

/** Settings → Daily refresh toggle. */
export function AutoRefreshToggle({ initial, last }: { initial: boolean; last: string | null }) {
  const [on, setOn] = useState(initial);
  const [err, setErr] = useState<string | null>(null);
  return (
    <section className="space-y-2 rounded-2xl border bg-card p-5 text-sm" aria-label="Daily refresh">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2>Daily refresh</h2>
          <p className="text-muted-foreground">While Sprung Back is running, it checks every company feed about once a day, one site at a time, and scores new jobs. New high matches show up first on Overview.</p>
          <p className="mt-1 text-xs text-muted-foreground">{last ?? "No refresh has run yet."}</p>
        </div>
        <label className="inline-flex shrink-0 items-center gap-2 text-sm">
          <input type="checkbox" checked={on} data-testid="auto-refresh" onChange={async (e) => {
            const v = e.target.checked; setOn(v); setErr(null);
            try { await api("/api/settings/auto-refresh", "PUT", { on: v }); } catch (x) { setOn(!v); setErr((x as Error).message); }
          }} />
          {on ? "On" : "Off"}
        </label>
      </div>
      <ErrorNote text={err} />
    </section>
  );
}
