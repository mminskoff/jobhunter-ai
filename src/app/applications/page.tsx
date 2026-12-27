import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { APPLICATION_STATUSES, APPLIED_STATUSES } from "@/lib/types";
import { CompanyAvatar, Empty, FollowUpChip, PageHeader, ScoreBadge, daysSince, fmtDate } from "@/components/common";
import { followUpFlagMap } from "@/lib/apps/flags";
import { Flag, Inbox } from "lucide-react";
import { AppRow } from "./row";
import { localDate } from "@/lib/text";
import { CheckEmailButton } from "@/components/mail";
import { lastScanAt, mailConfigured } from "@/lib/mail/scan";

export const dynamic = "force-dynamic";

export default async function Applications({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const status = sp.status;
  const flaggedOnly = sp.flag === "1";
  const allApplied = !flaggedOnly && !status && sp.applied === "all";
  const flags = await followUpFlagMap();
  const apps = await prisma.application.findMany({
    where: flaggedOnly ? { jobId: { in: [...flags.keys()] } } : status ? { status } : allApplied ? { status: { in: APPLIED_STATUSES } } : { status: { not: "Discovered" } },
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
        <Link href="/applications" className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset ${!status && !flaggedOnly && !allApplied ? "bg-foreground text-background ring-foreground" : "bg-card ring-border hover:bg-accent"}`}>Active</Link>
        <Link href="/applications?flag=1" className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset ${flaggedOnly ? "bg-warning text-primary-foreground ring-warning" : "bg-warning-soft text-warning ring-warning/20 hover:ring-warning"}`}><Flag className="size-3 fill-current" />Follow up<span className={flaggedOnly ? "opacity-80" : ""}>{flags.size}</span></Link>
        <Link href="/applications?applied=all" aria-current={allApplied || undefined} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset ${allApplied ? "bg-foreground text-background ring-foreground" : "bg-card ring-border hover:bg-accent"}`}>All applied<span className={allApplied ? "opacity-80" : "text-muted-foreground"}>{APPLIED_STATUSES.reduce((n, s) => n + countOf(s), 0)}</span></Link>
        {APPLICATION_STATUSES.map((s) => (
          <Link key={s} href={`/applications?status=${encodeURIComponent(s)}`} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset ${status === s ? "bg-foreground text-background ring-foreground" : "bg-card ring-border hover:bg-accent"}`}>{s}<span className={status === s ? "opacity-80" : "text-muted-foreground"}>{countOf(s)}</span></Link>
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
                  <TableCell className="align-top whitespace-normal"><div className="flex items-start gap-3"><CompanyAvatar name={a.job.companyName} /><div><Link className="font-medium hover:text-primary" href={`/jobs/${a.jobId}`}>{a.job.title}</Link><div className="text-xs text-muted-foreground">{a.job.companyName}{a.appliedAt && <> · applied {daysSince(a.appliedAt)}d ago</>}</div>{flags.get(a.jobId) && <div className="mt-1"><FollowUpChip kind={flags.get(a.jobId)!.kind} quietDays={flags.get(a.jobId)!.quietDays} /></div>}</div></div></TableCell>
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
