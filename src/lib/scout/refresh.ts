/* Job Scout — refresh a company's feed, record verification status honestly. */
import { workdayJobPath } from "./careers";
import { prisma } from "../db";
import { fetchBoard } from "./connectors";
import { dedupeBatch, upsertJob } from "../jobs/store";
import { updateCompanyFunding } from "../companies/funding";
import { getSettings } from "../settings";
import { feedOptions, jobNoun } from "../profiles/track";

export interface RefreshSummary {
  company: string;
  status: string;
  message: string;
  total?: number;
  stored?: number;
  created?: number;
  closed?: number;
}

const SUPPORTED = new Set(["greenhouse", "lever", "ashby", "workday", "eightfold", "apple"]);

export async function refreshCompany(companyId: string): Promise<RefreshSummary> {
  const c = await prisma.company.findUnique({ where: { id: companyId } });
  if (!c) return { company: "?", status: "error", message: "Company not found" };
  const attempted = new Date();

  if (!SUPPORTED.has(c.atsProvider) || !c.atsBoardId) {
    const msg = !SUPPORTED.has(c.atsProvider)
      ? `No supported public feed (ATS: ${c.atsProvider}). Check ${c.careersUrl ?? "the careers page"} manually or add jobs by URL.`
      : "No ATS board ID configured.";
    await prisma.company.update({ where: { id: c.id }, data: { lastAttemptedAt: attempted, verificationStatus: "unsupported", errorDetails: msg } });
    return { company: c.name, status: "unsupported", message: msg };
  }

  const settings = await getSettings();
  // Jobs already saved with a description don't need their detail pages fetched again.
  const saved = await prisma.job.findMany({
    where: { companyId: c.id, atsProvider: c.atsProvider, providerJobId: { not: null }, description: { not: "" } },
    select: { providerJobId: true, sourceUrl: true },
  });
  const known = new Map<string, string>();
  for (const j of saved) {
    known.set(j.providerJobId!, j.providerJobId!);
    const path = c.atsProvider === "workday" && j.sourceUrl ? workdayJobPath(j.sourceUrl) : "";
    if (path) known.set(path, j.providerJobId!);
  }
  const out = await fetchBoard(c.atsProvider, c.atsBoardId, c.name, { ...feedOptions(settings), known });
  const noun = jobNoun(settings);
  if (out.kind !== "ok") {
    // Failures never imply "no jobs" — keep existing jobs untouched.
    await prisma.company.update({
      where: { id: c.id },
      data: { lastAttemptedAt: attempted, verificationStatus: out.kind, errorDetails: out.message },
    });
    return { company: c.name, status: out.kind, message: out.message };
  }

  const jobs = dedupeBatch(out.jobs);
  let created = 0;
  const seen = new Set<string>();
  for (const j of jobs) {
    const r = await upsertJob(j, c.id);
    if (r.id) seen.add(r.id);
    if (r.created) created++;
  }
  // Jobs from this feed that disappeared are marked closed (not deleted).
  const stale = await prisma.job.updateMany({
    where: { companyId: c.id, atsProvider: c.atsProvider, isManual: false, id: { notIn: [...seen] }, listingStatus: "open" },
    data: { listingStatus: "closed" },
  });
  // Funding flags come from these postings, so they follow every refresh.
  for (const name of new Set([c.name, ...jobs.map((j) => j.companyName)])) await updateCompanyFunding(name);
  const status = jobs.length ? "verified" : "verified_no_matches";
  const message = jobs.length
    ? `Feed verified: ${out.total} postings, ${jobs.length} ${noun} jobs stored (${created} new).`
    : `Feed verified: ${out.total} postings, no ${noun} jobs right now.`;
  await prisma.company.update({
    where: { id: c.id },
    data: {
      lastAttemptedAt: attempted,
      lastSuccessAt: new Date(),
      verificationStatus: status,
      errorDetails: null,
      totalPostings: out.total,
      matchingPostings: jobs.length,
    },
  });
  return { company: c.name, status, message, total: out.total, stored: jobs.length, created, closed: stale.count };
}

/** Refresh many companies sequentially (polite to the ATS providers). */
export async function refreshMany(filter: { tierMax?: number; ids?: string[] } = {}): Promise<RefreshSummary[]> {
  const companies = await prisma.company.findMany({
    where: {
      atsProvider: { in: [...SUPPORTED] },
      atsBoardId: { not: null },
      ...(filter.ids ? { id: { in: filter.ids } } : {}),
      ...(filter.tierMax ? { tier: { lte: filter.tierMax } } : {}),
    },
    orderBy: [{ tier: "asc" }, { name: "asc" }],
  });
  const results: RefreshSummary[] = [];
  for (const c of companies) results.push(await refreshCompany(c.id));
  return results;
}
