import { buttonVariants } from "@/components/ui/button";
import Link from "next/link";
import { SORT_DEFAULT_DIR, buildJobOrder, buildJobWhere, parseFilters, sortByStatus, withMyLevels, type SortKey } from "@/lib/jobs/filter";
import { REMOTE_LABELS, SOURCE_LABELS, activeFilters, jobsHref, type SearchParams } from "@/lib/jobs/active-filters";
import { listJobs, type JobRow } from "@/lib/jobs/list";
import { groupRepeats, hideRepeats, repeatNote } from "@/lib/jobs/repeats";
import { getSettings } from "@/lib/settings";
import { LEVEL_LABELS, SENIORITY_LEVELS, familyLabel, type Seniority } from "@/lib/roles";
import { APPLICATION_STATUSES } from "@/lib/types";
import { AppStatusBadge, Empty, FollowUpChip, MatchDot, PageHeader, daysSince, fmtDate, money } from "@/components/common";
import { followUpFlagMap } from "@/lib/apps/flags";
import { Plus, SearchX } from "lucide-react";
import { fundingByCompany } from "@/lib/companies/funding";
import { companiesWithContacts, contactsByCompany } from "@/lib/companies/connections";
import { ContactsBadge, FundingBadge } from "@/components/signals";
import { JobFilterBar, JobSort } from "@/components/job-filters";
import { SearchNow } from "@/components/search-now";
import { bulkState } from "@/lib/scout/bulk";
import { timeAgo } from "@/lib/text";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 50;
const SORTS: Record<SortKey, string> = { score: "Best match", newest: "Newest", salary: "Highest pay", status: "Furthest along", company: "Company, A to Z", title: "Job title, A to Z" };
const REVERSED: Record<SortKey, string> = { score: "Lowest match", newest: "Oldest", salary: "Lowest pay", status: "Least far along", company: "Company, Z to A", title: "Job title, Z to A" };
const options = (labels: Record<string, string>) => Object.entries(labels).map(([value, label]) => ({ value, label }));

export default async function Jobs({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const asked = parseFilters(sp);
  const settings = await getSettings();
  const myLevels = settings.track.levels;
  const f = withMyLevels(asked, myLevels);
  const sort = f.sort ?? "score";
  const dir = f.dir ?? SORT_DEFAULT_DIR[sort];
  const [funding, knownCompanies, refresh] = await Promise.all([fundingByCompany(), companiesWithContacts(), bulkState()]);
  const lastRun = refresh?.finishedAt ?? (refresh?.running ? undefined : refresh?.startedAt);
  // Every level, so the panel can say how many jobs each one would show with the other filters on.
  const allLevels = await listJobs(buildJobWhere({ ...f, seniority: undefined }, {
    recentlyFunded: [...funding.values()].filter((x) => x.status === "recent").map((x) => x.companyName),
    funded: [...funding.keys()],
    known: knownCompanies,
  }), buildJobOrder(f));
  const levelOf = (j: JobRow) => j.seniority ?? "unknown";
  const wanted = f.seniority?.includes("any") ? undefined : f.seniority;
  const matching = wanted ? allLevels.filter((j) => wanted.includes(levelOf(j))) : allLevels;
  const posts = sort === "status" ? sortByStatus(matching, APPLICATION_STATUSES, dir) : matching;
  const list = f.repeats ? posts.map((job) => ({ job, repeats: [] })) : groupRepeats(posts);
  const levels = SENIORITY_LEVELS.map((l) => {
    const at = allLevels.filter((j) => levelOf(j) === l);
    return { value: l, label: LEVEL_LABELS[l as Seniority], count: (f.repeats ? at : hideRepeats(at)).length, on: Boolean(wanted?.includes(l)) };
  }).filter((l) => l.count > 0 || l.on);

  const count = list.length;
  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const pageNo = Math.min(Math.max(1, Number(Array.isArray(sp.page) ? sp.page[0] : sp.page) || 1), pages);
  const skip = (pageNo - 1) * PAGE_SIZE;
  const shown = list.slice(skip, skip + PAGE_SIZE);
  const [contacts, flags] = await Promise.all([contactsByCompany(shown.map((x) => x.job.companyName)), followUpFlagMap()]);

  const active = activeFilters(sp, asked, { myLevels, roleName: (id) => familyLabel(id, settings.roles) });
  const keepSort = { ...(sp.sort ? { sort: sp.sort } : {}), ...(sp.dir ? { dir: sp.dir } : {}) };
  const clearHref = jobsHref(keepSort);
  const query = jobsHref(sp).split("?")[1] ?? "";
  const reversed = dir !== SORT_DEFAULT_DIR[sort];
  const pageHref = (n: number) => jobsHref(sp, n > 1 ? { page: String(n) } : {});
  const step = buttonVariants({ variant: "secondary", className: "h-11 md:h-9" });

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Jobs"
        description="Match scores help you choose. They don't predict who gets hired."
        actions={
          <>
            <SearchNow label="Refresh jobs" watch={Boolean(refresh?.running)} updated={lastRun ? timeAgo(lastRun) : undefined} />
            <Link href="/jobs/new" className={buttonVariants({ variant: "secondary", size: "sm" })}><Plus /> Add job</Link>
          </>
        }
      />
      <JobFilterBar
        query={query} filters={asked} active={active} clearHref={active.length > 1 ? clearHref : null} levels={levels} hasMyLevels={Boolean(myLevels?.length)}
        roles={settings.roles.families.map((r) => ({ value: r.id, label: r.label }))} remotes={options(REMOTE_LABELS)} sources={options(SOURCE_LABELS)}
        statuses={APPLICATION_STATUSES.map((s) => ({ value: s, label: s === "Discovered" ? "Not started" : s }))}
      />
      <section aria-label="Job list" className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 pb-3">
          <p role="status" className="text-sm text-muted-foreground" data-testid="showing">
            {!count ? "No jobs" : pages > 1 ? `Showing ${skip + 1}–${skip + shown.length} of ${count} jobs` : `${count} ${count === 1 ? "job" : "jobs"}`}
          </p>
          <JobSort query={query} value={reversed ? "reversed" : sort} options={[...options(SORTS), ...(reversed ? [{ value: "reversed", label: REVERSED[sort] }] : [])]} />
        </div>
        {count === 0 ? (
          <Empty icon={<SearchX className="size-5" />}>No jobs match. {active.length > 0 && <><Link className="underline" href={clearHref}>Clear your filters</Link>, </>}<Link className="underline" href="/companies">{active.length > 0 ? "refresh" : "Refresh"} your job boards</Link>, or <Link className="underline" href="/jobs/new">add a job</Link>.</Empty>
        ) : (
          <ul className="divide-y border-y">
            {shown.map(({ job: j, repeats }) => {
              const flag = flags.get(j.id);
              const status = j.application?.status ?? "Discovered";
              const also = repeatNote(j, repeats);
              const know = contacts.get(j.companyName);
              const raised = funding.get(j.companyName);
              // "Remote - US" already says it's remote.
              const how = j.remoteType !== "unknown" && !j.location?.toLowerCase().includes(j.remoteType) ? REMOTE_LABELS[j.remoteType] : "";
              return (
                <li key={j.id} data-testid="job-row" data-status={status} className="group relative flex items-start justify-between gap-4 py-3.5">
                  <div className="min-w-0">
                    {/* The link covers the whole row. */}
                    <Link href={`/jobs/${j.id}`} className={`text-[15px] font-medium outline-none group-hover:underline group-hover:underline-offset-4 after:absolute after:inset-0 after:rounded-lg focus-visible:after:outline-2 focus-visible:after:outline-primary ${j.listingStatus === "closed" ? "text-muted-foreground" : ""}`}>{j.title}</Link>
                    <p className="text-sm text-muted-foreground">{[j.companyName, j.location ?? "Location unknown", how, j.salaryMin || j.salaryMax ? money(j.salaryMin, j.salaryMax, j.payPeriod, j.currency) : "", sort === "newest" ? `Found ${fmtDate(j.discoveredAt)}` : "", j.listingStatus === "closed" ? "Closed" : ""].filter(Boolean).join(" · ")}</p>
                    {also && <Link href={jobsHref(sp, { company: j.companyName, q: j.title, repeats: "1" })} className="relative inline-block rounded-sm py-0.5 text-sm text-primary outline-none hover:underline focus-visible:outline-2 focus-visible:outline-primary" data-testid="repeats">{also}<span className="sr-only">: see every post of {j.title} at {j.companyName}</span></Link>}
                    {(status !== "Discovered" || flag || raised || know) && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        {status !== "Discovered" && <AppStatusBadge status={status} />}
                        {flag ? <FollowUpChip compact kind={flag.kind} quietDays={flag.quietDays} /> : j.application?.appliedAt && <span className="text-xs text-muted-foreground">Sent {ago(daysSince(j.application.appliedAt))}</span>}
                        {raised && <FundingBadge f={raised} />}
                        {know && <ContactsBadge n={know.length} names={know.map((c) => `${c.firstName} ${c.lastName}`.trim())} />}
                      </div>
                    )}
                  </div>
                  <div className="shrink-0 pt-0.5"><MatchDot score={j.matchScore} /></div>
                </li>
              );
            })}
          </ul>
        )}
        {pages > 1 && (
          <nav className="flex flex-wrap items-center justify-between gap-3 pt-4 text-sm" aria-label="Pages">
            <span className="text-muted-foreground tabular-nums">Page {pageNo} of {pages}</span>
            <span className="flex gap-2">
              {pageNo > 1 && <Link href={pageHref(pageNo - 1)} className={step}>Previous</Link>}
              {pageNo < pages && <Link href={pageHref(pageNo + 1)} className={step} data-testid="next-page">Next</Link>}
            </span>
          </nav>
        )}
      </section>
    </div>
  );
}

const ago = (n: number) => (n === 0 ? "today" : n === 1 ? "yesterday" : `${n} days ago`);
