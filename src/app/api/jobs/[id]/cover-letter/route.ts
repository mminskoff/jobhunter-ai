import { handle, ok } from "@/lib/api";
import { copyGeneralLetter, draftCoverLetter, letterProblems, saveCoverLetterEdit } from "@/lib/coverletter";

export const maxDuration = 120;

/** Drafts (or redrafts) the cover letter for this job. { from: "general" } starts from your own general letter instead. */
export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const { from } = (await req.json().catch(() => ({}))) as { from?: string };
  if (from === "general") {
    const { blanks } = await copyGeneralLetter(id);
    return ok({ message: blanks.length ? "Copied your general letter. A few blanks are left to fill in." : "Copied your general letter." });
  }
  const l = await draftCoverLetter(id);
  const problems = letterProblems(l);
  return ok({ message: l.note ?? (problems.length ? `Drafted. ${problems.length} claim${problems.length === 1 ? "" : "s"} to fix before you use it.` : "Drafted. Every claim traces to your resume, your bio or the job posting.") });
});

/** Saves your own edits to the letter. */
export const PUT = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const { text } = (await req.json()) as { text?: string };
  if (typeof text !== "string" || !text.trim()) throw new Error("The letter can't be empty.");
  await saveCoverLetterEdit(id, text);
  return ok({ saved: true });
});
