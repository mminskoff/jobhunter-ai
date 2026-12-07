import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { APPLICATION_STATUSES } from "@/lib/types";
import { Empty, ScoreBadge, fmtDate } from "@/components/common";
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
        <Link href="/applications" className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${!status ? "bg-primary text-primary-foreground" : "border bg-card hover:bg-accent"}`}>Active</Link>
        {APPLICATION_STATUSES.map((s) => (
          <Link key={s} href={`/applications?status=${encodeURIComponent(s)}`} className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${status === s ? "bg-primary text-primary-foreground" : "border bg-card hover:bg-accent"}`}>{s} · {countOf(s)}</Link>
        ))}
      </div>
      {apps.length === 0 ? <Empty>No applications here yet. Mark a job “Interested” or tailor a resume to start tracking it.</Empty> : (
        <Card className="block gap-0 py-0 overflow-x-auto">
          <Table className="w-full">
            <TableHeader><TableRow><TableHead >Match</TableHead><TableHead >Job</TableHead><TableHead >Status</TableHead><TableHead >Applied</TableHead><TableHead >Notes</TableHead><TableHead >Updated</TableHead></TableRow></TableHeader>
            <TableBody>
              {apps.map((a) => (
                <TableRow key={a.id} data-testid="application-row">
                  <TableCell className="align-top whitespace-normal"><ScoreBadge score={a.job.matchScore} /></TableCell>
                  <TableCell className="align-top whitespace-normal"><Link className="font-medium hover:underline" href={`/jobs/${a.jobId}`}>{a.job.title}</Link><div className="text-xs text-zinc-500">{a.job.companyName}</div></TableCell>
                  <AppRow jobId={a.jobId} status={a.status} appliedAt={(a.appliedAt ? localDate(a.appliedAt) : "")} notes={a.notes} />
                  <TableCell className="align-top whitespace-normal text-xs whitespace-nowrap">{fmtDate(a.updatedAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  );
}
