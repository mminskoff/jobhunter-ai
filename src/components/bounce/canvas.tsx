"use client";

import Link from "next/link";
import { ArrowLeft, Check, ChevronRight, CircleHelp, Minus, X } from "lucide-react";
import { ActionButton } from "@/components/client";
import { CompanyAvatar, ScoreBadge, money } from "@/components/common";
import { Button, buttonVariants } from "@/components/ui/button";
import { FOLLOWED_UP_NOTE } from "@/lib/apps/followups";
import { canvasTitle, type CanvasView, type Change, type JobCard, type JobFull, type TodayItem } from "@/lib/bounce/types";

const REMOTE: Record<string, string> = { remote: "Remote", hybrid: "Hybrid", onsite: "On-site" };
/** "Remote - US" already says remote, so it isn't said twice. */
const where = (j: JobCard) => [j.location, j.location?.toLowerCase().includes(j.remoteType) ? "" : REMOTE[j.remoteType], j.also].filter(Boolean).join(" · ") || "Location not listed";
const pay = (j: JobCard) => (j.salaryMin || j.salaryMax ? money(j.salaryMin, j.salaryMax, j.payPeriod, j.currency) : "Pay not listed");

interface Props {
  view: CanvasView;
  busy: boolean;
  onBack?: () => void;
  backLabel?: string;
  onClose: () => void;
  onJob: (id: string) => void;
  /** Sends a question to the chat. Uses AI. */
  onAsk: (question: string) => void;
  /** Something changed, so look it up again. */
  onChanged: () => void;
  /** Saves something, or shows a card first when it costs money. */
  onOffer: (change: Change) => void;
}

/** What Bounce looked up, shown next to the chat. Every card opens the job or does the next step. */
export function Canvas({ view, busy, onBack, backLabel, onClose, onJob, onAsk, onChanged, onOffer }: Props) {
  return (
    <section aria-label={`Canvas: ${canvasTitle(view)}`} data-testid="bounce-canvas" className="flex min-w-0 flex-1 flex-col bg-background">
      <header className="flex h-16 shrink-0 items-center gap-2 border-b px-4 lg:px-6">
        <Button variant="tertiary" size="sm" className="-ml-2 h-11 lg:hidden" onClick={onClose}><ArrowLeft /> Chat</Button>
        <h2 className="min-w-0 truncate">{canvasTitle(view)}</h2>
        <Button variant="ghost" size="icon" className="ml-auto hidden lg:inline-flex" aria-label="Close canvas" onClick={onClose}><X /></Button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl px-4 py-6 lg:px-8 lg:py-8">
          {onBack && <Button variant="tertiary" size="sm" className="mb-4 -ml-3" onClick={onBack}><ArrowLeft /> {backLabel}</Button>}
          {view.kind === "today" && (
            <ol className="space-y-3">{view.items.map((t, i) => <Today key={`${t.kind}-${t.jobId}-${i}`} item={t} n={i + 1} busy={busy} onJob={onJob} onAsk={onAsk} onChanged={onChanged} />)}</ol>
          )}
          {view.kind === "matches" && <ul className="space-y-3">{view.jobs.map((j) => <li key={j.id}><Match job={j} onOpen={() => onJob(j.id)} /></li>)}</ul>}
          {view.kind === "applications" && view.stages.map((s) => (
            <div key={s.stage} className="mb-6">
              <h3 className="mb-2 text-sm font-semibold">{s.stage} <span className="font-normal text-muted-foreground">{s.items.length}</span></h3>
              <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-card">
                {s.items.map((a) => (
                  <li key={a.jobId}>
                    <button type="button" onClick={() => onJob(a.jobId)} className="group flex w-full items-center gap-3 p-4 text-left outline-none hover:bg-accent/50 focus-visible:bg-accent">
                      <CompanyAvatar name={a.company} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px]/6 font-medium">{a.company}</span>
                        <span className="block text-sm text-muted-foreground">{a.title}</span>
                      </span>
                      <span className={`max-w-[40%] text-right text-[13px]/5 ${a.due ? "font-medium text-warning" : "text-muted-foreground"}`}>{a.note}</span>
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground group-hover:text-foreground" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {view.kind === "job" && <Job job={view.job} busy={busy} onAsk={onAsk} onOffer={onOffer} />}
        </div>
      </div>
    </section>
  );
}

/** One thing to do: the title opens the job, and the buttons do the next step. */
function Today({ item: t, n, busy, onJob, onAsk, onChanged }: { item: TodayItem; n: number; busy: boolean } & Pick<Props, "onJob" | "onAsk" | "onChanged">) {
  const id = t.jobId;
  return (
    <li className="flex items-start gap-4 rounded-2xl border bg-card p-4 shadow-card">
      <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-accent text-sm font-semibold text-accent-foreground">{n}</span>
      <div className="min-w-0 flex-1">
        <h3 className="text-[15px]/6 font-semibold">{t.title}</h3>
        <p className="text-sm text-muted-foreground">{t.note}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {t.kind === "followup" && <Button size="sm" disabled={busy} onClick={() => onAsk(`Help me write a short note. ${t.title} (${t.note}).`)}>Help me write it</Button>}
          {t.kind === "call" && <Button size="sm" disabled={busy} onClick={() => onAsk(`Help me get ready. ${t.title}, ${t.note}.`)}>Help me get ready</Button>}
          {t.kind === "followup" && t.status && <ActionButton url={`/api/applications/${id}`} body={{ status: t.status, note: FOLLOWED_UP_NOTE }} celebration="followup" label="I followed up" busyLabel="Saving…" onDone={onChanged} />}
          {t.kind === "ready" && id && <Link href={`/jobs/${id}`} className={buttonVariants({ size: "sm" })}>Go to the application</Link>}
          {t.kind === "match" && id && <Button size="sm" onClick={() => onJob(id)}>See how it fits</Button>}
          {t.kind !== "match" && id && <Button size="sm" variant="secondary" onClick={() => onJob(id)}>See the job</Button>}
        </div>
      </div>
    </li>
  );
}

function Match({ job: j, onOpen }: { job: JobCard; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="group flex w-full items-start gap-4 rounded-2xl border bg-card p-4 text-left shadow-card transition-colors outline-none hover:border-ring focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring">
      <CompanyAvatar name={j.company} />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px]/6 font-semibold">{j.title}</span>
        <span className="block text-sm text-muted-foreground">{j.company}</span>
        <span className="block text-sm text-muted-foreground">{where(j)} · {pay(j)}</span>
        {j.have.length > 0 && <span className="mt-2 block text-sm">On your resume: {j.have.slice(0, 3).join(", ")}</span>}
      </span>
      <ScoreBadge score={j.score} />
      <ChevronRight className="mt-1 size-4 shrink-0 text-muted-foreground group-hover:text-foreground" />
    </button>
  );
}

function Job({ job, busy, onAsk, onOffer }: { job: JobFull; busy: boolean } & Pick<Props, "onAsk" | "onOffer">) {
  const jobId = job.id;
  const fresh = !job.status || job.status === "Discovered";
  const before = fresh || ["Interested", "Resume Drafted", "Ready to Apply"].includes(job.status!);
  const talking = job.status === "Recruiter Screen" || job.status === "Interviewing";
  return (
    <div className="space-y-6">
      <div className="flex items-start gap-4">
        <CompanyAvatar name={job.company} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="font-medium">{job.company}</p>
          <p className="text-sm text-muted-foreground">{where(job)} · {pay(job)}</p>
          {job.status && job.status !== "Discovered" && <p className="text-sm text-muted-foreground">Stage: {job.status}</p>}
        </div>
        <ScoreBadge score={job.score} size="lg" />
      </div>
      <div className="flex flex-wrap gap-2">
        <Link href={`/jobs/${job.id}`} className={buttonVariants({ size: "sm" })}>Open the full job</Link>
        <Button size="sm" variant="secondary" disabled={busy} onClick={() => onAsk(talking ? `Help me get ready for my next call with ${job.company} about ${job.title}.` : `Is ${job.title} at ${job.company} a good fit for me?`)}>
          {talking ? "Help me get ready" : "Is it a good fit?"}
        </Button>
        <Link href={`/jobs/${jobId}/practice`} className={buttonVariants({ size: "sm", variant: "secondary" })}>Practice interview</Link>
        {fresh && <Button size="sm" variant="secondary" onClick={() => onOffer({ do: "stage", jobId, stage: "Interested" })}>Save job</Button>}
        {before && <Button size="sm" variant="secondary" onClick={() => onOffer({ do: "resume", jobId })}>Tailor my resume</Button>}
        {before && !fresh && <Button size="sm" variant="secondary" onClick={() => onOffer({ do: "stage", jobId, stage: "Applied" })}>I applied</Button>}
        {talking && <Button size="sm" variant="secondary" onClick={() => onOffer({ do: "prep", jobId })}>Research interviews</Button>}
      </div>
      <Points title="On your resume" items={job.have} icon={<Check className="mt-0.5 size-4 shrink-0 text-success" />} />
      <Points title="Not found on your resume" items={job.missing} icon={<CircleHelp className="mt-0.5 size-4 shrink-0 text-warning" />} />
      <Points title="The posting doesn't say" items={job.unknown} icon={<Minus className="mt-0.5 size-4 shrink-0 text-muted-foreground" />} />
    </div>
  );
}

function Points({ title, items, icon }: { title: string; items: string[]; icon: React.ReactNode }) {
  if (!items.length) return null;
  return (
    <div className="rounded-2xl border bg-card p-5 shadow-card">
      <h3 className="mb-3 text-[15px]/6 font-semibold">{title}</h3>
      <ul className="space-y-2 text-sm">{items.map((t) => <li key={t} className="flex gap-3">{icon}<span>{t}</span></li>)}</ul>
    </div>
  );
}
