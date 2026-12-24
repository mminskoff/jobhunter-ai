import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { ArrowRight, Briefcase, Building2, Send, SlidersHorizontal, Sparkles, MessagesSquare } from "lucide-react";
import { prisma } from "@/lib/db";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { CompanyAvatar, FollowUpChip, PageHeader, Stat, ScoreBadge, money } from "@/components/common";
import { getProfileMeta } from "@/lib/profile/store";
import { buildJobWhere, parseFilters, withMyLevels } from "@/lib/jobs/filter";
import { FOLLOWED_UP_NOTE } from "@/lib/apps/followups";
import { loadFollowUpFlags } from "@/lib/apps/flags";
import { bulkState } from "@/lib/scout/bulk";
import { localDate } from "@/lib/text";
import { ActionButton } from "@/components/client";
import { AppStatusBadge } from "@/components/common";
import { BellRing, CalendarClock, CalendarHeart, Users } from "lucide-react";
import { companiesWithContacts, contactsByCompany } from "@/lib/companies/connections";
import { fundingByCompany } from "@/lib/companies/funding";
import { ContactsBadge, FundingBadge } from "@/components/signals";
import { SearchBox } from "@/components/search-box";
import { Mail } from "lucide-react";
import { getSettings } from "@/lib/settings";
import { searchSummary } from "@/lib/profiles/search";
import { jobNoun } from "@/lib/profiles/track";
import { weekLine, weekReview } from "@/lib/review/week";
import { SearchNow } from "@/components/search-now";
import { currentProfileId, hostedMode } from "@/lib/profiles/registry";

export const dynamic = "force-dynamic";

const PIPELINE = ["Interested", "Resume Drafted", "Ready to Apply", "Applied", "Recruiter Screen", "Interviewing", "Offer"] as const;

export default async function Overview({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const settings = await getSettings();
  // Same rules as the Jobs page (their roles, places and levels, still open), so the numbers match.
  const mine = (x: Record<string, string>) => withMyLevels(parseFilters(x), settings.track.levels);
  /** Jobs scoring 60+ that they haven't started on yet. */
  const NEXT_BEST: Prisma.JobWhereInput = {
    AND: [buildJobWhere(mine({ minScore: "60" })), { OR: [{ application: null }, { application: { status: { in: ["Discovered", "Interested"] } } }] }],
  };
  const noun = jobNoun(settings);
  const looking = searchSummary(settings);
  const general = settings.track.kind === "general";
  // Job email is only for your own profile on this Mac (never the tester copy).
  const showMail = !hostedMode() && (await currentProfileId()) === "default";
  const [companies, verified, errors, jobs, high, applied, interviews, top, meta, nextCount, byStatus] = await Promise.all([
    prisma.company.count(),
    prisma.company.count({ where: { verificationStatus: { in: ["verified", "verified_no_matches"] } } }),
    prisma.company.count({ where: { verificationStatus: { in: ["invalid_board", "feed_error", "rate_limited"] } } }),
    prisma.job.count({ where: buildJobWhere(mine({})) }),
    prisma.job.count({ where: buildJobWhere(mine({ minScore: "75" })) }),
    prisma.application.count({ where: { status: { in: ["Applied", "Recruiter Screen", "Interviewing", "Offer"] } } }),
    prisma.application.count({ where: { status: { in: ["Recruiter Screen", "Interviewing"] } } }),
    prisma.job.findMany({
      where: NEXT_BEST,
      orderBy: [{ matchScore: "desc" }, { matchRank: { sort: "desc", nulls: "last" } }, { salaryMax: { sort: "desc", nulls: "last" } }],
      take: 10,
    }),
    getProfileMeta(),
    prisma.job.count({ where: NEXT_BEST }),
    prisma.application.groupBy({ by: ["status"], _count: true }),
  ]);
  const active = await prisma.application.findMany({
    where: { status: { in: ["Applied", "Recruiter Screen", "Interviewing"] } },
    include: { history: { select: { at: true } }, job: { select: { title: true, companyName: true } } },
  });
  const [due, week] = await Promise.all([loadFollowUpFlags(), weekReview()]);
  const flaggedJobs = new Map((await prisma.job.findMany({ where: { id: { in: due.map((d) => d.jobId) } }, select: { id: true, title: true, companyName: true } })).map((j) => [j.id, j]));
  const latestEmails = await prisma.jobEmail.findMany({ orderBy: { sentAt: "desc" }, take: 5, include: { job: { select: { id: true, title: true, companyName: true } } } });
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [newToday, bulk] = await Promise.all([
    prisma.job.count({ where: { AND: [buildJobWhere(mine({ minScore: "60" })), { discoveredAt: { gte: since } }] } }),
    bulkState(),
  ]);
  // Referral leads: strong matches you haven't applied to, at companies where you know someone.
  const [knownCompanies, funding, connCount] = await Promise.all([companiesWithContacts(), fundingByCompany(), prisma.connection.count()]);
  const leads = knownCompanies.length
    ? await prisma.job.findMany({
        where: { AND: [NEXT_BEST, buildJobWhere(mine({ minScore: "75" })), { companyName: { in: knownCompanies } }] },
        orderBy: [{ matchScore: "desc" }, { matchRank: { sort: "desc", nulls: "last" } }],
        take: 6,
      })
    : [];
  const contacts = await contactsByCompany([...top, ...leads].map((j) => j.companyName));
  const interviewing = active.filter((a) => a.status !== "Applied");
  const countOf = (s: string) => byStatus.find((c) => c.status === s)?._count ?? 0;
  return (
    <div className="max-w-6xl">
      <PageHeader
        title="Overview"
        description={<>Find a strong match, tailor your resume from real facts, then apply. {meta?.sourceFile ? <>Resume: <span className="text-foreground">{meta.sourceFile}</span></> : <Link className="text-primary underline" href="/studio">Import your resume to start</Link>}</>}
        actions={<Link href="/jobs?minScore=75" className={buttonVariants()}><Sparkles /> Browse high matches</Link>}
      />
      <SearchBox size="lg" className="mb-4" />
      <section aria-label="What you're looking for" className="mb-5 flex items-center gap-3 rounded-2xl border bg-card px-4 py-3 shadow-card" data-testid="looking-for">
        <SlidersHorizontal className="hidden size-4 shrink-0 text-primary sm:block" aria-hidden />
        <p className="min-w-0 flex-1 text-[14px]"><span className="text-muted-foreground">Looking for </span><span className="font-medium">{looking.roles}</span>{looking.details && <span className="block text-[13px] text-muted-foreground">{looking.details}</span>}</p>
        <Link href={general ? "/looking-for" : "/settings#search-terms"} className={buttonVariants({ variant: "outline", size: "sm" })}>Change<span className="sr-only"> what you&apos;re looking for</span></Link>
      </section>
      {(sp.welcome || sp.updated || (general && jobs === 0)) && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/20 bg-primary/5 px-4 py-3.5" data-testid="welcome-banner">
          <div>
            <div className="text-[15px] font-semibold">{sp.welcome ? "You're all set. Your first search is running." : sp.updated ? "Saved. We're searching with your new choices." : `No ${noun} jobs yet.`}</div>
            <p className="text-[13px] text-muted-foreground">
              New matches show up here as they&apos;re found and scored. This can take a few minutes.
            </p>
          </div>
          <SearchNow watch label="Search again" />
        </div>
      )}

      {byStatus.some((c) => c.status !== "Discovered") && (
        <section aria-label="Your week" className="mb-5 flex items-center gap-3 rounded-2xl border bg-card px-4 py-3 shadow-card" data-testid="week-card">
          <CalendarHeart className="hidden size-4 shrink-0 text-primary sm:block" aria-hidden />
          <p className="min-w-0 flex-1 text-[14px]"><span className="font-medium">{weekLine(week)}</span><span className="block text-[13px] text-muted-foreground">Last 7 days: {week.sent.length} sent, {week.heard.length} heard back{week.letGo.length > 0 && `, ${week.letGo.length} okay to let go`}</span></p>
          <Link href="/review" className={buttonVariants({ variant: "outline", size: "sm" })}>Friday review</Link>
        </section>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={`Open ${noun} jobs`} value={jobs} href="/jobs" icon={<Briefcase />} hint={newToday ? `${newToday} new good matches in the last day` : "In your locations"} />
        <Stat label="High matches" value={high} href="/jobs?minScore=75" icon={<Sparkles />} hint="Scoring 75 or more" />
        <Stat label="Applied" value={applied} href="/applications?status=Applied" icon={<Send />} tone="good" hint="Including later stages" />
        <Stat label="Screens & interviews" value={interviews} href="/applications?status=Interviewing" icon={<MessagesSquare />} tone="good" />
      </div>

      <Card className="mt-4 gap-0 overflow-hidden py-0" aria-label="Pipeline">
        <div className="flex items-center justify-between border-b px-5 py-3">
          <h2>Pipeline</h2>
          <Link href="/applications" className="text-[13px] text-muted-foreground hover:text-foreground">Open tracker →</Link>
        </div>
        <ol className="grid grid-cols-4 gap-px bg-border lg:grid-cols-7">
          {PIPELINE.map((s) => (
            <li key={s}>
              <Link href={`/applications?status=${encodeURIComponent(s)}`} className="block h-full bg-card px-4 py-3 transition-colors hover:bg-stone-50">
                <div className={`text-xl font-semibold tabular-nums ${countOf(s) ? "text-foreground" : "text-stone-300"}`}>{countOf(s)}</div>
                <div className="mt-0.5 text-xs leading-tight text-muted-foreground">{s}</div>
              </Link>
            </li>
          ))}
        </ol>
      </Card>

      <div className="mt-4 grid gap-4 *:min-w-0 lg:grid-cols-3">
        <Card className="gap-0 py-0 lg:col-span-2">
          <div className="flex items-center justify-between border-b px-5 py-3">
            <div>
              <h2>Next best jobs to work on</h2>
              <p className="text-xs text-muted-foreground" data-testid="next-best-count">Top {top.length} of {nextCount} {noun} jobs scoring 60+ that you haven&apos;t started</p>
            </div>
            <Link href="/jobs?minScore=60" className="inline-flex items-center gap-1 text-[13px] font-medium text-primary">See all {nextCount} <ArrowRight className="size-3.5" /></Link>
          </div>
          {top.length === 0 ? (
            <p className="p-5 text-sm text-muted-foreground">
              No scored jobs yet. {general ? <Link className="underline" href="/settings#job-sources">Search for jobs</Link> : <Link className="underline" href="/companies">Refresh company feeds</Link>} or <Link className="underline" href="/jobs/new">add a job</Link>.
            </p>
          ) : (
            <ul className="divide-y">
              {top.map((j) => (
                <li key={j.id}>
                  <Link href={`/jobs/${j.id}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-stone-50">
                    <CompanyAvatar name={j.companyName} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{j.title}</div>
                      <div className="truncate text-xs text-muted-foreground">{j.companyName} · {j.location ?? "Location unknown"} · {j.remoteType}</div>
                      {(funding.has(j.companyName) || contacts.has(j.companyName)) && <div className="mt-1 flex flex-wrap gap-1">{funding.has(j.companyName) && <FundingBadge f={funding.get(j.companyName)!} />}{contacts.has(j.companyName) && <ContactsBadge n={contacts.get(j.companyName)!.length} />}</div>}
                    </div>
                    <div className="hidden shrink-0 text-xs text-muted-foreground tabular-nums sm:block">{money(j.salaryMin, j.salaryMax, j.payPeriod, j.currency)}</div>
                    <ScoreBadge score={j.matchScore} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="space-y-4">
          {showMail && <Card className="gap-0 py-0" aria-label="Latest job email" data-testid="latest-emails">
            <div className="flex items-center justify-between gap-2 border-b px-5 py-3">
              <span className="flex items-center gap-2"><Mail className="size-4 text-primary" /><h2>Latest job email</h2></span>
              <Link href="/inbox" className="text-sm text-primary hover:underline">Inbox →</Link>
            </div>
            {latestEmails.length === 0 ? (
              <p className="px-5 py-4 text-sm text-muted-foreground">No job email yet. <Link className="text-primary underline" href="/inbox">Check your inbox</Link>.</p>
            ) : (
              <ul className="divide-y">
                {latestEmails.map((e) => (
                  <li key={e.id}>
                    <Link href={e.job ? `/jobs/${e.job.id}#emails` : "/inbox"} className="block px-5 py-3 hover:bg-muted/40">
                      <span className="block truncate text-sm font-medium">{e.subject || "(no subject)"}</span>
                      <span className="block truncate text-xs text-muted-foreground">{e.job?.companyName ?? e.fromName} · {e.sentAt.toLocaleDateString("en-US", { month: "short", day: "numeric" })}{e.kind !== "other" ? ` · ${{ interview: "Interview", canceled: "Canceled", rejection: "Rejection", next_steps: "Next steps", applied: "Application received" }[e.kind] ?? ""}` : ""}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>}
          <Card className="gap-0 py-0" aria-label="Referral leads" data-testid="referral-leads">
            <div className="flex items-center gap-2 border-b px-5 py-3"><Users className="size-4 text-primary" /><h2>Referral leads</h2></div>
            {connCount === 0 ? (
              <p className="px-5 py-4 text-sm text-muted-foreground">Know someone at one of these companies? Open the job and add them under <b>Who you know here</b>. Strong matches where you know someone show up in this list.</p>
            ) : leads.length === 0 ? (
              <p className="px-5 py-4 text-sm text-muted-foreground">None of the people you&apos;ve saved work at companies with an open job scoring 75+ that you haven&apos;t applied to.</p>
            ) : (
              <ul className="divide-y">
                {leads.map((j) => (
                  <li key={j.id}>
                    <Link href={`/jobs/${j.id}`} className="flex items-center justify-between gap-2 px-5 py-3 hover:bg-stone-50">
                      <span className="min-w-0"><span className="block truncate text-sm font-medium">{j.title}</span><span className="text-xs text-muted-foreground">{j.companyName} · you know {contacts.get(j.companyName)?.length ?? 0}</span></span>
                      <ScoreBadge score={j.matchScore} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card className="gap-0 py-0" aria-label="Follow-ups" data-testid="followups">
            <div className="flex items-center gap-2 border-b px-5 py-3"><BellRing className="size-4 text-primary" /><h2>Follow-ups</h2>{due.length > 6 && <Link href="/applications?flag=1" className="ml-auto text-xs text-muted-foreground hover:text-foreground">All {due.length} →</Link>}</div>
            {due.length === 0 ? (
              <p className="px-5 py-4 text-sm text-muted-foreground">Nothing to follow up. A flag appears a week after you apply (5 days during interviews) if nothing has changed, or flag any job yourself.</p>
            ) : (
              <ul className="divide-y">
                {due.slice(0, 6).map((f) => {
                  const j = flaggedJobs.get(f.jobId);
                  if (!j) return null;
                  return (
                    <li key={f.jobId} className="space-y-1.5 px-5 py-3">
                      <Link href={`/jobs/${f.jobId}`} className="block text-sm font-medium hover:text-primary">{j.title}</Link>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground"><FollowUpChip compact kind={f.kind} quietDays={f.quietDays} />{j.companyName} · {f.status}</div>
                      <ActionButton url={`/api/applications/${f.jobId}`} body={{ status: f.status, note: FOLLOWED_UP_NOTE }} celebration="followup" label="I followed up" busyLabel="Saving…" variant="outline" testId={`followed-up-${f.jobId}`} />
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
          <Card className="gap-0 py-0" aria-label="Interviews">
            <div className="flex items-center gap-2 border-b px-5 py-3"><CalendarClock className="size-4 text-primary" /><h2>In interviews</h2></div>
            {interviewing.length === 0 ? (
              <p className="px-5 py-4 text-sm text-muted-foreground">No screens or interviews yet. When one is scheduled, set the job&apos;s status and open its interview prep.</p>
            ) : (
              <ul className="divide-y">
                {interviewing.map((a) => (
                  <li key={a.jobId}>
                    <Link href={`/jobs/${a.jobId}#prep`} className="flex items-center justify-between gap-2 px-5 py-3 hover:bg-stone-50">
                      <span className="min-w-0"><span className="block truncate text-sm font-medium">{a.job.title}</span><span className="text-xs text-muted-foreground">{a.job.companyName} · open interview prep</span></span>
                      <AppStatusBadge status={a.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card className="gap-3 p-5">
            <h2>Company feeds</h2>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between"><span className="text-muted-foreground">Companies tracked</span><Link href="/companies" className="font-medium tabular-nums">{companies}</Link></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Verified feeds</span><Link href="/companies?status=verified" className="font-medium tabular-nums">{verified}</Link></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Feeds with errors</span><Link href="/companies?status=errors" className={`font-medium tabular-nums ${errors ? "text-orange-600" : ""}`}>{errors}</Link></div>
            </div>
            <p className="text-xs text-muted-foreground" data-testid="last-refresh">{bulk ? (bulk.running ? `Refreshing now: ${bulk.done} of ${bulk.total}` : `Last refreshed ${new Date(bulk.finishedAt ?? bulk.startedAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} · ${bulk.newJobs} new jobs`) : "Not refreshed yet"}</p>
            {newToday > 0 && <Link href={`/jobs?minScore=60&since=${localDate(since)}`} className="text-xs font-medium text-primary">See {newToday} new good matches →</Link>}
            <Link href="/companies" className={buttonVariants({ variant: "outline", size: "sm", className: "w-full" })}><Building2 /> Manage companies</Link>
          </Card>
        </div>
      </div>
    </div>
  );
}
