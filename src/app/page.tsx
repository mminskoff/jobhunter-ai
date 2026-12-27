import Link from "next/link";
import { BriefcaseBusiness, Clock, Send, Target, type LucideIcon } from "lucide-react";
import { prisma } from "@/lib/db";
import { buttonVariants } from "@/components/ui/button";
import { AppStatusBadge, FollowUpChip, ScoreBadge, money } from "@/components/common";
import { getProfile, getProfileMeta } from "@/lib/profile/store";
import type { TodayItem } from "@/lib/bounce/types";
import { buildJobWhere, parseFilters, withMyLevels } from "@/lib/jobs/filter";
import { listJobs } from "@/lib/jobs/list";
import { hideRepeats } from "@/lib/jobs/repeats";
import { FOLLOWED_UP_NOTE } from "@/lib/apps/followups";
import { loadFollowUpFlags } from "@/lib/apps/flags";
import { ActionButton } from "@/components/client";
import { companiesWithContacts, contactsByCompany } from "@/lib/companies/connections";
import { fundingByCompany } from "@/lib/companies/funding";
import { ContactsBadge, FundingBadge } from "@/components/signals";
import { getSettings } from "@/lib/settings";
import { searchSummary } from "@/lib/profiles/search";
import { jobNoun } from "@/lib/profiles/track";
import { APPLIED_STATUSES } from "@/lib/types";
import { weekLine, weekReview } from "@/lib/review/week";
import { SearchNow } from "@/components/search-now";
import { currentProfileId, hostedMode, otherProfiles } from "@/lib/profiles/registry";

export const dynamic = "force-dynamic";

const PIPELINE = ["Interested", "Resume Drafted", "Ready to Apply", "Applied", "Recruiter Screen", "Interviewing", "Offer"] as const;

export default async function Overview({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const settings = await getSettings();
  // Same rules as the Jobs page (their roles, places and levels, still open), so the numbers match.
  const mine = (x: Record<string, string>) => withMyLevels(parseFilters(x), settings.track.levels);
  const noun = jobNoun(settings);
  const looking = searchSummary(settings);
  const general = settings.track.kind === "general";
  // Job email is only for your own profile on this Mac (never the tester copy).
  const profileId = await currentProfileId();
  const showMail = !hostedMode() && profileId === "default";
  const fullName = (await getProfile())?.contact.name || otherProfiles().find((p) => p.id === profileId)?.name || "";
  const firstName = fullName.trim().split(/\s+/)[0];
  const [posts, applied, meta, byStatus] = await Promise.all([
    listJobs(buildJobWhere(mine({}))),
    prisma.application.count({ where: { status: { in: APPLIED_STATUSES } } }),
    getProfileMeta(),
    prisma.application.groupBy({ by: ["status"], _count: true }),
  ]);
  // The same job posted in several cities counts once, the same way the Jobs page does it.
  const jobs = hideRepeats(posts).length;
  const high = hideRepeats(posts.filter((j) => (j.matchScore ?? 0) >= 75)).length;
  const good = hideRepeats(posts.filter((j) => (j.matchScore ?? 0) >= 60));
  /** Jobs scoring 60+ that they haven't started on yet, best first. */
  const nextBest = good.filter((j) => ["Discovered", "Interested"].includes(j.application?.status ?? "Discovered"));
  const top = nextBest.slice(0, 5);
  const active = await prisma.application.findMany({
    where: { status: { in: ["Applied", "Recruiter Screen", "Interviewing"] } },
    include: { history: { select: { at: true } }, job: { select: { title: true, companyName: true } } },
  });
  const [due, week] = await Promise.all([loadFollowUpFlags(), weekReview()]);
  const flaggedJobs = new Map((await prisma.job.findMany({ where: { id: { in: due.map((d) => d.jobId) } }, select: { id: true, title: true, companyName: true } })).map((j) => [j.id, j]));
  const latestEmails = await prisma.jobEmail.findMany({ orderBy: { sentAt: "desc" }, take: 3, include: { job: { select: { id: true, title: true, companyName: true } } } });
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const newToday = hideRepeats(posts.filter((j) => (j.matchScore ?? 0) >= 60 && j.discoveredAt >= since)).length;
  // Referral leads: strong matches you haven't applied to, at companies where you know someone.
  const [knownCompanies, funding] = await Promise.all([companiesWithContacts(), fundingByCompany()]);
  const leads = nextBest.filter((j) => (j.matchScore ?? 0) >= 75 && knownCompanies.includes(j.companyName)).slice(0, 4);
  const contacts = await contactsByCompany([...top, ...leads].map((j) => j.companyName));
  const interviewing = active.filter((a) => a.status !== "Applied");
  const countOf = (s: string) => byStatus.find((c) => c.status === s)?._count ?? 0;
  const [next, ...later] = week.next;
  const then = later.filter((t, i) => t.title !== next?.title && later.findIndex((o) => o.title === t.title) === i);
  const restDue = due.filter((d) => d.jobId !== (next?.kind === "followup" ? next.jobId : null) && flaggedJobs.has(d.jobId));
  const stages = PIPELINE.filter((s) => countOf(s) > 0);
  const searchHref = general ? "/looking-for" : "/settings#search-terms";
  return (
    <div className="mx-auto max-w-4xl space-y-10">
      <header className="space-y-5">
        <h1>{firstName ? `Hi, ${firstName}` : "Overview"}</h1>
        <ul className={`grid grid-cols-2 gap-x-3 gap-y-5 xl:gap-x-0 xl:divide-x xl:border-y xl:py-4 ${newToday > 0 ? "xl:grid-cols-4" : "xl:grid-cols-3"}`} aria-label="Your numbers">
          <BigCount n={jobs} label={`open ${noun} jobs`} href="/jobs" icon={BriefcaseBusiness} color="bg-info-soft text-info" />
          <BigCount n={high} label="strong matches" href="/jobs?minScore=75" icon={Target} color="bg-primary/10 text-primary" />
          <BigCount n={applied} label="applied" href="/applications?applied=all" icon={Send} color="bg-success-soft text-success" />
          {newToday > 0 && <BigCount n={newToday} label="new today" href={`/jobs?minScore=60&since=${since.toISOString()}`} icon={Clock} color="bg-warning-soft text-warning" />}
        </ul>
        <div className="flex flex-wrap items-baseline gap-x-2 text-sm text-muted-foreground" data-testid="looking-for">
          <p className="min-w-0">Looking for <span className="text-foreground">{looking.roles}</span>{looking.details && <>. {looking.details}</>}</p>
          <Link href={searchHref} className="font-medium text-primary hover:underline">Change<span className="sr-only"> what you&apos;re looking for</span></Link>
        </div>
      </header>

      {(sp.welcome || sp.updated || (general && jobs === 0)) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-muted px-5 py-4" data-testid="welcome-banner">
          <div>
            <div className="text-[15px]/6 font-semibold">{sp.welcome ? "You're all set. Your first search is running." : sp.updated ? "Saved. We're searching with your new choices." : `No ${noun} jobs yet.`}</div>
            <p className="text-[13px]/5 text-muted-foreground">New matches show up here as they&apos;re found and scored. This can take a few minutes.</p>
          </div>
          <SearchNow watch label="Search again" />
        </div>
      )}

      {/* The one card on the page: a single thing to do next. */}
      <section aria-label="Do this next" className="rounded-2xl border p-5 sm:p-6" data-testid="do-next">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
          <div className="min-w-0">
            <p className="text-[13px]/5 text-muted-foreground">Do this next</p>
            <h2 className="mt-1 text-lg">{next ? next.title : meta?.sourceFile ? "You're all caught up" : "Add your resume"}</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">{next ? next.note : meta?.sourceFile ? "Look through your jobs, or take the rest of the day off." : "We use it to score jobs and to tailor what you send."}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {next?.kind === "followup" && next.jobId && <ActionButton url={`/api/applications/${next.jobId}`} body={{ status: next.status, note: FOLLOWED_UP_NOTE }} celebration="followup" label="I followed up" busyLabel="Saving…" variant="secondary" className="h-9 px-4" testId={`followed-up-${next.jobId}`} />}
            <Link href={next ? nextHref(next) : meta?.sourceFile ? "/jobs" : "/profile#resume"} className={buttonVariants()}>{next ? NEXT_LABEL[next.kind] : meta?.sourceFile ? "See jobs" : "Add resume"}</Link>
          </div>
        </div>
        {then.length > 0 && (
          <p className="mt-4 border-t pt-4 text-sm text-muted-foreground">Then: {then.map((t, i) => <span key={`${t.kind}-${t.jobId}-${i}`}>{i > 0 && ", "}<Link href={nextHref(t)} className="text-foreground underline-offset-4 hover:underline">{t.title.charAt(0).toLowerCase() + t.title.slice(1)}</Link></span>)}</p>
        )}
      </section>

      <Rows title="Best jobs for you" more={good.length > 0 && <Link href="/jobs?minScore=60" className={MORE}>See all {good.length}</Link>}>
        {top.length === 0 ? (
          <li className="py-4 text-sm text-muted-foreground">
            No scored jobs yet. {general ? <Link className="text-primary underline" href="/settings#job-sources">Search for jobs</Link> : <Link className="text-primary underline" href="/companies">Refresh company feeds</Link>} or <Link className="text-primary underline" href="/jobs/new">add a job</Link>.
          </li>
        ) : top.map((j) => (
          <Row key={j.id} href={`/jobs/${j.id}`} title={j.title} note={[j.companyName, j.location ?? "Location unknown", j.salaryMin || j.salaryMax ? money(j.salaryMin, j.salaryMax, j.payPeriod, j.currency) : ""].filter(Boolean).join(" · ")}
            extra={(funding.has(j.companyName) || contacts.has(j.companyName)) && <span className="mt-1.5 flex flex-wrap gap-1">{funding.has(j.companyName) && <FundingBadge f={funding.get(j.companyName)!} />}{contacts.has(j.companyName) && <ContactsBadge n={contacts.get(j.companyName)!.length} />}</span>}>
            <ScoreBadge score={j.matchScore} />
          </Row>
        ))}
      </Rows>

      {stages.length > 0 && (
        <section aria-label="Pipeline">
          <SectionTitle title="Your applications" more={<Link href="/applications" className={MORE}>Open tracker</Link>} />
          <ul className="flex flex-wrap gap-x-6 gap-y-2 border-t py-4 text-sm text-muted-foreground">
            {stages.map((s) => <Count key={s} n={countOf(s)} label={s} href={`/applications?status=${encodeURIComponent(s)}`} />)}
          </ul>
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-t pt-4 text-sm" data-testid="week-card">
            <p>{weekLine(week)} <span className="text-muted-foreground">Last 7 days: {week.sent.length} sent, {week.heard.length} heard back{week.letGo.length > 0 && `, ${week.letGo.length} okay to let go`}.</span></p>
            <Link href="/review" className={MORE}>Friday review</Link>
          </div>
        </section>
      )}

      {/* These only show up when there is something in them. */}
      <div className="grid gap-10 *:min-w-0 empty:hidden md:grid-cols-2">
        {interviewing.length > 0 && (
          <Rows title="In interviews">
            {interviewing.map((a) => <Row key={a.jobId} href={`/jobs/${a.jobId}#prep`} title={a.job.companyName} note={a.job.title}><AppStatusBadge status={a.status} /></Row>)}
          </Rows>
        )}
        {restDue.length > 0 && (
          <Rows title="Follow-ups" testId="followups" more={restDue.length > 4 && <Link href="/applications?flag=1" className={MORE}>See all {due.length}</Link>}>
            {restDue.slice(0, 4).map((f) => {
              const j = flaggedJobs.get(f.jobId)!;
              return <Row key={f.jobId} href={`/jobs/${f.jobId}`} title={j.companyName} note={j.title}><FollowUpChip compact kind={f.kind} quietDays={f.quietDays} /></Row>;
            })}
          </Rows>
        )}
        {leads.length > 0 && (
          <Rows title="People you know" testId="referral-leads">
            {leads.map((j) => <Row key={j.id} href={`/jobs/${j.id}`} title={j.companyName} note={j.title}><span className="text-[13px]/5 text-muted-foreground">You know {contacts.get(j.companyName)?.length ?? 0}</span></Row>)}
          </Rows>
        )}
        {showMail && latestEmails.length > 0 && (
          <Rows title="Latest job email" testId="latest-emails" more={<Link href="/inbox" className={MORE}>Inbox</Link>}>
            {latestEmails.map((e) => <Row key={e.id} href={e.job ? `/jobs/${e.job.id}#emails` : "/inbox"} title={e.subject || "(no subject)"} note={[e.job?.companyName ?? e.fromName, EMAIL_KIND[e.kind]].filter(Boolean).join(" · ")}><span className="text-[13px]/5 text-muted-foreground tabular-nums">{e.sentAt.toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span></Row>)}
          </Rows>
        )}
      </div>
    </div>
  );
}

const MORE = "shrink-0 text-sm font-medium text-primary hover:underline";
const EMAIL_KIND: Record<string, string> = { interview: "Interview", canceled: "Canceled", rejection: "Rejection", next_steps: "Next steps", applied: "Application received" };
const NEXT_LABEL: Record<TodayItem["kind"], string> = { call: "Get ready", followup: "Open the job", ready: "Finish applying", match: "See the job" };
const nextHref = (t: TodayItem) => (!t.jobId ? "/inbox" : t.kind === "call" ? `/jobs/${t.jobId}#prep` : `/jobs/${t.jobId}`);

/** One of the big numbers at the top. The color only tells them apart; the words say what each one is. */
function BigCount({ n, label, href, icon: Icon, color }: { n: number; label: string; href: string; icon: LucideIcon; color: string }) {
  return (
    <li className="min-w-0 xl:px-4 xl:first:pl-0 xl:last:pr-0">
      <Link href={href} className="group flex items-start gap-3 rounded-lg">
        <span className={`grid size-9 shrink-0 place-items-center rounded-full ${color}`} aria-hidden><Icon className="size-5" /></span>
        <span className="min-w-0">
          <span className="block text-[32px] leading-9 font-semibold tracking-[-0.03em] tabular-nums">{n}</span>{" "}
          <span className="block text-sm text-muted-foreground group-hover:text-foreground group-hover:underline group-hover:underline-offset-4">{label}</span>
        </span>
      </Link>
    </li>
  );
}

function Count({ n, label, href }: { n: number; label: string; href: string }) {
  return <li><Link href={href} className="hover:text-foreground"><span className="font-semibold text-foreground tabular-nums">{n}</span> {label}</Link></li>;
}

function SectionTitle({ title, more }: { title: string; more?: React.ReactNode }) {
  return <div className="flex items-baseline justify-between gap-4 pb-3"><h2>{title}</h2>{more}</div>;
}

/** A titled list of plain rows with thin lines between them, used instead of a card. */
function Rows({ title, more, testId, children }: { title: string; more?: React.ReactNode; testId?: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} data-testid={testId}>
      <SectionTitle title={title} more={more} />
      <ul className="divide-y border-t">{children}</ul>
    </section>
  );
}

function Row({ href, title, note, extra, children }: { href: string; title: string; note: string; extra?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <li>
      <Link href={href} className="group flex items-center justify-between gap-4 py-4">
        <span className="min-w-0">
          <span className="block truncate text-[15px]/6 font-medium group-hover:underline group-hover:underline-offset-4">{title}</span>
          <span className="block truncate text-sm text-muted-foreground">{note}</span>
          {extra}
        </span>
        <span className="shrink-0">{children}</span>
      </Link>
    </li>
  );
}
