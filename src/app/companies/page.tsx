import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { FeedStatus, fmtDate } from "@/components/common";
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
    include: { _count: { select: { jobs: { where: { listingStatus: { not: "closed" }, roleFamily: { not: null } } } } } },
  });
  const total = await prisma.company.count();
  return (
    <div className="space-y-4 max-w-7xl">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1>Companies</h1>
          <p className="text-sm text-zinc-500">{total} companies. A feed is only marked verified after a successful retrieval. Failures never mean “no jobs.”</p>
        </div>
        <div className="flex gap-2 items-center flex-wrap">
          <RefreshAll />
          <a className={buttonVariants({ variant: "outline" })} href="/api/companies/export">Export CSV</a>
          <a className={buttonVariants({ variant: "outline" })} href="/api/companies/sample">Sample CSV</a>
        </div>
      </div>
      <CompanyImport />
      <form className="flex gap-2 items-end flex-wrap" method="get">
        <div><Label htmlFor="cq" className="mb-1 text-xs text-muted-foreground">Search</Label><Input id="cq" name="q" defaultValue={q} className="w-56" placeholder="Company name" /></div>
        <div>
          <Label htmlFor="cs" className="mb-1 text-xs text-muted-foreground">Feed status</Label>
          <NativeSelect id="cs" name="status" defaultValue={status ?? ""} className="w-52">
            <option value="">All</option><option value="verified">Verified</option><option value="unverified">Not checked yet</option>
            <option value="errors">Errors</option><option value="unsupported">Unsupported ATS</option><option value="invalid_board">Invalid board</option>
          </NativeSelect>
        </div>
        <div>
          <Label htmlFor="ct" className="mb-1 text-xs text-muted-foreground">Tier</Label>
          <NativeSelect id="ct" name="tier" defaultValue={sp.tier ?? ""} className="w-24"><option value="">All</option><option>1</option><option>2</option><option>3</option></NativeSelect>
        </div>
        <Button variant="outline">Filter</Button>
      </form>
      <Card className="block gap-0 py-0 overflow-x-auto">
        <Table className="w-full">
          <TableHeader><TableRow><TableHead >Company</TableHead><TableHead >Tier</TableHead><TableHead >ATS</TableHead><TableHead >Feed</TableHead><TableHead >Design jobs</TableHead><TableHead >Last success</TableHead><TableHead >Details</TableHead><TableHead ></TableHead></TableRow></TableHeader>
          <TableBody>
            {companies.map((c) => (
              <TableRow key={c.id} data-testid="company-row">
                <TableCell className="align-top whitespace-normal"><div className="font-medium">{c.name}</div>{c.careersUrl && <a className="text-xs text-zinc-500 hover:underline" href={c.careersUrl} target="_blank" rel="noreferrer">careers ↗</a>}</TableCell>
                <TableCell className="align-top whitespace-normal">{c.tier}</TableCell>
                <TableCell className="align-top whitespace-normal text-xs">{c.atsProvider}{c.atsBoardId ? <span className="text-zinc-500"> / {c.atsBoardId}</span> : null}</TableCell>
                <TableCell className="align-top whitespace-normal"><FeedStatus status={c.verificationStatus} /></TableCell>
                <TableCell className="align-top whitespace-normal tabular-nums">{c._count.jobs ? <Link className="underline" href={`/jobs?company=${encodeURIComponent(c.name)}`}>{c._count.jobs}</Link> : c.lastSuccessAt ? 0 : "—"}{c.totalPostings != null && <span className="text-xs text-zinc-400"> / {c.totalPostings}</span>}</TableCell>
                <TableCell className="align-top whitespace-normal text-xs whitespace-nowrap">{fmtDate(c.lastSuccessAt)}{c.lastAttemptedAt && <div className="text-zinc-400">tried {fmtDate(c.lastAttemptedAt)}</div>}</TableCell>
                <TableCell className="align-top whitespace-normal text-xs text-zinc-600 max-w-sm">{c.errorDetails ?? c.notes}</TableCell>
                <TableCell className="align-top whitespace-normal"><ActionButton url={`/api/companies/${c.id}/refresh`} label="Refresh" busyLabel="Refreshing…" testId={`refresh-${c.name}`} /></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
