import { prisma } from "@/lib/db";
import { handle, ok } from "@/lib/api";
import { manualToNormalized } from "@/lib/scout/manual";
import { upsertJob } from "@/lib/jobs/store";
import { updateCompanyFunding } from "@/lib/companies/funding";
import { ensureApplication } from "@/lib/apps/tracker";
import type { NormalizedJob } from "@/lib/types";

/** Create a job from manual entry (or from an extracted ATS draft). */
export const POST = handle(async (req: Request) => {
  const body = (await req.json()) as Partial<NormalizedJob> & { companyName: string; title: string; description: string };
  if (!body.companyName?.trim() || !body.title?.trim()) throw new Error("Company and title are required.");
  if (!body.description || body.description.trim().length < 80) throw new Error("Paste the full job description (at least a few sentences) so it can be scored and tailored.");
  const base = manualToNormalized({
    companyName: body.companyName, title: body.title, description: body.description, sourceUrl: body.sourceUrl ?? undefined,
    location: body.location ?? undefined, remoteType: body.remoteType, salaryMin: body.salaryMin, salaryMax: body.salaryMax,
  });
  // Keep ATS identity when the draft came from a public ATS API, so later feed refreshes dedupe against it.
  const job: NormalizedJob = body.atsProvider && body.atsProvider !== "manual" && body.providerJobId ? { ...base, atsProvider: body.atsProvider, providerJobId: body.providerJobId } : base;
  const company = await prisma.company.findFirst({ where: { name: job.companyName } });
  const r = await upsertJob(job, company?.id, { manual: true });
  await ensureApplication(r.id);
  await updateCompanyFunding(job.companyName);
  return ok({ ...r, message: r.created ? "Job saved." : "This job already existed — it was updated instead of duplicated." }, r.created ? 201 : 200);
});
