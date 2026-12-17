import { handle, ok } from "@/lib/api";
import { pickCaseStudies } from "@/lib/portfolio/picks";
import { describeLlmError } from "@/lib/tailor/llm";

export const maxDuration = 120;

/** Rates every case study against this job with the rubric and picks the top 2 (paid: one Claude call). */
export const POST = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  try {
    const r = await pickCaseStudies(id);
    return ok({ message: `Picked ${r.picks.map((p) => p.title).join(" and ")}. About $${r.costUsd.toFixed(3)}.` });
  } catch (e) {
    throw new Error(describeLlmError(e));
  }
});
