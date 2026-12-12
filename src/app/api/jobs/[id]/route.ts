import { prisma } from "@/lib/db";
import { handle, ok } from "@/lib/api";
import { extractSections, parseSalary } from "@/lib/text";
import { rescoreJob } from "@/lib/jobs/store";
import { updateCompanyFunding } from "@/lib/companies/funding";

/** Edit a job's description / basics (e.g. paste a missing description). */
export const PATCH = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const b = (await req.json()) as { description?: string; location?: string; remoteType?: string; salaryMin?: number | null; salaryMax?: number | null; title?: string };
  const data: Record<string, unknown> = {};
  if (b.title) data.title = b.title;
  if (b.description !== undefined) {
    data.description = b.description;
    const s = extractSections(b.description);
    data.responsibilities = JSON.stringify(s.responsibilities);
    data.requirements = JSON.stringify(s.requirements);
    data.preferred = JSON.stringify(s.preferred);
    const job = await prisma.job.findUnique({ where: { id } });
    if (job && job.salaryMax == null) {
      const sal = parseSalary(b.description);
      if (sal.max) Object.assign(data, { salaryMin: sal.min, salaryMax: sal.max, currency: sal.currency, payPeriod: sal.period });
    }
  }
  if (b.location !== undefined) data.location = b.location;
  if (b.remoteType) data.remoteType = b.remoteType;
  if (b.salaryMin !== undefined) data.salaryMin = b.salaryMin;
  if (b.salaryMax !== undefined) data.salaryMax = b.salaryMax;
  const updated = await prisma.job.update({ where: { id }, data });
  await rescoreJob(id);
  if (b.description !== undefined) await updateCompanyFunding(updated.companyName);
  return ok({ ok: true });
});
