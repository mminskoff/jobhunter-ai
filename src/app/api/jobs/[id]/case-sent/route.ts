import { handle, ok } from "@/lib/api";
import { setCasesSent } from "@/lib/portfolio/picks";

/** Saves which case studies went out with this application, so results can be learned from later. */
export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const { slugs } = (await req.json().catch(() => ({}))) as { slugs?: unknown };
  if (!Array.isArray(slugs) || !slugs.every((s) => typeof s === "string")) throw new Error("slugs must be a list of case-study slugs.");
  return ok({ sent: await setCasesSent(id, slugs) });
});
