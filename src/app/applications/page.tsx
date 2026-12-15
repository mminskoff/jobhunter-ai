import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { APPLICATION_STATUSES } from "@/lib/types";
import { CompanyAvatar, Empty, PageHeader, ScoreBadge, fmtDate } from "@/components/common";
import { Inbox } from "lucide-react";
import { AppRow } from "./row";
import { localDate } from "@/lib/text";
import { CheckEmailButton } from "@/components/mail";
import { lastScanAt, mailConfigured } from "@/lib/mail/scan";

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
  const lastScan = mailConfigured() ? await lastScanAt() : null;
  const countOf = (s: string) => counts.find((c) => c.status === s)?._count ?? 0;
  return (
    <div className="max-w-7xl space-y-4">
      <PageHeader title="Applications" description="Every status change is saved with a history. Jobs still at “Discovered” are hidden unless you filter for them." actions={mailConfigured() ? <CheckEmailButton lastScan={lastScan?.toISOString() ?? null} /> : <Link href="/settings#job-email" className="text-xs text-muted-foreground hover:text-foreground">Connect email →</Link>} />
      <div className="flex flex-wrap gap-1.5">
        <Link href="/applications" className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset ${!status ? "bg-primary text-primary-foreground ring-primary" : "bg-card ring-border hover:bg-accent"}`}>Active</Link>
        {APPLICATION_STATUSES.map((s) => (
          <Link key={s} href={`/applications?status=${encodeURIComponent(s)}`} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset ${status === s ? "bg-primary text-primary-foreground ring-primary" : "bg-card ring-border hover:bg-accent"}`}>{s}<span className={status === s ? "opacity-80" : "text-muted-foreground"}>{countOf(s)}</span></Link>
        ))}
      </div>
      {apps.length === 0 ? <Empty icon={<Inbox className="size-5" />}>No applications here yet. Mark a job “Interested” or tailor a resume to start tracking it.</Empty> : (
        <Card className="block gap-0 py-0 overflow-x-auto">
          <Table className="w-full">
            <TableHeader className="bg-muted/50"><TableRow><TableHead >Match</TableHead><TableHead >Job</TableHead><TableHead >Status</TableHead><TableHead >Applied</TableHead><TableHead >Notes</TableHead><TableHead >Updated</TableHead></TableRow></TableHeader>
            <TableBody>
              {apps.map((a) => (
                <TableRow key={a.id} data-testid="application-row">
                  <TableCell className="align-top whitespace-normal"><ScoreBadge score={a.job.matchScore} /></TableCell>
                  <TableCell className="align-top whitespace-normal"><div className="flex items-start gap-2.5"><CompanyAvatar name={a.job.companyName} /><div><Link className="font-medium hover:text-primary" href={`/jobs/${a.jobId}`}>{a.job.title}</Link><div className="text-xs text-muted-foreground">{a.job.companyName}</div></div></div></TableCell>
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
