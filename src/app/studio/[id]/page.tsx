import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { versionBase } from "@/lib/orchestrator";
import type { JobAnalysis, TailorProposal } from "@/lib/types";
import { conceptLabel } from "@/lib/match/taxonomy";
import fs from "node:fs";
import { ReviewClient } from "./review";
import { extractPdfText } from "@/lib/export/verify";
import { llmConfigured } from "@/lib/settings";

const arr = (x: unknown): string[] => {
  if (Array.isArray(x)) return x as string[];
  try {
    const a = JSON.parse(String(x));
    return Array.isArray(a) ? a : [];
  } catch {
    return [];
  }
};

/** Text of this version's latest PDF export, as a parser would read it. */
async function parsedPdf(exports: { format: string; path: string; createdAt: Date }[]) {
  const pdf = exports.find((e) => e.format === "pdf" && fs.existsSync(e.path));
  if (!pdf) return null;
  try {
    return { text: await extractPdfText(fs.readFileSync(pdf.path)), at: pdf.createdAt.toISOString() };
  } catch {
    return null;
  }
}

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
      <Card className="block gap-0 py-0 p-3 text-sm space-y-1">
        <div><span className="font-medium">Job emphasizes:</span> {analysis.keywords.slice(0, 10).map((k) => <Badge variant="outline" key={k.term} className={`border-transparent mr-1 ${k.inProfile ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800"}`}>{conceptLabel(k.term)}</Badge>)}</div>
        {proposal.notes.map((n, i) => <p key={i} className="text-zinc-600 text-xs">• {n}</p>)}
      </Card>
      <ReviewClient
        versionId={v.id}
        status={v.status}
        base={versionBase(v)}
        initialChanges={proposal.changes}
        problems={validation.problems ?? []}
        screening={{
          postingText: [v.job.title, v.job.description, ...arr(v.job.requirements), ...arr(v.job.preferred)].join("\n"),
          requirementsText: arr(v.job.requirements).join("\n"),
          keywords: analysis.keywords,
          parsed: await parsedPdf(v.exports),
          judgeOn: llmConfigured(),
        }}
        exports={v.exports.map((e) => ({ id: e.id, format: e.format, filename: e.filename, pageCount: e.pageCount, validation: JSON.parse(e.validation), createdAt: e.createdAt.toISOString() }))}
      />
    </div>
  );
}
