import { notFound } from "next/navigation";
import { PageHeader } from "@/components/common";
import { prisma } from "@/lib/db";
import { getInterviewPrep } from "@/lib/prep/interview";
import { buildQuestions, methodNote, questionPool } from "@/lib/practice/star";
import { previewOn } from "@/lib/preview";
import { getSettings, llmConfigured } from "@/lib/settings";
import type { MatchResult } from "@/lib/types";
import { Practice } from "./practice";

export const dynamic = "force-dynamic";

/** Interview practice for one job, using STAR. */
export default async function PracticePage({ params }: { params: Promise<{ id: string }> }) {
  if (!previewOn()) notFound();
  const { id } = await params;
  const job = await prisma.job.findUnique({ where: { id }, select: { id: true, title: true, companyName: true, matchJson: true } });
  if (!job) notFound();
  const [prep, settings] = await Promise.all([getInterviewPrep(job.companyName), getSettings()]);
  const matching = job.matchJson ? (JSON.parse(job.matchJson) as MatchResult).matching : [];
  const fields = settings.track.industries.length ? settings.track.industries : [settings.track.industry];
  const note = methodNote(job.companyName);
  return (
    <div className="space-y-2">
      <PageHeader
        back={{ href: `/jobs/${job.id}`, label: job.title }}
        title="Practice interview"
        description={<>{job.title} at {job.companyName}. {note.text} {note.source && <a className="text-primary underline" href={note.source.url} target="_blank" rel="noreferrer">{note.source.label}</a>}</>}
      />
      <Practice jobId={job.id} title={job.title} company={job.companyName} mix={buildQuestions({ likely: prep?.prep.likelyQuestions, matching, fields, title: job.title })} pool={questionPool(job.title, fields)} ai={llmConfigured() && !settings.budget.paused.practice} />
    </div>
  );
}
