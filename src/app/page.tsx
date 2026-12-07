import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { Stat, ScoreBadge, money } from "@/components/common";
import { llmConfigured } from "@/lib/settings";
import { getProfileMeta } from "@/lib/profile/store";

export const dynamic = "force-dynamic";

/** Open design jobs scoring 60+ that you haven't started on yet. */
const NEXT_BEST = {
  listingStatus: { not: "closed" },
  matchScore: { gte: 60 },
  AND: [
    { OR: [{ roleFamily: { not: null } }, { isManual: true }] },
    { OR: [{ application: null }, { application: { status: { in: ["Discovered", "Interested"] } } }] },
  ],
} satisfies Prisma.JobWhereInput;

export default async function Overview() {
  const [companies, verified, errors, jobs, high, apps, applied, interviews, top, meta, nextCount] = await Promise.all([
    prisma.company.count(),
    prisma.company.count({ where: { verificationStatus: { in: ["verified", "verified_no_matches"] } } }),
    prisma.company.count({ where: { verificationStatus: { in: ["invalid_board", "feed_error", "rate_limited"] } } }),
    prisma.job.count({ where: { listingStatus: { not: "closed" }, OR: [{ roleFamily: { not: null } }, { isManual: true }] } }),
    prisma.job.count({ where: { listingStatus: { not: "closed" }, matchScore: { gte: 75 } } }),
    prisma.application.count({ where: { status: { not: "Discovered" } } }),
    prisma.application.count({ where: { status: { in: ["Applied", "Recruiter Screen", "Interviewing", "Offer"] } } }),
    prisma.application.count({ where: { status: { in: ["Recruiter Screen", "Interviewing"] } } }),
    prisma.job.findMany({
      where: NEXT_BEST,
      orderBy: [{ matchScore: "desc" }, { matchRank: { sort: "desc", nulls: "last" } }, { salaryMax: { sort: "desc", nulls: "last" } }],
      take: 10,
    }),
    getProfileMeta(),
    prisma.job.count({ where: NEXT_BEST }),
  ]);
  return (
    <div className="space-y-6 max-w-6xl">
      <div className="flex items-end justify-between">
        <div>
          <h1>Overview</h1>
          <p className="text-sm text-zinc-500">Discover → match → tailor → validate → export → apply.</p>
        </div>
        <div className="text-xs text-zinc-500 text-right">
          LLM: {llmConfigured() ? <span className="text-emerald-700">configured</span> : <span>not configured — deterministic mode</span>}
          <br />
          Resume: {meta ? `${meta.sourceFile}` : <Link className="underline" href="/studio">import needed</Link>}
        </div>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Companies" value={companies} href="/companies" />
        <Stat label="Verified feeds" value={verified} href="/companies?status=verified" />
        <Stat label="Integration errors" value={errors} href="/companies?status=errors" tone="warn" />
        <Stat label="Open design jobs" value={jobs} href="/jobs" />
        <Stat label="High matches (75+)" value={high} href="/jobs?minScore=75" />
        <Stat label="Applications in progress" value={apps} href="/applications" />
        <Stat label="Applied (incl. later stages)" value={applied} href="/applications?status=Applied" />
        <Stat label="Screens & interviews" value={interviews} href="/applications?status=Interviewing" />
      </div>
      <section className="rounded-xl border bg-card text-card-foreground shadow-sm">
        <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-200">
          <div>
            <h2>Next best jobs to work on</h2>
            <p className="text-xs text-muted-foreground" data-testid="next-best-count">Top {top.length} of {nextCount} design jobs scoring 60+ that you haven&apos;t started</p>
          </div>
          <Link href="/jobs?minScore=60" className="text-sm text-primary">See all {nextCount} →</Link>
        </div>
        {top.length === 0 ? (
          <p className="p-4 text-sm text-zinc-500">
            No scored jobs yet. <Link className="underline" href="/companies">Refresh company feeds</Link> or <Link className="underline" href="/jobs/new">add a job</Link>.
          </p>
        ) : (
          <Table className="w-full">
            <TableBody>
              {top.map((j) => (
                <TableRow key={j.id}>
                  <TableCell className="align-top whitespace-normal w-12"><ScoreBadge score={j.matchScore} /></TableCell>
                  <TableCell className="align-top whitespace-normal"><Link className="font-medium hover:underline" href={`/jobs/${j.id}`}>{j.title}</Link><div className="text-xs text-zinc-500">{j.companyName}</div></TableCell>
                  <TableCell className="align-top whitespace-normal text-xs text-zinc-600">{j.location ?? "—"} · {j.remoteType}</TableCell>
                  <TableCell className="align-top whitespace-normal text-xs text-zinc-600 whitespace-nowrap">{money(j.salaryMin, j.salaryMax, j.payPeriod, j.currency)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>
    </div>
  );
}
