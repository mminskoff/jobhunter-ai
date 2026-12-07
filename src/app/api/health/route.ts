import { prisma } from "@/lib/db";
import { handle, ok } from "@/lib/api";
import { llmConfigured } from "@/lib/settings";

export const GET = handle(async () => {
  const [companies, jobs] = await Promise.all([prisma.company.count(), prisma.job.count()]);
  return ok({ ok: true, companies, jobs, llm: llmConfigured() });
});
