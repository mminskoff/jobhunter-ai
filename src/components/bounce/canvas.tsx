"use client";

import { ArrowLeft, Check, ChevronRight, CircleHelp, X } from "lucide-react";
import { ScoreBadge } from "@/components/common";
import { Button } from "@/components/ui/button";
import { SAMPLE_APPLICATIONS, SAMPLE_JOBS, SAMPLE_TODAY, canvasTitle, type CanvasView, type SampleJob } from "@/lib/bounce/sample";

/** The work Bounce made, shown next to the chat. */
export function Canvas({ view, onView, onClose }: { view: CanvasView; onView: (v: CanvasView) => void; onClose: () => void }) {
  const job = view.kind === "job" ? SAMPLE_JOBS.find((j) => j.id === view.id) : undefined;
  return (
    <section aria-label={`Canvas: ${canvasTitle(view)}`} data-testid="bounce-canvas" className="flex min-w-0 flex-1 flex-col bg-background">
      <header className="flex h-16 shrink-0 items-center gap-2 border-b px-4 lg:px-6">
        <Button variant="ghost" size="sm" className="-ml-2 h-11 lg:hidden" onClick={onClose}><ArrowLeft /> Chat</Button>
        <h2 className="min-w-0 truncate">{canvasTitle(view)}</h2>
        <SampleTag />
        <Button variant="ghost" size="icon" className="ml-auto hidden lg:inline-flex" aria-label="Close canvas" onClick={onClose}><X /></Button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl px-4 py-6 lg:px-8 lg:py-8">
          {view.kind === "today" && <Today />}
          {view.kind === "matches" && <Matches onOpen={(id) => onView({ kind: "job", id })} />}
          {view.kind === "applications" && <Applications />}
          {job && <Job job={job} onBack={() => onView({ kind: "matches" })} />}
        </div>
      </div>
    </section>
  );
}

export function SampleTag() {
  return <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-900">Sample</span>;
}

/** A letter, not a logo lookup: these companies don't exist. */
function Initial({ name }: { name: string }) {
  return <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-xl bg-secondary text-[15px] font-semibold text-muted-foreground">{name[0]}</span>;
}

function Today() {
  return (
    <ol className="space-y-3">
      {SAMPLE_TODAY.map((t, i) => (
        <li key={t.title} className="flex items-start gap-4 rounded-2xl border bg-card p-4 shadow-card">
          <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-accent text-sm font-semibold text-accent-foreground">{i + 1}</span>
          <div className="min-w-0 flex-1">
            <h3 className="text-[15px] font-semibold">{t.title}</h3>
            <p className="text-sm text-muted-foreground">{t.note}</p>
          </div>
          <span className="shrink-0 pt-0.5 text-[13px] text-muted-foreground">{t.minutes} min</span>
        </li>
      ))}
    </ol>
  );
}

function Matches({ onOpen }: { onOpen: (id: string) => void }) {
  return (
    <ul className="space-y-3">
      {SAMPLE_JOBS.map((j) => (
        <li key={j.id}>
          <button type="button" onClick={() => onOpen(j.id)} className="group flex w-full items-start gap-4 rounded-2xl border bg-card p-4 text-left shadow-card transition-colors outline-none hover:border-ring focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50">
            <Initial name={j.company} />
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold">{j.title}</span>
              <span className="block text-sm text-muted-foreground">{j.company}</span>
              <span className="block text-sm text-muted-foreground">{j.place} · {j.pay}</span>
              <span className="mt-2 block text-sm">{j.why}</span>
            </span>
            <ScoreBadge score={j.score} />
            <ChevronRight className="mt-1 size-4 shrink-0 text-muted-foreground group-hover:text-foreground" />
          </button>
        </li>
      ))}
    </ul>
  );
}

function Job({ job, onBack }: { job: SampleJob; onBack: () => void }) {
  return (
    <div className="space-y-6">
      <Button variant="ghost" size="sm" className="-ml-3" onClick={onBack}><ArrowLeft /> All matches</Button>
      <div className="flex items-start gap-4">
        <Initial name={job.company} />
        <div className="min-w-0 flex-1">
          <p className="font-medium">{job.company}</p>
          <p className="text-sm text-muted-foreground">{job.place} · {job.pay}</p>
        </div>
        <ScoreBadge score={job.score} size="lg" />
      </div>
      <Points title="What you already have" items={job.have} icon={<Check className="mt-0.5 size-4 shrink-0 text-emerald-700" />} />
      <Points title="Worth checking first" items={job.check} icon={<CircleHelp className="mt-0.5 size-4 shrink-0 text-amber-700" />} />
    </div>
  );
}

function Points({ title, items, icon }: { title: string; items: string[]; icon: React.ReactNode }) {
  return (
    <div className="rounded-2xl border bg-card p-5 shadow-card">
      <h3 className="mb-3 text-[15px] font-semibold">{title}</h3>
      <ul className="space-y-2 text-sm">{items.map((t) => <li key={t} className="flex gap-2.5">{icon}<span>{t}</span></li>)}</ul>
    </div>
  );
}

function Applications() {
  return (
    <div className="space-y-6">
      {SAMPLE_APPLICATIONS.map((s) => (
        <div key={s.stage}>
          <h3 className="mb-2 text-sm font-semibold">{s.stage} <span className="font-normal text-muted-foreground">{s.items.length}</span></h3>
          <ul className="divide-y rounded-2xl border bg-card shadow-card">
            {s.items.map((a) => (
              <li key={a.company} className="flex items-center gap-3 p-4">
                <Initial name={a.company} />
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-medium">{a.company}</p>
                  <p className="text-sm text-muted-foreground">{a.title}</p>
                </div>
                <span className="max-w-[45%] text-right text-[13px] text-muted-foreground">{a.note}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
