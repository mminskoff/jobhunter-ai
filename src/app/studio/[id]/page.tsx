import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { versionBase } from "@/lib/orchestrator";
import type { JobAnalysis, TailorProposal } from "@/lib/types";
import { conceptLabel } from "@/lib/match/taxonomy";
import { ReviewClient } from "./review";

export const dynamic = "force-dynamic";

export default async function Review({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const v = await prisma.resumeVersion.findUnique({ where: { id }, include: { job: true, exports: { orderBy: { createdAt: "desc" } } } });
  if (!v) notFound();
  const proposal = JSON.parse(v.proposal) as TailorProposal;
  const analysis = JSON.parse(v.analysis) as JobAnalysis;
  const validation = JSON.parse(v.validation) as { problems: string[] };
  return (
    <div className="space-y-4">
      <Link href={`/jobs/${v.jobId}`} className="text-sm text-zinc-500">← {v.job.companyName} — {v.job.title}</Link>
      <div className="flex justify-between items-start gap-4">
        <div>
          <h1>Review tailored resume</h1>
          <p className="text-sm text-zinc-500">{v.job.companyName} · {v.job.title} · {proposal.method === "llm" ? `LLM (${proposal.model})` : "deterministic"} · {v.status}</p>
        </div>
      </div>
      <div className="card p-3 text-sm space-y-1">
        <div><span className="font-medium">Job emphasizes:</span> {analysis.keywords.slice(0, 10).map((k) => <span key={k.term} className={`pill mr-1 ${k.inProfile ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800"}`}>{conceptLabel(k.term)}</span>)}</div>
        {proposal.notes.map((n, i) => <p key={i} className="text-zinc-600 text-xs">• {n}</p>)}
      </div>
      <ReviewClient
        versionId={v.id}
        status={v.status}
        base={versionBase(v)}
        initialChanges={proposal.changes}
        problems={validation.problems ?? []}
        exports={v.exports.map((e) => ({ id: e.id, format: e.format, filename: e.filename, pageCount: e.pageCount, validation: JSON.parse(e.validation), createdAt: e.createdAt.toISOString() }))}
      />
    </div>
  );
}
