import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { SORT_DEFAULT_DIR, buildJobOrder, buildJobWhere, parseFilters, sortByStatus, type SortKey } from "@/lib/jobs/filter";
import { getSettings } from "@/lib/settings";
import { SENIORITY_LEVELS, familyLabel } from "@/lib/roles";
import { APPLICATION_STATUSES } from "@/lib/types";
import { AppStatusBadge, Empty, ScoreBadge, fmtDate, money } from "@/components/common";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 50;

const APPLIED_OR_LATER = new Set(["Applied", "Recruiter Screen", "Interviewing", "Offer"]);

export default async function Jobs({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const f = parseFilters(sp);
  const settings = await getSettings();
  const dir = f.dir ?? SORT_DEFAULT_DIR[f.sort ?? "score"];
  const count = await prisma.job.count({ where: buildJobWhere(f) });
  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const pageNo = Math.min(Math.max(1, Number(Array.isArray(sp.page) ? sp.page[0] : sp.page) || 1), pages);
  const skip = (pageNo - 1) * PAGE_SIZE;
  // Status order is applied in memory, so that sort fetches every match and then takes the page.
  const found = await prisma.job.findMany({
    where: buildJobWhere(f), orderBy: buildJobOrder(f), include: { application: { select: { status: true } } },
    ...(f.sort === "status" ? {} : { skip, take: PAGE_SIZE }),
  });
  const jobs = f.sort === "status" ? sortByStatus(found, APPLICATION_STATUSES, dir).slice(skip, skip + PAGE_SIZE) : found;
  const pageHref = (n: number) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (v !== undefined && k !== "page") p.set(k, Array.isArray(v) ? v.join(",") : v);
    if (n > 1) p.set("page", String(n));
    const q = p.toString();
    return q ? `/jobs?${q}` : "/jobs";
  };
  const Pager = () => (
    <nav className="flex items-center justify-between gap-3 px-4 py-3 text-sm" aria-label="Pages">
      <span className="text-muted-foreground" data-testid="showing">
        {count ? `Showing ${skip + 1}–${skip + jobs.length} of ${count}` : "No jobs"}
      </span>
      {pages > 1 && (
        <span className="flex items-center gap-2">
          {pageNo > 1 ? <Link href={pageHref(pageNo - 1)} className={buttonVariants({ variant: "outline", size: "sm" })}>← Previous</Link> : <span className={buttonVariants({ variant: "outline", size: "sm", className: "pointer-events-none opacity-40" })}>← Previous</span>}
          <span className="tabular-nums text-muted-foreground">Page {pageNo} of {pages}</span>
          {pageNo < pages ? <Link href={pageHref(pageNo + 1)} className={buttonVariants({ variant: "outline", size: "sm" })} data-testid="next-page">Next →</Link> : <span className={buttonVariants({ variant: "outline", size: "sm", className: "pointer-events-none opacity-40" })}>Next →</span>}
        </span>
      )}
    </nav>
  );
  // Column headers keep every current filter and only change the sort; clicking the active column flips it.
  const sortHref = (key: SortKey) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (v !== undefined && k !== "sort" && k !== "dir" && k !== "page") p.set(k, Array.isArray(v) ? v.join(",") : v);
    p.set("sort", key);
    if ((f.sort ?? "score") === key) p.set("dir", dir === "asc" ? "desc" : "asc");
    return `/jobs?${p.toString()}`;
  };
  const SortHead = ({ k, children, className }: { k: SortKey; children: React.ReactNode; className?: string }) => {
    const active = (f.sort ?? "score") === k;
    return (
      <TableHead className={className} aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : undefined}>
        <Link href={sortHref(k)} className={`inline-flex items-center gap-1 hover:text-primary ${active ? "text-primary" : ""}`} data-testid={`sort-${k}`}>
          {children}<span aria-hidden className="text-[10px]">{active ? (dir === "asc" ? "▲" : "▼") : "↕"}</span>
        </Link>
      </TableHead>
    );
  };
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
          <NativeSelect id="sort" name="sort" defaultValue={f.sort}><option value="score">Best match</option><option value="newest">Newest</option><option value="salary">Salary</option><option value="company">Company</option><option value="title">Role</option><option value="status">Status (furthest along)</option></NativeSelect>
        </div>
        <div className="col-span-2 md:col-span-6 flex items-center gap-4 text-sm">
          <label className="inline-flex items-center gap-1.5"><input type="checkbox" name="hideUnknownSalary" value="1" defaultChecked={f.hideUnknownSalary} /> Hide unknown salary</label>
          <label className="inline-flex items-center gap-1.5"><input type="checkbox" name="targetOnly" value="0" defaultChecked={!f.targetOnly} /> Include non-target design titles</label>
          <label className="inline-flex items-center gap-1.5"><input type="checkbox" name="anyLocation" value="1" defaultChecked={f.anyLocation} /> Include jobs outside my locations</label>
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
          <div className="border-b"><Pager /></div>
          <Table className="w-full">
            <TableHeader><TableRow><SortHead k="score">Match</SortHead><SortHead k="title">Role</SortHead><SortHead k="company">Company</SortHead><TableHead>Family · level</TableHead><TableHead>Location</TableHead><SortHead k="salary">Salary</SortHead><SortHead k="status">Status</SortHead><SortHead k="newest">Found</SortHead></TableRow></TableHeader>
            <TableBody>
              {jobs.map((j) => (
                <TableRow key={j.id} data-testid="job-row" data-status={j.application?.status ?? "Discovered"} className={`${j.listingStatus === "closed" ? "opacity-50" : ""} ${APPLIED_OR_LATER.has(j.application?.status ?? "") ? "bg-emerald-50/60 shadow-[inset_3px_0_0_var(--color-emerald-600)]" : ""}`}>
                  <TableCell className="align-top whitespace-normal"><ScoreBadge score={j.matchScore} /></TableCell>
                  <TableCell className="align-top whitespace-normal"><Link href={`/jobs/${j.id}`} className="font-medium hover:underline">{j.title}</Link>{j.listingStatus === "closed" && <div className="text-xs text-zinc-500">closed</div>}</TableCell>
                  <TableCell className="align-top whitespace-normal text-sm">{j.companyName}<div className="text-xs text-zinc-500">{j.atsProvider}</div></TableCell>
                  <TableCell className="align-top whitespace-normal text-xs">{familyLabel(j.roleFamily, settings.roles)}<div className="text-zinc-500">{j.seniority}</div></TableCell>
                  <TableCell className="align-top whitespace-normal text-xs max-w-56">{j.location ?? "Unknown"}<div className="text-zinc-500">{j.remoteType}</div></TableCell>
                  <TableCell className="align-top whitespace-normal text-xs whitespace-nowrap">{money(j.salaryMin, j.salaryMax, j.payPeriod, j.currency)}</TableCell>
                  <TableCell className="align-top whitespace-normal text-xs"><AppStatusBadge status={j.application?.status ?? "Discovered"} /></TableCell>
                  <TableCell className="align-top whitespace-normal text-xs whitespace-nowrap">{fmtDate(j.discoveredAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <div className="border-t"><Pager /></div>
        </Card>
      )}
    </div>
  );
}
