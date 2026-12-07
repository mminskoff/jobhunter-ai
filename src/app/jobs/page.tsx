import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { buildJobOrder, buildJobWhere, parseFilters } from "@/lib/jobs/filter";
import { getSettings } from "@/lib/settings";
import { SENIORITY_LEVELS, familyLabel } from "@/lib/roles";
import { APPLICATION_STATUSES } from "@/lib/types";
import { Empty, ScoreBadge, fmtDate, money } from "@/components/common";

export const dynamic = "force-dynamic";

export default async function Jobs({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const f = parseFilters(sp);
  const settings = await getSettings();
  const [jobs, count] = await Promise.all([
    prisma.job.findMany({ where: buildJobWhere(f), orderBy: buildJobOrder(f), take: 300, include: { application: { select: { status: true } } } }),
    prisma.job.count({ where: buildJobWhere(f) }),
  ]);
  return (
    <div className="space-y-4 max-w-7xl">
      <div className="flex items-end justify-between">
        <div>
          <h1>Jobs</h1>
          <p className="text-sm text-zinc-500">{count} matching. Scores are prioritization aids, not predictions. Unknown salary/location is never counted against a job.</p>
        </div>
        <Link href="/jobs/new" className={buttonVariants()}>Add job by URL or paste</Link>
      </div>
      <form method="get" className="rounded-xl border bg-card text-card-foreground shadow-sm p-3 grid grid-cols-2 md:grid-cols-6 gap-2 items-end" aria-label="Job filters">
        <div className="col-span-2"><Label htmlFor="q" className="mb-1 text-xs text-muted-foreground">Keyword</Label><Input id="q" name="q" defaultValue={f.q} placeholder="title, company or description" /></div>
        <div><Label htmlFor="company" className="mb-1 text-xs text-muted-foreground">Company</Label><Input id="company" name="company" defaultValue={f.company} /></div>
        <div>
          <Label htmlFor="family" className="mb-1 text-xs text-muted-foreground">Role family</Label>
          <NativeSelect id="family" name="family" defaultValue={f.family ?? "any"}>
            <option value="any">Any</option>
            {settings.roles.families.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
          </NativeSelect>
        </div>
        <div>
          <Label htmlFor="seniority" className="mb-1 text-xs text-muted-foreground">Seniority</Label>
          <NativeSelect id="seniority" name="seniority" defaultValue={f.seniority?.join(",") ?? ""}>
            <option value="">Any</option>
            <option value="senior,staff,principal,lead">Senior IC+ (senior/staff/principal/lead)</option>
            {SENIORITY_LEVELS.map((s) => <option key={s} value={s}>{s}</option>)}
          </NativeSelect>
        </div>
        <div><Label htmlFor="location" className="mb-1 text-xs text-muted-foreground">Location contains</Label><Input id="location" name="location" defaultValue={f.location} placeholder="New York, NJ" /></div>
        <div>
          <Label htmlFor="remote" className="mb-1 text-xs text-muted-foreground">Work arrangement</Label>
          <NativeSelect id="remote" name="remote" defaultValue={f.remote ?? ""}><option value="">Any</option><option value="remote">Remote</option><option value="hybrid">Hybrid</option><option value="onsite">On-site</option><option value="unknown">Unknown</option></NativeSelect>
        </div>
        <div><Label htmlFor="minSalary" className="mb-1 text-xs text-muted-foreground">Min salary (max of range)</Label><Input id="minSalary" name="minSalary" type="number" step="10000" defaultValue={f.minSalary} placeholder="e.g. 180000" /></div>
        <div><Label htmlFor="minScore" className="mb-1 text-xs text-muted-foreground">Min match</Label><Input id="minScore" name="minScore" type="number" defaultValue={f.minScore} placeholder="0–100" /></div>
        <div><Label htmlFor="since" className="mb-1 text-xs text-muted-foreground">Discovered since</Label><Input id="since" name="since" type="date" defaultValue={f.since} /></div>
        <div>
          <Label htmlFor="status" className="mb-1 text-xs text-muted-foreground">Application status</Label>
          <NativeSelect id="status" name="status" defaultValue={f.status ?? ""}><option value="">Any</option>{APPLICATION_STATUSES.map((s) => <option key={s}>{s}</option>)}</NativeSelect>
        </div>
        <div>
          <Label htmlFor="ats" className="mb-1 text-xs text-muted-foreground">Source</Label>
          <NativeSelect id="ats" name="ats" defaultValue={f.ats ?? ""}><option value="">Any</option><option value="greenhouse">Greenhouse</option><option value="lever">Lever</option><option value="ashby">Ashby</option><option value="manual">Manual</option></NativeSelect>
        </div>
        <div>
          <Label htmlFor="sort" className="mb-1 text-xs text-muted-foreground">Sort</Label>
          <NativeSelect id="sort" name="sort" defaultValue={f.sort}><option value="score">Best match</option><option value="newest">Newest</option><option value="salary">Salary</option><option value="company">Company</option></NativeSelect>
        </div>
        <div className="col-span-2 md:col-span-6 flex items-center gap-4 text-sm">
          <label className="inline-flex items-center gap-1.5"><input type="checkbox" name="hideUnknownSalary" value="1" defaultChecked={f.hideUnknownSalary} /> Hide unknown salary</label>
          <label className="inline-flex items-center gap-1.5"><input type="checkbox" name="targetOnly" value="0" defaultChecked={!f.targetOnly} /> Include non-target design titles</label>
          <label className="inline-flex items-center gap-1.5"><input type="checkbox" name="includeClosed" value="1" defaultChecked={f.includeClosed} /> Include closed listings</label>
          <span className="flex-1" />
          <Link href="/jobs" className={buttonVariants({ variant: "outline" })}>Reset</Link>
          <Button>Apply filters</Button>
        </div>
      </form>
      {jobs.length === 0 ? (
        <Empty>No jobs match. Try fewer filters, <Link className="underline" href="/companies">refresh feeds</Link>, or <Link className="underline" href="/jobs/new">add a job manually</Link>.</Empty>
      ) : (
        <Card className="block gap-0 py-0 overflow-x-auto">
          <Table className="w-full">
            <TableHeader><TableRow><TableHead >Match</TableHead><TableHead >Role</TableHead><TableHead >Family · level</TableHead><TableHead >Location</TableHead><TableHead >Salary</TableHead><TableHead >Status</TableHead><TableHead >Found</TableHead></TableRow></TableHeader>
            <TableBody>
              {jobs.map((j) => (
                <TableRow key={j.id} data-testid="job-row" className={j.listingStatus === "closed" ? "opacity-50" : ""}>
                  <TableCell className="align-top whitespace-normal"><ScoreBadge score={j.matchScore} /></TableCell>
                  <TableCell className="align-top whitespace-normal"><Link href={`/jobs/${j.id}`} className="font-medium hover:underline">{j.title}</Link><div className="text-xs text-zinc-500">{j.companyName} · {j.atsProvider}{j.listingStatus === "closed" ? " · closed" : ""}</div></TableCell>
                  <TableCell className="align-top whitespace-normal text-xs">{familyLabel(j.roleFamily, settings.roles)}<div className="text-zinc-500">{j.seniority}</div></TableCell>
                  <TableCell className="align-top whitespace-normal text-xs max-w-56">{j.location ?? "Unknown"}<div className="text-zinc-500">{j.remoteType}</div></TableCell>
                  <TableCell className="align-top whitespace-normal text-xs whitespace-nowrap">{money(j.salaryMin, j.salaryMax, j.payPeriod, j.currency)}</TableCell>
                  <TableCell className="align-top whitespace-normal text-xs">{j.application?.status ?? "Discovered"}</TableCell>
                  <TableCell className="align-top whitespace-normal text-xs whitespace-nowrap">{fmtDate(j.discoveredAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  );
}
