import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import { buttonVariants } from "@/components/ui/button";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { CompanyAvatar, FollowUpChip, ScoreBadge, appliedLabel, fmtDate, money } from "@/components/common";
import { followUpFlagMap } from "@/lib/apps/flags";
import { ArrowUpRight, Building2, CalendarDays, DollarSign, MapPin } from "lucide-react";
import { familyLabel } from "@/lib/roles";
import { getSettings, llmConfigured } from "@/lib/settings";
import { CHECKLIST_LABELS, DEFAULT_CHECKLIST } from "@/lib/apps/tracker";
import { applicationUrl, approvedResumePdf } from "@/lib/apps/apply";
import type { MatchResult } from "@/lib/types";
import { ApplicationPanel, DescriptionEditor, InterviewNotesCard, TailorButton } from "./client";
import { ApplyFlow } from "./apply-flow";
import { previewOn } from "@/lib/preview";
import { InterviewPrepCard } from "./interview-prep";
import { EmailThread } from "@/components/email-thread";
import { getInterviewPrep } from "@/lib/prep/interview";
import { CoverLetterCard } from "./cover-letter";
import { getCoverLetter } from "@/lib/coverletter";
import { localDate } from "@/lib/text";
import { ReferralCard } from "./referrals";
import { contactsByCompany, referralMessage, referralPitch } from "@/lib/companies/connections";
import { hostedMode, isDefault } from "@/lib/profiles/registry";
import { FundingBadge } from "@/components/signals";
import { CasePicksCard } from "./case-picks";
import { getCasePicks } from "@/lib/portfolio/picks";
import { getAbout } from "@/lib/profile/about";

export const dynamic = "force-dynamic";

export default async function JobDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const job = await prisma.job.findUnique({
    where: { id },
    include: { emails: { orderBy: { sentAt: "desc" } }, application: { include: { history: { orderBy: { at: "desc" } } } }, resumes: { orderBy: { createdAt: "desc" }, include: { exports: { orderBy: { createdAt: "desc" } } } }, company: true },
  });
  if (!job) notFound();
  const settings = await getSettings();
  const m = job.matchJson ? (JSON.parse(job.matchJson) as MatchResult) : null;
  const list = (s: string) => JSON.parse(s || "[]") as string[];
  const [resp, reqs, pref] = [list(job.responsibilities), list(job.requirements), list(job.preferred)];
  const checklist = { ...DEFAULT_CHECKLIST, ...JSON.parse(job.application?.checklist || "{}") };
  const approved = job.resumes.find((r) => r.status === "approved");
  const pdf = await approvedResumePdf(job.id);
  const [casePicks, caseCount, flags] = await Promise.all([getCasePicks(job.id), prisma.caseStudy.count({ where: { active: true } }), followUpFlagMap()]);
  const flag = flags.get(job.id);
  const formUrl = applicationUrl(job);
  const [prep, letter, contactMap, owner, funding, about] = await Promise.all([getInterviewPrep(job.companyName), getCoverLetter(job.id), contactsByCompany([job.companyName]), isDefault(), prisma.companyFunding.findUnique({ where: { companyName: job.companyName } }), getAbout()]);
  const contacts = contactMap.get(job.companyName) ?? [];
  const pitch = referralPitch(job.roleFamily, owner && !hostedMode() && process.env.JOBHUNTER_PRACTICE !== "1");
  const drafts = Object.fromEntries(contacts.map((c) => [c.id, referralMessage(c, { title: job.title, companyName: job.companyName, url: job.sourceUrl ?? job.applyUrl }, pitch)]));
  return (
    <div className="max-w-7xl space-y-5">
      <Link href="/jobs" className="inline-flex items-center gap-1 text-[13px]/5 text-muted-foreground hover:text-foreground">← Jobs</Link>
      <div className="flex flex-col items-start justify-between gap-4 md:flex-row">
        <div className="flex min-w-0 items-start gap-4">
          <CompanyAvatar name={job.companyName} size="lg" />
          <div className="min-w-0 space-y-2">
            <h1 data-testid="job-title" className="leading-9">{job.title}</h1>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]/5 text-muted-foreground">
              <span className="inline-flex items-center gap-1.5 font-medium text-foreground"><Building2 className="size-3.5" />{job.companyName}</span>
              <span className="inline-flex items-center gap-1.5"><MapPin className="size-3.5" />{job.location ?? "Location unknown"} · <span className="capitalize">{job.remoteType}</span></span>
              <span className="inline-flex items-center gap-1.5"><DollarSign className="size-3.5" />{money(job.salaryMin, job.salaryMax, job.payPeriod, job.currency)}</span>
              <span className="inline-flex items-center gap-1.5"><CalendarDays className="size-3.5" />Found {fmtDate(job.discoveredAt)}</span>
              {funding && <FundingBadge f={funding} />}
            </div>
            {(job.application?.appliedAt || flag) && (
              <div className="flex flex-wrap items-center gap-2 text-[13px]/5">
                {job.application?.appliedAt && <span className="font-medium text-success">{appliedLabel(job.application.appliedAt)}</span>}
                {flag && <FollowUpChip kind={flag.kind} quietDays={flag.quietDays} />}
              </div>
            )}
            <div className="text-xs text-muted-foreground">
              {familyLabel(job.roleFamily, settings.roles)} · level {job.seniority} · source {job.atsProvider}{job.providerJobId ? ` #${job.providerJobId}` : ""}
              {job.lastVerifiedAt && <> · verified {fmtDate(job.lastVerifiedAt)}</>} · listing {job.listingStatus}
            </div>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {job.applyUrl && <a href={job.applyUrl} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "tertiary", size: "sm" })}>View posting <ArrowUpRight /></a>}
          {job.resumes.length > 0 && <TailorButton jobId={job.id} llm={llmConfigured()} disabled={job.description.length < 80} again />}
        </div>
      </div>

      <ApplyFlow
        jobId={job.id}
        llm={llmConfigured()}
        canTailor={job.description.length >= 80}
        status={job.application?.status ?? "Discovered"}
        appliedOn={job.application?.appliedAt ? fmtDate(job.application.appliedAt) : null}
        draftId={job.resumes[0]?.id ?? null}
        approvedId={approved?.id ?? null}
        pdf={pdf ? { id: pdf.id, filename: pdf.filename } : null}
        applicationUrl={formUrl}
        checklist={checklist}
        checklistLabels={CHECKLIST_LABELS}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 space-y-4">
          {(settings.track.kind !== "general" || caseCount > 0) && <CasePicksCard
            key={`cases-${casePicks?.updatedAt.toISOString() ?? "none"}`}
            jobId={job.id}
            picks={casePicks ? { ...casePicks, updatedAt: casePicks.updatedAt.toISOString() } : null}
            caseCount={caseCount}
            sent={JSON.parse(job.application?.caseStudiesSent || "[]") as string[]}
            llm={llmConfigured()}
            paused={settings.budget.paused.casePicks}
            hasDescription={job.description.length >= 80}
          />}
          <EmailThread emails={job.emails} />
          <InterviewNotesCard key={`notes-${job.application?.updatedAt.toISOString() ?? "none"}`} jobId={job.id} questions={job.application?.interviewQuestions ?? ""} notes={job.application?.interviewNotes ?? ""} />
          <InterviewPrepCard jobId={job.id} company={job.companyName} prep={prep} llm={llmConfigured()} paused={settings.budget.paused.interviewPrep} practice={previewOn()} />
          <CoverLetterCard key={`letter-${letter?.updatedAt.toISOString() ?? "none"}`} jobId={job.id} letter={letter ? { ...letter, updatedAt: letter.updatedAt.toISOString() } : null} llm={llmConfigured()} paused={settings.budget.paused.coverLetter} hasGeneral={Boolean(about.letter.trim())} />
          {m && (
            <section className="rounded-2xl border bg-card text-card-foreground shadow-card p-5 space-y-4" aria-label="Match explanation">
              <div className="flex items-center gap-3"><ScoreBadge score={m.score} size="lg" /><div><h2>{m.priority} priority match</h2><div className="text-xs text-muted-foreground">A prioritization aid, not a prediction</div></div></div>
              <p className="text-sm text-foreground">{m.explanation}</p>
              <Table className="w-full text-sm">
                <TableBody>
                  {m.components.map((c) => (
                    <TableRow key={c.key}>
                      <TableCell className="align-top whitespace-normal w-40 font-medium">{c.label}<div className="text-xs text-muted-foreground">weight {c.weight}</div></TableCell>
                      <TableCell className="align-top whitespace-normal w-16 tabular-nums">{c.score === null ? <span className="text-muted-foreground">unknown</span> : c.score}</TableCell>
                      <TableCell className="align-top whitespace-normal text-muted-foreground">{c.detail}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div><div className="mb-1.5 text-[13px]/5 font-semibold text-success">Matching · evidenced by your resume</div><ul className="list-disc pl-5 text-foreground">{m.matching.map((x) => <li key={x}>{x}</li>)}{!m.matching.length && <li className="text-muted-foreground">—</li>}</ul></div>
                <div><div className="mb-1.5 text-[13px]/5 font-semibold text-warning">Missing or unverified</div><ul className="list-disc pl-5 text-foreground">{m.missing.map((x) => <li key={x}>{x}</li>)}{!m.missing.length && <li className="text-muted-foreground">—</li>}</ul></div>
              </div>
            </section>
          )}
          {(resp.length > 0 || reqs.length > 0 || pref.length > 0) && (
            <section className="rounded-2xl border bg-card text-card-foreground shadow-card p-5 grid md:grid-cols-3 gap-5 text-sm">
              {[["Responsibilities", resp], ["Requirements", reqs], ["Preferred", pref]].map(([t, l]) => (
                <div key={t as string}><h2 className="mb-2">{t as string}</h2><ul className="list-disc pl-5 space-y-1 text-foreground">{(l as string[]).slice(0, 12).map((x, i) => <li key={i}>{x}</li>)}{!(l as string[]).length && <li className="text-muted-foreground">not detected</li>}</ul></div>
              ))}
            </section>
          )}
          <section className="rounded-2xl border bg-card text-card-foreground shadow-card p-5">
            <div className="flex justify-between items-center mb-3"><h2>Full description</h2><DescriptionEditor jobId={job.id} initial={job.description} /></div>
            {job.description ? <div className="text-sm whitespace-pre-wrap leading-6 text-foreground" data-testid="job-description">{job.description}</div> : <p className="text-sm text-danger">No description was provided by the source. Paste it with “Edit description” to enable scoring and tailoring.</p>}
          </section>
        </div>
        <div className="space-y-4">
          <ReferralCard company={job.companyName} contacts={contacts} drafts={drafts} />
          <ApplicationPanel
            jobId={job.id}
            status={job.application?.status ?? "Discovered"}
            flagged={job.application?.flagged ?? false}
            followUpDue={flag?.kind === "due"}
            notes={job.application?.notes ?? ""}
            appliedAt={(job.application?.appliedAt ? localDate(job.application.appliedAt) : "")}
            history={(job.application?.history ?? []).map((h) => ({ id: h.id, from: h.fromStatus, to: h.toStatus, at: h.at.toISOString(), note: h.note }))}
          />
          <section className="rounded-2xl border bg-card text-card-foreground shadow-card p-5 space-y-2">
            <h2>Tailored resumes</h2>
            {job.resumes.length === 0 && <p className="text-sm text-muted-foreground">None yet. Start with step 1 above.</p>}
            {job.resumes.map((r) => (
              <div key={r.id} className="text-sm border-t border-border pt-2">
                <Link className="font-medium underline" href={`/studio/${r.id}`}>{r.status === "approved" ? "Approved" : "Draft"} · {r.method}</Link>
                <span className="text-xs text-muted-foreground"> · {fmtDate(r.createdAt)}</span>
                {r.exports.slice(0, 2).map((e) => <div key={e.id}><a className="text-xs break-all text-primary underline" href={`/api/exports/${e.id}`}>{e.filename}</a></div>)}
              </div>
            ))}
          </section>
        </div>
      </div>
    </div>
  );
}
