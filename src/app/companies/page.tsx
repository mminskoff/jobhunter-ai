import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { hideRepeats } from "@/lib/jobs/repeats";
import { bulkState } from "@/lib/scout/bulk";
import { CompanyAvatar, FeedStatus, PageHeader, fmtDate } from "@/components/common";
import { ArrowUpRight, Search } from "lucide-react";
import { ActionButton } from "@/components/client";
import { CompanyImport, RefreshAll } from "./client";

export const dynamic = "force-dynamic";

export default async function Companies({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const status = sp.status;
  const where =
    status === "errors" ? { verificationStatus: { in: ["invalid_board", "feed_error", "rate_limited"] } }
    : status === "verified" ? { verificationStatus: { in: ["verified", "verified_no_matches"] } }
    : status ? { verificationStatus: status } : {};
  const q = sp.q?.trim();
  const companies = await prisma.company.findMany({
    where: { ...where, ...(q ? { name: { contains: q } } : {}), ...(sp.tier ? { tier: Number(sp.tier) } : {}) },
    orderBy: [{ tier: "asc" }, { name: "asc" }],
  });
  const [total, errors, bulk, open] = await Promise.all([
    prisma.company.count(),
    prisma.company.count({ where: { verificationStatus: { in: ["invalid_board", "feed_error", "rate_limited"] } } }),
    bulkState(),
    prisma.job.findMany({ where: { listingStatus: { not: "closed" }, roleFamily: { not: null } }, select: { companyId: true, title: true, companyName: true, application: { select: { status: true, appliedAt: true, flagged: true, notes: true } } } }),
  ]);
  // The same job posted in several cities counts once, the same way the Jobs page does it.
  const jobCount = new Map<string, number>();
  for (const j of hideRepeats(open)) if (j.companyId) jobCount.set(j.companyId, (jobCount.get(j.companyId) ?? 0) + 1);
  const lastRefresh = !bulk ? "Not refreshed yet." : bulk.running ? `Refreshing now: ${bulk.done} of ${bulk.total}.` : `Last refreshed ${new Date(bulk.finishedAt ?? bulk.startedAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}, ${bulk.newJobs} new jobs.`;
  return (
    <div className="space-y-4 max-w-7xl">
      <PageHeader
        title="Companies"
        description={<>{total} companies. A feed is only marked verified after a successful retrieval. A failure never means “no jobs.” <span data-testid="last-refresh">{lastRefresh}</span>{errors > 0 && <> <Link className="text-primary underline" href="/companies?status=errors">{errors} {errors === 1 ? "feed has" : "feeds have"} errors</Link></>}</>}
        actions={<>
          <a className={buttonVariants({ variant: "tertiary", size: "sm" })} href="/api/companies/sample">Sample CSV</a>
          <a className={buttonVariants({ variant: "tertiary", size: "sm" })} href="/api/companies/export">Export CSV</a>
          <RefreshAll />
        </>}
      />
      <CompanyImport />
      <form className="flex flex-wrap items-end gap-2 rounded-2xl border bg-card p-3 shadow-card" method="get">
        <div className="relative"><Label htmlFor="cq" className="mb-1 text-xs text-muted-foreground">Company name</Label><Search className="pointer-events-none absolute bottom-0 left-3 h-9 w-4 text-muted-foreground" /><Input id="cq" name="q" defaultValue={q} className="w-64 max-w-full pl-9" /></div>
        <div>
          <Label htmlFor="cs" className="mb-1 text-xs text-muted-foreground">Feed status</Label>
          <NativeSelect id="cs" name="status" defaultValue={status ?? ""} className="w-52">
            <option value="">All</option><option value="verified">Verified</option><option value="unverified">Not checked yet</option>
            <option value="errors">Errors</option><option value="unsupported">Unsupported ATS</option><option value="careers">Career site</option><option value="invalid_board">Invalid board</option>
          </NativeSelect>
        </div>
        <div>
          <Label htmlFor="ct" className="mb-1 text-xs text-muted-foreground">Tier</Label>
          <NativeSelect id="ct" name="tier" defaultValue={sp.tier ?? ""} className="w-24"><option value="">All</option><option>1</option><option>2</option><option>3</option></NativeSelect>
        </div>
        <Button variant="secondary">Filter companies</Button>
      </form>
      <Card className="block gap-0 py-0 overflow-x-auto">
        <Table className="w-full">
          <TableHeader className="bg-muted/50"><TableRow><TableHead >Company</TableHead><TableHead >Tier</TableHead><TableHead >ATS</TableHead><TableHead >Feed</TableHead><TableHead >Design jobs</TableHead><TableHead >Last success</TableHead><TableHead >Details</TableHead><TableHead ></TableHead></TableRow></TableHeader>
          <TableBody>
            {companies.map((c) => (
              <TableRow key={c.id} data-testid="company-row">
                <TableCell className="align-top whitespace-normal"><div className="flex items-center gap-3"><CompanyAvatar name={c.name} /><div><div className="font-medium">{c.name}</div>{c.careersUrl && <a className="inline-flex min-h-6 items-center gap-0.5 text-xs text-muted-foreground hover:text-foreground" href={c.careersUrl} target="_blank" rel="noreferrer">careers <ArrowUpRight className="size-3" /></a>}</div></div></TableCell>
                <TableCell className="align-top whitespace-normal">{c.tier}</TableCell>
                <TableCell className="align-top whitespace-normal text-xs">{c.atsProvider}{c.atsBoardId ? <span className="text-muted-foreground"> / {c.atsBoardId}</span> : null}</TableCell>
                <TableCell className="align-top whitespace-normal"><FeedStatus status={c.verificationStatus} /></TableCell>
                <TableCell className="align-top whitespace-normal tabular-nums">{jobCount.get(c.id) ? <Link className="underline" href={`/jobs?company=${encodeURIComponent(c.name)}&seniority=any&anyLocation=1`}>{jobCount.get(c.id)}</Link> : c.lastSuccessAt ? 0 : "—"}{c.totalPostings != null && <span className="text-xs text-muted-foreground"> / {c.totalPostings}</span>}</TableCell>
                <TableCell className="align-top whitespace-normal text-xs whitespace-nowrap">{fmtDate(c.lastSuccessAt)}{c.lastAttemptedAt && <div className="text-muted-foreground">tried {fmtDate(c.lastAttemptedAt)}</div>}</TableCell>
                <TableCell className="align-top whitespace-normal text-xs text-muted-foreground max-w-sm">{c.errorDetails ?? c.notes}</TableCell>
                <TableCell className="align-top whitespace-normal"><ActionButton url={`/api/companies/${c.id}/refresh`} label="Refresh" busyLabel="Refreshing…" testId={`refresh-${c.name}`} /></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
