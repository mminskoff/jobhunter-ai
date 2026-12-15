import { handle, ok } from "@/lib/api";
import { ensureApplication, setStatus, updateApplication } from "@/lib/apps/tracker";
import type { ApplicationStatus } from "@/lib/types";

export const POST = handle(async (req: Request, { params }: { params: Promise<{ jobId: string }> }) => {
  const { jobId } = await params;
  const b = (await req.json()) as { status?: ApplicationStatus; note?: string; notes?: string; interviewQuestions?: string; interviewNotes?: string; appliedAt?: string | null; checklist?: Record<string, boolean> };
  await ensureApplication(jobId);
  if (b.status) await setStatus(jobId, b.status, b.note);
  const app = await updateApplication(jobId, { notes: b.notes, interviewQuestions: b.interviewQuestions, interviewNotes: b.interviewNotes, appliedAt: b.appliedAt, checklist: b.checklist });
  return ok(app);
});
