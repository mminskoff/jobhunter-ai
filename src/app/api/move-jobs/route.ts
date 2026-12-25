import { NextResponse } from "next/server";
import { handle, ok } from "@/lib/api";
import { bringInJobs, tracked } from "@/lib/profiles/move-jobs";
import { currentProfileId, hostedMode } from "@/lib/profiles/registry";
import { JOBS_FILE_MAX } from "@/lib/move-jobs-limit";

export const dynamic = "force-dynamic";
const notHere = () => NextResponse.json({ error: "Not found." }, { status: 404 });

/** Mac app: one file with the jobs being tracked. */
export const GET = handle(async () => {
  if (hostedMode()) return notHere();
  return new Response(JSON.stringify(await tracked(await currentProfileId())), { headers: { "Content-Type": "application/json", "Content-Disposition": 'attachment; filename="sprung-back-jobs.json"', "Cache-Control": "no-store" } });
});

/** Hosted copy: bring that file into the profile that's open. */
export const POST = handle(async (req: Request) => {
  if (!hostedMode()) return notHere();
  const file = (await req.formData().catch(() => null))?.get("file");
  if (!(file instanceof File) || !file.size) throw new Error("Choose the jobs file from your Mac app.");
  if (file.size > JOBS_FILE_MAX) throw new Error("That file is over 20 MB, which is more than we can bring in.");
  return ok(await bringInJobs(await currentProfileId(), await file.text()));
});
