import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { ActionButton } from "@/components/client";
import { ChecklistItems, MarkAppliedButton, TailorButton } from "./client";
import { ArrowUpRight, Check } from "lucide-react";

const STEPS = ["Tailor resume", "Review & approve", "Export", "Apply"] as const;
const APPLIED = new Set(["Applied", "Recruiter Screen", "Interviewing", "Offer", "Rejected", "Withdrawn"]);

/**
 * The job page's one guided path: shows where this application stands and the single next action.
 * Everything here is a step you take; Sprung Back never submits anything.
 */
export function ApplyFlow(p: {
  jobId: string;
  llm: boolean;
  canTailor: boolean;
  status: string;
  appliedOn: string | null;
  draftId: string | null;
  approvedId: string | null;
  pdf: { id: string; filename: string } | null;
  applicationUrl: string | null;
  checklist: Record<string, boolean>;
  checklistLabels: Record<string, string>;
}) {
  const applied = APPLIED.has(p.status);
  const step = applied ? 5 : !p.draftId ? 1 : !p.approvedId ? 2 : !p.pdf ? 3 : 4;
  const beforeSubmit = ["portfolioLinkReady", "coverLetterIfRequired", "workAuthorizationAnswered", "salaryExpectationDecided"];

  return (
    <section className="rounded-2xl border bg-card text-card-foreground shadow-card" aria-label="Apply" data-testid="apply-flow">
      <ol className="flex flex-wrap border-b bg-muted text-[13px]/5" aria-label="Steps">
        {STEPS.map((label, i) => {
          const n = i + 1;
          const state = n < step ? "done" : n === step ? "current" : "todo";
          return (
            <li key={label} aria-current={state === "current" ? "step" : undefined}
              className={`relative flex min-w-36 flex-1 items-center gap-2.5 px-5 py-3.5 ${state === "current" ? "font-semibold text-foreground after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-primary" : state === "done" ? "font-medium text-success" : "text-muted-foreground"}`}>
              <span className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold ${state === "current" ? "bg-primary text-primary-foreground shadow-sm shadow-primary/30" : state === "done" ? "bg-success text-primary-foreground" : "border bg-card"}`}>
                {state === "done" ? <Check className="size-3.5" strokeWidth={3} /> : n}
              </span>
              {label}
            </li>
          );
        })}
      </ol>

      <div className="space-y-3 p-6" data-testid="next-step">
        {step === 1 && (
          <Step title="Make a version of your resume for this job" text="Your original resume is never changed. Every claim is checked against it.">
            <TailorButton jobId={p.jobId} llm={p.llm} disabled={!p.canTailor} />
          </Step>
        )}

        {step === 2 && p.draftId && (
          <Step title="Review the changes and approve" text="Accept or reject each change, check the Pages tab, then press Approve.">
            <Link href={`/studio/${p.draftId}`} className={buttonVariants()} data-testid="review-draft">Review draft</Link>
          </Step>
        )}

        {step === 3 && p.approvedId && (
          <Step title="Export your resume" text="Creates the PDF and Word files and re-checks every fact in them.">
            <ActionButton url={`/api/versions/${p.approvedId}/export`} label="Export PDF + Word" busyLabel="Exporting…" variant="default" testId="export-here" />
          </Step>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <div>
              <h3 className="text-base font-semibold">Apply on the company&apos;s site</h3>
              <p className="text-sm text-muted-foreground">You submit. Sprung Back fills the basics and never presses Submit.</p>
            </div>
            <ol className="space-y-3 text-sm">
              <li className="flex gap-3">
                <Num n={1} />
                <div className="space-y-1">
                  {p.applicationUrl ? (
                    <a href={p.applicationUrl} target="_blank" rel="noreferrer" className={buttonVariants()} data-testid="open-application">Open application <ArrowUpRight /></a>
                  ) : (
                    <p className="text-warning">No application link is saved for this job. Apply from the company&apos;s careers page.</p>
                  )}
                </div>
              </li>
              <li className="flex gap-3">
                <Num n={2} />
                <div>
                  On that page, click the <b>Sprung Back ✓</b> button in Chrome&apos;s toolbar. It fills your name, email, phone and links, and attaches{" "}
                  {p.pdf ? <a className="text-primary underline" href={`/api/exports/${p.pdf.id}`}>{p.pdf.filename}</a> : "your resume"}.
                  <div className="text-xs text-muted-foreground">No button yet? <Link className="underline" href="/settings#fill-button">Set it up once (about a minute)</Link>. You can also upload the PDF yourself.</div>
                </div>
              </li>
              <li className="flex gap-3">
                <Num n={3} />
                <div className="space-y-1">
                  Answer the remaining questions, then press <b>Submit</b> on the site. Asked for a cover letter? <a href="#cover-letter" className="text-primary underline">Draft one below</a>.
                  <ChecklistItems jobId={p.jobId} keys={beforeSubmit} checklist={p.checklist} labels={p.checklistLabels} />
                </div>
              </li>
              <li className="flex gap-3">
                <Num n={4} />
                <div className="space-y-1">
                  <MarkAppliedButton jobId={p.jobId} />
                  <div className="text-xs text-muted-foreground">Or use “I submitted it” in the Sprung Back panel on the application page.</div>
                </div>
              </li>
            </ol>
          </div>
        )}

        {step === 5 && (
          <Step title={p.status === "Applied" ? `Applied${p.appliedOn ? ` on ${p.appliedOn}` : ""}` : p.status}
            text="Update the status in Tracking as you hear back: recruiter screen, interviews, offer.">
            {null}
          </Step>
        )}
      </div>
    </section>
  );
}

function Step({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h3 className="text-base font-semibold">{title}</h3>
        <p className="text-sm text-muted-foreground">{text}</p>
      </div>
      {children}
    </div>
  );
}

const Num = ({ n }: { n: number }) => (
  <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-secondary text-xs font-semibold text-foreground">{n}</span>
);
