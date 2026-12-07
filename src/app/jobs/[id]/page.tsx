import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import { buttonVariants } from "@/components/ui/button";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { ScoreBadge, fmtDate, money } from "@/components/common";
import { familyLabel } from "@/lib/roles";
import { getSettings, llmConfigured } from "@/lib/settings";
import { CHECKLIST_LABELS, DEFAULT_CHECKLIST } from "@/lib/apps/tracker";
import { applicationUrl, approvedResumePdf } from "@/lib/apps/apply";
import type { MatchResult } from "@/lib/types";
import { ApplicationPanel, DescriptionEditor, TailorButton } from "./client";
import { ApplyFlow } from "./apply-flow";
import { localDate } from "@/lib/text";

export const dynamic = "force-dynamic";

export default async function JobDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const job = await prisma.job.findUnique({
    where: { id },
    include: { application: { include: { history: { orderBy: { at: "desc" } } } }, resumes: { orderBy: { createdAt: "desc" }, include: { exports: { orderBy: { createdAt: "desc" } } } }, company: true },
  });
  if (!job) notFound();
  const settings = await getSettings();
  const m = job.matchJson ? (JSON.parse(job.matchJson) as MatchResult) : null;
  const list = (s: string) => JSON.parse(s || "[]") as string[];
  const [resp, reqs, pref] = [list(job.responsibilities), list(job.requirements), list(job.preferred)];
  const checklist = { ...DEFAULT_CHECKLIST, ...JSON.parse(job.application?.checklist || "{}") };
  const approved = job.resumes.find((r) => r.status === "approved");
  const pdf = await approvedResumePdf(job.id);
  const formUrl = applicationUrl(job);
  return (
    <div className="max-w-7xl space-y-4">
      <Link href="/jobs" className="text-sm text-zinc-500">← Jobs</Link>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 data-testid="job-title">{job.title}</h1>
          <div className="text-sm text-zinc-600 mt-1">
            {job.companyName} · {job.location ?? "Location unknown"} · {job.remoteType} · {money(job.salaryMin, job.salaryMax, job.payPeriod, job.currency)}
          </div>
          <div className="text-xs text-zinc-500 mt-1">
            {familyLabel(job.roleFamily, settings.roles)} · level {job.seniority} · source {job.atsProvider}{job.providerJobId ? ` #${job.providerJobId}` : ""} · found {fmtDate(job.discoveredAt)}
            {job.lastVerifiedAt && <> · verified {fmtDate(job.lastVerifiedAt)}</>} · listing {job.listingStatus}
          </div>
        </div>
        <div className="flex items-start gap-3 shrink-0">
          {job.applyUrl && <a href={job.applyUrl} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "ghost", size: "sm" })}>View posting ↗</a>}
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
          {m && (
            <section className="rounded-xl border bg-card text-card-foreground shadow-sm p-4 space-y-3" aria-label="Match explanation">
              <div className="flex items-center gap-3"><ScoreBadge score={m.score} /><span className="font-medium">{m.priority} priority</span><span className="text-xs text-zinc-500">prioritization aid, not a prediction</span></div>
              <p className="text-sm text-zinc-700">{m.explanation}</p>
              <Table className="w-full text-sm">
                <TableBody>
                  {m.components.map((c) => (
                    <TableRow key={c.key}>
                      <TableCell className="align-top whitespace-normal w-40 font-medium">{c.label}<div className="text-xs text-zinc-400">weight {c.weight}</div></TableCell>
                      <TableCell className="align-top whitespace-normal w-16 tabular-nums">{c.score === null ? <span className="text-zinc-400">unknown</span> : c.score}</TableCell>
                      <TableCell className="align-top whitespace-normal text-zinc-600">{c.detail}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div><div className="font-medium text-emerald-800 mb-1">Matching (evidenced by verified facts)</div><ul className="list-disc pl-5 text-zinc-700">{m.matching.map((x) => <li key={x}>{x}</li>)}{!m.matching.length && <li className="text-zinc-400">—</li>}</ul></div>
                <div><div className="font-medium text-amber-800 mb-1">Missing or unverified</div><ul className="list-disc pl-5 text-zinc-700">{m.missing.map((x) => <li key={x}>{x}</li>)}{!m.missing.length && <li className="text-zinc-400">—</li>}</ul></div>
              </div>
            </section>
          )}
          {(resp.length > 0 || reqs.length > 0 || pref.length > 0) && (
            <section className="rounded-xl border bg-card text-card-foreground shadow-sm p-4 grid md:grid-cols-3 gap-4 text-sm">
              {[["Responsibilities", resp], ["Requirements", reqs], ["Preferred", pref]].map(([t, l]) => (
                <div key={t as string}><div className="font-medium mb-1">{t as string}</div><ul className="list-disc pl-5 space-y-1 text-zinc-700">{(l as string[]).slice(0, 12).map((x, i) => <li key={i}>{x}</li>)}{!(l as string[]).length && <li className="text-zinc-400">not detected</li>}</ul></div>
              ))}
            </section>
          )}
          <section className="rounded-xl border bg-card text-card-foreground shadow-sm p-4">
            <div className="flex justify-between items-center mb-2"><h2>Full description</h2><DescriptionEditor jobId={job.id} initial={job.description} /></div>
            {job.description ? <div className="text-sm whitespace-pre-wrap leading-6 text-zinc-800" data-testid="job-description">{job.description}</div> : <p className="text-sm text-red-700">No description was provided by the source. Paste it with “Edit description” to enable scoring and tailoring.</p>}
          </section>
        </div>
        <div className="space-y-4">
          <ApplicationPanel
            jobId={job.id}
            status={job.application?.status ?? "Discovered"}
            notes={job.application?.notes ?? ""}
            appliedAt={(job.application?.appliedAt ? localDate(job.application.appliedAt) : "")}
            history={(job.application?.history ?? []).map((h) => ({ id: h.id, from: h.fromStatus, to: h.toStatus, at: h.at.toISOString(), note: h.note }))}
          />
          <section className="rounded-xl border bg-card text-card-foreground shadow-sm p-4 space-y-2">
            <h2>Tailored resumes</h2>
            {job.resumes.length === 0 && <p className="text-sm text-zinc-500">None yet. Start with step 1 above.</p>}
            {job.resumes.map((r) => (
              <div key={r.id} className="text-sm border-t border-zinc-100 pt-2">
                <Link className="font-medium underline" href={`/studio/${r.id}`}>{r.status === "approved" ? "Approved" : "Draft"} · {r.method}</Link>
                <span className="text-xs text-zinc-500"> · {fmtDate(r.createdAt)}</span>
                {r.exports.slice(0, 2).map((e) => <div key={e.id}><a className="text-xs text-primary underline" href={`/api/exports/${e.id}`}>{e.filename}</a></div>)}
              </div>
            ))}
          </section>
        </div>
      </div>
    </div>
  );
}
