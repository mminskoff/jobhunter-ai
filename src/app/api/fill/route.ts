import { handle, ok } from "@/lib/api";
import { fillDataForUrl, logFill } from "@/lib/apps/apply";

// Used by the JobHunter Fill extension (extension/background.js), which calls it from your own Chrome.
export const GET = handle(async (req: Request) => {
  const u = new URL(req.url);
  const page = u.searchParams.get("url");
  if (!page) throw new Error("Missing ?url= of the application page.");
  return ok(await fillDataForUrl(page, u.origin));
});

export const POST = handle(async (req: Request) => {
  const b = (await req.json()) as { jobId?: string; report?: { filled: { field: string; label: string }[]; resumeAttached: string | null; needsYou: string[] } };
  if (!b.jobId || !b.report) throw new Error("jobId and report are required.");
  await logFill(b.jobId, b.report);
  return ok({ logged: true });
});
