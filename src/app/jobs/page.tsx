import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { SORT_DEFAULT_DIR, buildJobOrder, buildJobWhere, parseFilters, sortByStatus, withMyLevels, type SortKey } from "@/lib/jobs/filter";
import { getSettings } from "@/lib/settings";
import { LEVEL_LABELS, SENIORITY_LEVELS, familyLabel, type Seniority } from "@/lib/roles";
import { APPLICATION_STATUSES } from "@/lib/types";
import { AppStatusBadge, CompanyAvatar, Empty, FollowUpChip, PageHeader, ScoreBadge, daysSince, fmtDate, money } from "@/components/common";
import { followUpFlagMap } from "@/lib/apps/flags";
import { Check, ChevronDown, Plus, Search, SearchX, SlidersHorizontal } from "lucide-react";
import { fundingByCompany } from "@/lib/companies/funding";
import { companiesWithContacts, contactsByCompany } from "@/lib/companies/connections";
import { ContactsBadge, FundingBadge } from "@/components/signals";
import { SearchNow } from "@/components/search-now";
import { bulkState } from "@/lib/scout/bulk";
import { timeAgo } from "@/lib/text";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 50;

const APPLIED_OR_LATER = new Set(["Applied", "Recruiter Screen", "Interviewing", "Offer"]);

export default async function Jobs({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const asked = parseFilters(sp);
  const settings = await getSettings();
  const f = withMyLevels(asked, settings.track.levels);
  const dir = f.dir ?? SORT_DEFAULT_DIR[f.sort ?? "score"];
  const [funding, knownCompanies, refresh] = await Promise.all([fundingByCompany(), companiesWithContacts(), bulkState()]);
  const lastRun = refresh?.finishedAt ?? (refresh?.running ? undefined : refresh?.startedAt);
  const lists = {
    recentlyFunded: [...funding.values()].filter((x) => x.status === "recent").map((x) => x.companyName),
    funded: [...funding.keys()],
    known: knownCompanies,
  };
  const where = buildJobWhere(f, lists);
  const [count, byLevel] = await Promise.all([
    prisma.job.count({ where }),
    // How many jobs each level would show with the other filters on.
    prisma.job.groupBy({ by: ["seniority"], where: buildJobWhere({ ...f, seniority: undefined }, lists), _count: true }),
  ]);
  const levelCount = (l: Seniority) => byLevel.find((x) => x.seniority === l)?._count ?? 0;
  const levels = SENIORITY_LEVELS.filter((l) => levelCount(l) > 0 || f.seniority?.includes(l));
  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const pageNo = Math.min(Math.max(1, Number(Array.isArray(sp.page) ? sp.page[0] : sp.page) || 1), pages);
  const skip = (pageNo - 1) * PAGE_SIZE;
  // Status order is applied in memory, so that sort fetches every match and then takes the page.
  const found = await prisma.job.findMany({
    where, orderBy: buildJobOrder(f), include: { application: { select: { status: true, appliedAt: true } } },
    ...(f.sort === "status" ? {} : { skip, take: PAGE_SIZE }),
  });
  const jobs = f.sort === "status" ? sortByStatus(found, APPLICATION_STATUSES, dir).slice(skip, skip + PAGE_SIZE) : found;
  const [contacts, flags] = await Promise.all([contactsByCompany(jobs.map((j) => j.companyName)), followUpFlagMap()]);
  const pageHref = (n: number) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (v !== undefined && k !== "page") p.set(k, Array.isArray(v) ? v.join(",") : v);
    if (n > 1) p.set("page", String(n));
    const q = p.toString();
    return q ? `/jobs?${q}` : "/jobs";
  };
  const Pager = () => (
    <nav className="flex items-center justify-between gap-3 px-4 py-2.5 text-[13px]/5" aria-label="Pages">
      <span className="text-muted-foreground" data-testid="showing">
        {count ? `Showing ${skip + 1}–${skip + jobs.length} of ${count}` : "No jobs"}
      </span>
      {pages > 1 && (
        <span className="flex items-center gap-2">
          {pageNo > 1 ? <Link href={pageHref(pageNo - 1)} className={buttonVariants({ variant: "secondary", size: "sm" })}>← Previous</Link> : <span className={buttonVariants({ variant: "secondary", size: "sm", className: "pointer-events-none opacity-40" })}>← Previous</span>}
          <span className="tabular-nums text-muted-foreground">Page {pageNo} of {pages}</span>
          {pageNo < pages ? <Link href={pageHref(pageNo + 1)} className={buttonVariants({ variant: "secondary", size: "sm" })} data-testid="next-page">Next →</Link> : <span className={buttonVariants({ variant: "secondary", size: "sm", className: "pointer-events-none opacity-40" })}>Next →</span>}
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
        <Link href={sortHref(k)} className={`group inline-flex items-center gap-1 hover:text-foreground ${active ? "text-foreground" : ""}`} data-testid={`sort-${k}`}>
          {children}<span aria-hidden className={`text-[10px]/4 ${active ? "" : "opacity-0 group-hover:opacity-60"}`}>{active ? (dir === "asc" ? "▲" : "▼") : "↕"}</span>
        </Link>
      </TableHead>
    );
  };
  // One-click filters: each merges its params into the current query; clicking an active chip removes them.
  const chipHref = (params: Record<string, string>, active: boolean) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (v !== undefined && k !== "page") p.set(k, Array.isArray(v) ? v.join(",") : v);
    for (const [k, v] of Object.entries(params)) { if (active) p.delete(k); else p.set(k, v); }
    const q = p.toString();
    return q ? `/jobs?${q}` : "/jobs";
  };
  const chip = (active: boolean) => `inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset transition-colors ${active ? "bg-foreground text-background ring-foreground" : "bg-card text-foreground/80 ring-border hover:bg-accent"}`;
  // Levels add up: Senior and Principal shows both.
  const anyLevel = settings.track.levels?.length ? chipHref({ seniority: "any" }, false) : chipHref({ seniority: "" }, true);
  const levelHref = (l: Seniority) => {
    const on = f.seniority ?? [];
    const next = SENIORITY_LEVELS.filter((x) => (x === l ? !on.includes(x) : on.includes(x)));
    return next.length ? chipHref({ seniority: next.join(",") }, false) : anyLevel;
  };
  const CHIPS: [string, Record<string, string>][] = [
    ["High matches 75+", { minScore: "75" }],
    ["Remote", { remote: "remote" }],
    ["Hybrid", { remote: "hybrid" }],
    ["Salary listed", { hideUnknownSalary: "1" }],
    ["Applied", { status: "Applied" }],
    ["Recently funded", { funding: "recent" }],
    ["Funded startups", { funding: "any" }],
    ["Know someone", { known: "1" }],
  ];
  const advancedSet = Boolean(f.company || f.location || f.minSalary || f.since || f.status || f.ats || f.hideUnknownSalary || !f.targetOnly || f.anyLocation || f.includeClosed);
  const field = "mb-1.5 text-xs font-medium text-muted-foreground";
  return (
    <div className="max-w-7xl">
      <PageHeader
        title="Jobs"
        description={<>{count} matching. Scores help you prioritize; they don&apos;t predict outcomes. Unknown salary or location never counts against a job.</>}
        actions={
          <>
            <SearchNow label="Refresh jobs" watch={Boolean(refresh?.running)} updated={lastRun ? timeAgo(lastRun) : undefined} />
            <Link href="/jobs/new" className={buttonVariants({ variant: "secondary", size: "sm" })}><Plus /> Add job</Link>
          </>
        }
      />
      <form method="get" className="rounded-2xl border bg-card p-3 shadow-card" aria-label="Job filters">
        {asked.seniority && <input type="hidden" name="seniority" value={asked.seniority.join(",")} />}
        <div className="flex flex-wrap items-end gap-2">
          <div className="relative min-w-64 flex-1">
            <Label htmlFor="q" className={field}>Search title, company or description</Label>
            <Search className="pointer-events-none absolute bottom-2.5 left-2.5 size-4 text-muted-foreground" />
            <Input id="q" name="q" defaultValue={f.q} className="pl-8" />
          </div>
          <div className="w-40">
            <Label htmlFor="family" className={field}>Role</Label>
            <NativeSelect id="family" name="family" defaultValue={f.family ?? "any"}>
              <option value="any">{settings.track.kind === "general" ? "All my roles" : "All design roles"}</option>
              {settings.roles.families.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
            </NativeSelect>
          </div>
          <div className="w-36">
            <Label htmlFor="remote" className={field}>Work arrangement</Label>
            <NativeSelect id="remote" name="remote" defaultValue={f.remote ?? ""}><option value="">Any arrangement</option><option value="remote">Remote</option><option value="hybrid">Hybrid</option><option value="onsite">On-site</option><option value="unknown">Unknown</option></NativeSelect>
          </div>
          <div className="w-32">
            <Label htmlFor="minScore" className={field}>Lowest match, 0–100</Label>
            <Input id="minScore" name="minScore" type="number" min={0} max={100} defaultValue={f.minScore} />
          </div>
          <div className="w-44">
            <Label htmlFor="sort" className={field}>Sort by</Label>
            <NativeSelect id="sort" name="sort" defaultValue={f.sort}><option value="score">Best match</option><option value="newest">Newest</option><option value="salary">Salary</option><option value="company">Company</option><option value="title">Role</option><option value="status">Furthest along</option></NativeSelect>
          </div>
          <Button variant="secondary">Search</Button>
          <Link href="/jobs" className={buttonVariants({ variant: "tertiary" })}>Reset</Link>
        </div>
        <details className="group mt-2" open={advancedSet}>
          <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 rounded-md px-1 py-1 text-[13px]/5 font-medium text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
            <SlidersHorizontal className="size-3.5" /> More filters <ChevronDown className="size-3.5 transition-transform group-open:rotate-180" />
          </summary>
          <div className="mt-2 grid grid-cols-2 gap-3 border-t pt-3 md:grid-cols-4">
            <div><Label htmlFor="company" className={field}>Company</Label><Input id="company" name="company" defaultValue={f.company} /></div>
            <div><Label htmlFor="location" className={field}>City or state</Label><Input id="location" name="location" defaultValue={f.location} /></div>
            <div><Label htmlFor="minSalary" className={field}>Lowest top pay ($ per year)</Label><Input id="minSalary" name="minSalary" type="number" step="10000" defaultValue={f.minSalary} /></div>
            <div><Label htmlFor="since" className={field}>Found since</Label><Input id="since" name="since" type="date" defaultValue={f.since} /></div>
            <div>
              <Label htmlFor="status" className={field}>Application status</Label>
              <NativeSelect id="status" name="status" defaultValue={f.status ?? ""}><option value="">Any</option>{APPLICATION_STATUSES.map((x) => <option key={x}>{x}</option>)}</NativeSelect>
            </div>
            <div>
              <Label htmlFor="ats" className={field}>Source</Label>
              <NativeSelect id="ats" name="ats" defaultValue={f.ats ?? ""}><option value="">Any</option><option value="greenhouse">Greenhouse</option><option value="lever">Lever</option><option value="ashby">Ashby</option><option value="careers">Career sites</option><option value="manual">Manual</option></NativeSelect>
            </div>
            <div className="col-span-2 flex flex-col justify-end gap-1.5 text-[13px]/5 md:col-span-4 md:flex-row md:items-center md:gap-5">
              <label className="inline-flex items-center gap-1.5"><input type="checkbox" name="hideUnknownSalary" value="1" defaultChecked={f.hideUnknownSalary} /> Hide unknown salary</label>
              <label className="inline-flex items-center gap-1.5"><input type="checkbox" name="targetOnly" value="0" defaultChecked={!f.targetOnly} /> Include non-target design titles</label>
              <label className="inline-flex items-center gap-1.5"><input type="checkbox" name="anyLocation" value="1" defaultChecked={f.anyLocation} /> Include jobs outside my locations</label>
              <label className="inline-flex items-center gap-1.5"><input type="checkbox" name="includeClosed" value="1" defaultChecked={f.includeClosed} /> Include closed listings</label>
            </div>
          </div>
        </details>
      </form>
      {levels.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="Level" data-testid="levels">
          <span className="mr-1 text-[13px]/5 font-medium">Level</span>
          {levels.map((l) => {
            const active = Boolean(f.seniority?.includes(l));
            return <Link key={l} href={levelHref(l)} scroll={false} aria-current={active ? "true" : undefined} data-level={l} className={chip(active)}>{active && <Check className="size-3" aria-hidden />}{LEVEL_LABELS[l]} <span className={active ? "tabular-nums opacity-80" : "text-muted-foreground tabular-nums"}>{levelCount(l)}</span></Link>;
          })}
          {levels.some((l) => f.seniority?.includes(l)) && <Link href={anyLevel} scroll={false} className="px-1.5 py-1 text-xs font-medium text-primary hover:underline">Any level</Link>}
        </div>
      )}
      <div className="mt-3 mb-3 flex flex-wrap gap-1.5" aria-label="Quick filters">
        {CHIPS.map(([label, params]) => {
          const active = Object.entries(params).every(([k, v]) => (Array.isArray(sp[k]) ? (sp[k] as string[]).join(",") : sp[k]) === v);
          return (
            <Link key={label} href={chipHref(params, active)} aria-pressed={active} className={chip(active)}>
              {label}
            </Link>
          );
        })}
      </div>
      {jobs.length === 0 ? (
        <Empty icon={<SearchX className="size-5" />}>No jobs match. Try fewer filters, <Link className="underline" href="/companies">refresh feeds</Link>, or <Link className="underline" href="/jobs/new">add a job manually</Link>.</Empty>
      ) : (
        <Card className="block gap-0 overflow-x-auto py-0">
          <div className="border-b"><Pager /></div>
          <Table className="w-full">
            <TableHeader className="bg-muted/50"><TableRow><SortHead k="score" className="w-16">Match</SortHead><SortHead k="title">Role</SortHead><SortHead k="company">Company</SortHead><TableHead>Location</TableHead><SortHead k="salary">Salary</SortHead><SortHead k="status">Status</SortHead><SortHead k="newest">Found</SortHead></TableRow></TableHeader>
            <TableBody>
              {jobs.map((j) => (
                <TableRow key={j.id} data-testid="job-row" data-status={j.application?.status ?? "Discovered"} className={`${j.listingStatus === "closed" ? "opacity-50" : ""} ${APPLIED_OR_LATER.has(j.application?.status ?? "") ? "bg-success-soft shadow-[inset_3px_0_0_var(--color-emerald-500)]" : ""}`}>
                  <TableCell className="py-3 align-top"><ScoreBadge score={j.matchScore} /></TableCell>
                  <TableCell className="max-w-96 py-3 align-top whitespace-normal">
                    <Link href={`/jobs/${j.id}`} className="font-medium text-foreground hover:text-primary">{j.title}</Link>
                    <div className="mt-0.5 text-xs text-muted-foreground">{familyLabel(j.roleFamily, settings.roles)}{j.seniority && j.seniority !== "unknown" && ` · ${LEVEL_LABELS[j.seniority as Seniority] ?? j.seniority}`}{j.listingStatus === "closed" && " · closed"}</div>
                  </TableCell>
                  <TableCell className="py-3 align-top whitespace-normal">
                    <div className="flex items-center gap-2.5"><CompanyAvatar name={j.companyName} /><div><div className="text-sm">{j.companyName}</div><div className="text-xs text-muted-foreground">{j.atsProvider}</div>{(funding.has(j.companyName) || contacts.has(j.companyName)) && <div className="mt-1 flex flex-wrap gap-1">{funding.has(j.companyName) && <FundingBadge f={funding.get(j.companyName)!} />}{contacts.has(j.companyName) && <ContactsBadge n={contacts.get(j.companyName)!.length} names={contacts.get(j.companyName)!.map((c) => `${c.firstName} ${c.lastName}`.trim())} />}</div>}</div></div>
                  </TableCell>
                  <TableCell className="max-w-56 py-3 align-top text-xs whitespace-normal">{j.location ?? "Unknown"}<div className="text-muted-foreground capitalize">{j.remoteType}</div></TableCell>
                  <TableCell className="py-3 align-top text-xs whitespace-nowrap tabular-nums">{money(j.salaryMin, j.salaryMax, j.payPeriod, j.currency)}</TableCell>
                  <TableCell className="py-3 align-top text-xs"><div className="flex flex-col items-start gap-1"><AppStatusBadge status={j.application?.status ?? "Discovered"} />{j.application?.appliedAt && <span className="text-muted-foreground">{daysSince(j.application.appliedAt)}d since applied</span>}{flags.get(j.id) && <FollowUpChip compact kind={flags.get(j.id)!.kind} quietDays={flags.get(j.id)!.quietDays} />}</div></TableCell>
                  <TableCell className="py-3 align-top text-xs whitespace-nowrap text-muted-foreground">{fmtDate(j.discoveredAt)}</TableCell>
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
