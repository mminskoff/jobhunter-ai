import { ArrowUpRight, MessagesSquare } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { ActionButton } from "@/components/client";
import { fmtDate } from "@/components/common";
import type { StoredPrep } from "@/lib/prep/interview";

const CONF: Record<string, string> = {
  high: "bg-success-soft text-success ring-success/20",
  medium: "bg-warning-soft text-warning ring-warning/20",
  low: "bg-muted text-muted-foreground ring-border",
};

function List({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div>
      <h3 className="mb-1.5 text-[13px] font-semibold">{title}</h3>
      <ul className="list-disc space-y-1 pl-5 text-sm text-foreground/85">
        {items.map((x, i) => <li key={i}>{x.startsWith("General: ") ? <><span className="text-muted-foreground">General · </span>{x.slice(9)}</> : x}</li>)}
      </ul>
    </div>
  );
}

/** Researched interview notes for this company: process, what they look for, likely questions, and real links. */
export function InterviewPrepCard({ jobId, company, prep, llm, paused, practice }: { jobId: string; company: string; prep: StoredPrep | null; llm: boolean; paused: boolean; practice: boolean }) {
  const cannot = !llm ? "Needs an API key (Settings → LLM)." : paused ? "Paused in Settings → API spend." : null;
  return (
    <section id="prep" className="scroll-mt-6 space-y-4 rounded-2xl border bg-card p-5 shadow-card" aria-label="Interview prep" data-testid="interview-prep">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="grid size-8 place-items-center rounded-lg bg-accent text-accent-foreground"><MessagesSquare className="size-4" /></span>
          <div>
            <h2>Interview prep · {company}</h2>
            <p className="text-xs text-muted-foreground">
              {prep ? <>Researched {fmtDate(prep.updatedAt)} from {prep.sources.length} web sources · about ${prep.costUsd.toFixed(2)}</> : "How they interview, what they look for, and links worth reading. Researched on the web when you ask."}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
        {practice && <Link href={`/jobs/${jobId}/practice`} className={buttonVariants({ size: "sm" })}>Practice interview</Link>}
        {cannot ? <span className="text-xs text-muted-foreground">{cannot}</span> : (
          <ActionButton url={`/api/jobs/${jobId}/prep`} label={prep ? "Refresh research" : "Research interview prep (about $0.30–0.50)"} busyLabel="Researching… (about a minute)" variant={prep ? "tertiary" : "secondary"} testId="research-prep" />
        )}
        </div>
      </div>
      {prep && (
        <>
          <div className="flex items-start gap-2">
            <span className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-medium capitalize ring-1 ring-inset ${CONF[prep.prep.confidence]}`}>{prep.prep.confidence} confidence</span>
            <p className="text-sm text-foreground/85">{prep.prep.summary}</p>
          </div>
          {prep.prep.process.length > 0 && (
            <div>
              <h3 className="mb-2 text-[13px] font-semibold">Interview process</h3>
              <ol className="space-y-2">
                {prep.prep.process.map((p, i) => (
                  <li key={i} className="flex gap-3 text-sm">
                    <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-accent text-[11px] font-semibold text-accent-foreground">{i + 1}</span>
                    <div><span className="font-medium">{p.stage}</span><span className="text-muted-foreground"> · {p.detail}</span></div>
                  </li>
                ))}
              </ol>
            </div>
          )}
          <div className="grid gap-4 md:grid-cols-2">
            <List title="What they look for" items={prep.prep.whatTheyLookFor} />
            <List title="Questions candidates report" items={prep.prep.likelyQuestions} />
            <List title="Portfolio and presentation tips" items={prep.prep.portfolioTips} />
            <List title="From candidate reports" items={prep.prep.candidateReports} />
          </div>
          {prep.links.length > 0 && (
            <div>
              <h3 className="mb-1.5 text-[13px] font-semibold">Worth reading</h3>
              <ul className="space-y-1 text-sm">
                {prep.links.map((l) => (
                  <li key={l.url}><a href={l.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">{l.title || l.url}<ArrowUpRight className="size-3" /></a> <span className="text-xs text-muted-foreground">{new URL(l.url).hostname.replace(/^www\./, "")}</span></li>
                ))}
              </ul>
            </div>
          )}
          {prep.prep.caveat && <p className="text-xs text-muted-foreground">Note: {prep.prep.caveat}</p>}
        </>
      )}
    </section>
  );
}
