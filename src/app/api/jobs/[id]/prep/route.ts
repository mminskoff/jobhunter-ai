import { handle, ok } from "@/lib/api";
import { prisma } from "@/lib/db";
import { researchInterviewPrep } from "@/lib/prep/interview";
import { describeLlmError } from "@/lib/tailor/llm";

export const maxDuration = 300;

/** Researches interview prep for this job's company (paid: web search + Claude). */
export const POST = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const job = await prisma.job.findUnique({ where: { id }, select: { companyName: true, title: true } });
  if (!job) throw new Error("Job not found.");
  try {
    const r = await researchInterviewPrep(job.companyName, job.title, id);
    return ok({ message: `Done. ${r.sources.length} sources, about $${r.costUsd.toFixed(2)}.` });
  } catch (e) {
    throw new Error(describeLlmError(e));
  }
});
