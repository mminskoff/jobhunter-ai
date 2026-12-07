import Link from "next/link";
import { prisma } from "@/lib/db";
import { APPLICATION_STATUSES } from "@/lib/types";
import { Empty, ScoreBadge, fmtDate } from "@/components/ui";
import { AppRow } from "./row";
import { localDate } from "@/lib/text";

export const dynamic = "force-dynamic";

export default async function Applications({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const status = sp.status;
  const apps = await prisma.application.findMany({
    where: status ? { status } : { status: { not: "Discovered" } },
    orderBy: { updatedAt: "desc" },
    include: { job: true },
  });
  const counts = await prisma.application.groupBy({ by: ["status"], _count: true });
  const countOf = (s: string) => counts.find((c) => c.status === s)?._count ?? 0;
  return (
    <div className="max-w-7xl space-y-4">
      <div>
        <h1>Applications</h1>
        <p className="text-sm text-zinc-500">Status changes are saved with a history. “Discovered” jobs are hidden unless you filter for them.</p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Link href="/applications" className={`pill ${!status ? "bg-zinc-800 text-white" : "bg-white border border-zinc-300"}`}>Active</Link>
        {APPLICATION_STATUSES.map((s) => (
          <Link key={s} href={`/applications?status=${encodeURIComponent(s)}`} className={`pill ${status === s ? "bg-zinc-800 text-white" : "bg-white border border-zinc-300"}`}>{s} · {countOf(s)}</Link>
        ))}
      </div>
      {apps.length === 0 ? <Empty>No applications here yet. Mark a job “Interested” or tailor a resume to start tracking it.</Empty> : (
        <div className="card overflow-x-auto">
          <table className="w-full">
            <thead><tr><th className="th">Match</th><th className="th">Job</th><th className="th">Status</th><th className="th">Applied</th><th className="th">Notes</th><th className="th">Updated</th></tr></thead>
            <tbody>
              {apps.map((a) => (
                <tr key={a.id} data-testid="application-row">
                  <td className="td"><ScoreBadge score={a.job.matchScore} /></td>
                  <td className="td"><Link className="font-medium hover:underline" href={`/jobs/${a.jobId}`}>{a.job.title}</Link><div className="text-xs text-zinc-500">{a.job.companyName}</div></td>
                  <AppRow jobId={a.jobId} status={a.status} appliedAt={(a.appliedAt ? localDate(a.appliedAt) : "")} notes={a.notes} />
                  <td className="td text-xs whitespace-nowrap">{fmtDate(a.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
