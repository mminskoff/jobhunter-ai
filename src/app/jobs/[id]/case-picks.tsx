"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, Check, FolderOpen, TriangleAlert } from "lucide-react";
import { ActionButton, api } from "@/components/client";
import { RUBRIC, type PicksResult, type ScoredCase } from "@/lib/portfolio/rubric";

type Picks = PicksResult & { costUsd: number; updatedAt: string; stale: boolean };

function Breakdown({ c }: { c: ScoredCase }) {
  return (
    <ul className="mt-2 grid gap-x-6 gap-y-1 text-xs text-muted-foreground xl:grid-cols-2">
      {RUBRIC.map((r) => (
        <li key={r.key} className="grid grid-cols-[9rem_1fr_2.75rem] sm:grid-cols-[10rem_6rem_2.75rem] items-center gap-2">
          <span className="truncate">{r.label}</span>
          <span className="h-1.5 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-primary/70" style={{ width: `${c.scores[r.key] * 10}%` }} /></span>
          <span className="text-right tabular-nums">{Math.round((c.scores[r.key] / 10) * r.weight)}/{r.weight}</span>
        </li>
      ))}
      {c.resultsAdjust !== 0 && <li>Your results: <span className="tabular-nums">{c.resultsAdjust > 0 ? "+" : ""}{c.resultsAdjust}</span></li>}
    </ul>
  );
}

function SentToggle({ on, onToggle, disabled }: { on: boolean; onToggle: () => void; disabled: boolean }) {
  return (
    <button type="button" onClick={onToggle} disabled={disabled} aria-pressed={on}
      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium ring-1 ring-inset transition ${on ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20" : "text-muted-foreground ring-border hover:bg-muted"}`}>
      {on && <Check className="size-3" />}{on ? "Sent" : "Mark sent"}
    </button>
  );
}

/** Which portfolio case studies to lead with for this job, scored with the rubric, plus what was actually sent. */
export function CasePicksCard({ jobId, picks, caseCount, sent: initialSent, llm, paused, hasDescription }: {
  jobId: string; picks: Picks | null; caseCount: number; sent: string[]; llm: boolean; paused: boolean; hasDescription: boolean;
}) {
  const [sent, setSent] = useState(initialSent);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const toggle = async (slug: string) => {
    const next = sent.includes(slug) ? sent.filter((s) => s !== slug) : [...sent, slug];
    setSaving(true); setErr(null);
    try { await api(`/api/jobs/${jobId}/case-sent`, "POST", { slugs: next }); setSent(next); }
    catch (e) { setErr((e as Error).message); }
    finally { setSaving(false); }
  };
  const cannot = !caseCount ? null : !llm ? "Needs an API key (Settings → LLM)." : paused ? "Paused in Settings → API spend." : !hasDescription ? "Paste the job description first." : null;

  return (
    <section id="case-studies" className="scroll-mt-6 space-y-4 rounded-2xl border bg-card p-5 shadow-card" aria-label="Case studies to lead with" data-testid="case-picks">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="grid size-8 place-items-center rounded-lg bg-sky-50 text-sky-600"><FolderOpen className="size-4" /></span>
          <div>
            <h2>Case studies to lead with</h2>
            <p className="text-xs text-muted-foreground">
              {picks ? <>Scored {new Date(picks.updatedAt).toLocaleDateString()} against {caseCount} case studies · about ${picks.costUsd.toFixed(3)}{picks.stale && " · your portfolio changed since, re-score to update"}</>
                : "Scores each case study on 5 questions and picks the 2 that fit this job best."}
            </p>
          </div>
        </div>
        {!caseCount ? (
          <Link href="/settings#portfolio" className="text-sm text-primary hover:underline">Import your portfolio first</Link>
        ) : cannot ? <span className="text-xs text-muted-foreground">{cannot}</span> : (
          <ActionButton url={`/api/jobs/${jobId}/case-picks`} label={picks ? "Re-score" : "Pick case studies (about 3¢)"} busyLabel="Scoring…" variant={picks ? "ghost" : "outline"} testId="pick-cases" />
        )}
      </div>

      {picks && (
        <>
          <ol className="space-y-3">
            {picks.picks.map((c, i) => (
              <li key={c.slug} className="rounded-xl border bg-background/60 p-4">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-semibold text-primary">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <a href={c.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium hover:underline">{c.title}<ArrowUpRight className="size-3.5" /></a>
                      <span className="text-xs text-muted-foreground">{c.tags}</span>
                    </div>
                    <p className="mt-1 text-sm text-foreground/85">{c.why}</p>
                    <Breakdown c={c} />
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-2">
                    <span className="text-lg font-semibold tabular-nums">{c.total}</span>
                    <SentToggle on={sent.includes(c.slug)} onToggle={() => toggle(c.slug)} disabled={saving} />
                  </div>
                </div>
              </li>
            ))}
          </ol>

          {picks.gap && (
            <p className="flex gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900"><TriangleAlert className="mt-0.5 size-4 shrink-0" /><span><span className="font-medium">Not covered by your portfolio:</span> {picks.gap}</span></p>
          )}

          {picks.others.length > 0 && (
            <details className="text-sm">
              <summary className="cursor-pointer text-muted-foreground">The other {picks.others.length}</summary>
              <ul className="mt-2 space-y-2">
                {picks.others.map((c) => (
                  <li key={c.slug} className="flex items-start justify-between gap-3 border-t pt-2">
                    <div className="min-w-0">
                      <a href={c.url} target="_blank" rel="noreferrer" className="font-medium hover:underline">{c.title}</a>
                      <p className="text-xs text-muted-foreground">{c.why}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="tabular-nums text-muted-foreground">{c.total}</span>
                      <SentToggle on={sent.includes(c.slug)} onToggle={() => toggle(c.slug)} disabled={saving} />
                    </div>
                  </li>
                ))}
              </ul>
            </details>
          )}
          <p className="text-xs text-muted-foreground">Mark what you actually send. Once a case study has gone out 5 times, its own screen rate starts moving its score.</p>
          {err && <p className="text-xs text-red-700" role="alert">{err}</p>}
        </>
      )}
    </section>
  );
}
