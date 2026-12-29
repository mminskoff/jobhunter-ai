/* What Bounce can look up. Read-only and free, and always through `prisma`, which only ever opens the current person's own database. */
import type { Job } from "@prisma/client";
import { prisma } from "../db";
import { loadFollowUpFlags } from "../apps/flags";
import { daysSince } from "../apps/followups";
import { buildJobOrder, buildJobWhere, parseFilters, withMyLevels } from "../jobs/filter";
import { listJobs, type JobRow } from "../jobs/list";
import { groupRepeats, repeatNote, type Grouped } from "../jobs/repeats";
import { getAbout } from "../profile/about";
import { getProfile } from "../profile/store";
import { searchSummary } from "../profiles/search";
import { getSettings } from "../settings";
import { stripBold } from "../text";
import type { MatchResult, RemoteType } from "../types";
import type { AppRow, JobCard, JobFull, TodayItem } from "./types";

const DAY = 86_400_000;
const NOT_STARTED = ["Discovered", "Interested"];
/** Furthest along first. "Discovered" isn't an application yet. */
export const STAGES = ["Offer", "Interviewing", "Recruiter Screen", "Applied", "Ready to Apply", "Resume Drafted", "Interested", "Rejected", "Withdrawn"];

function matchOf(j: Pick<Job, "matchJson">): Partial<MatchResult> {
  try { return j.matchJson ? (JSON.parse(j.matchJson) as MatchResult) : {}; } catch { return {}; }
}
/** Drops the summary lines ("Signature strengths: …") and keeps the plain items. */
const plain = (xs: string[] | undefined) => (xs ?? []).filter((x) => !x.includes(": "));

function card(j: Job): JobCard {
  return {
    id: j.id, title: j.title, company: j.companyName, location: j.location, remoteType: j.remoteType as RemoteType,
    salaryMin: j.salaryMin, salaryMax: j.salaryMax, payPeriod: j.payPeriod, currency: j.currency, score: j.matchScore,
    have: plain(matchOf(j).matching).slice(0, 8),
  };
}

/** The full cards for these jobs, in the same order. */
async function cards(groups: Grouped<JobRow>[]): Promise<JobCard[]> {
  const full = new Map((await prisma.job.findMany({ where: { id: { in: groups.map((g) => g.job.id) } } })).map((j) => [j.id, j]));
  return groups.flatMap(({ job, repeats }) => {
    const j = full.get(job.id);
    return j ? [{ ...card(j), also: repeatNote(job, repeats) ?? undefined }] : [];
  });
}

export interface JobSearch { q?: string; remote?: "remote" | "hybrid" | "onsite"; location?: string; minPay?: number; sort?: "score" | "newest" | "salary"; limit?: number }

/** Saved jobs by company or title, whatever their stage and even if the Jobs page hides them. For when someone names one. */
export async function findSaved(q: string, limit = 5): Promise<JobCard[]> {
  const name = q.trim();
  if (name.length < 2) return [];
  const posts = await listJobs({ OR: [{ companyName: { contains: name } }, { title: { contains: name } }] }, [{ discoveredAt: "desc" }]);
  // Open posts go first when choosing which one to show, so a closed post never hides an open one.
  const closed = (j: JobRow) => Number(j.listingStatus === "closed");
  const jobs = groupRepeats([...posts].sort((a, b) => closed(a) - closed(b)));
  return cards(jobs.sort((a, b) => b.job.discoveredAt.getTime() - a.job.discoveredAt.getTime()).slice(0, limit));
}

/** Open jobs that fit what they're looking for and that they haven't started on, best first. The same job shows once, like on the Jobs page. */
export async function findJobs(s: JobSearch = {}): Promise<JobCard[]> {
  const settings = await getSettings();
  const narrowed = Boolean(s.q || s.remote || s.location || s.minPay);
  const f = withMyLevels({ ...parseFilters({}), q: s.q, remote: s.remote, location: s.location, minSalary: s.minPay, sort: s.sort ?? "score", minScore: narrowed ? undefined : 60 }, settings.track.levels);
  // Group before leaving out what they've started, so a job they applied to doesn't come back as its post in another city.
  const fresh = groupRepeats(await listJobs(buildJobWhere(f), buildJobOrder(f))).filter(({ job }) => NOT_STARTED.includes(job.application?.status ?? "Discovered"));
  return cards(fresh.slice(0, Math.min(10, Math.max(1, s.limit ?? 5))));
}

export async function getJob(id: string): Promise<JobFull | null> {
  const j = await prisma.job.findUnique({ where: { id }, include: { application: { select: { status: true } } } });
  if (!j) return null;
  const m = matchOf(j);
  return { ...card(j), missing: (m.missing ?? []).slice(0, 8), unknown: (m.unknowns ?? []).slice(0, 5), status: j.application?.status ?? null };
}

/** The posting and their own notes, for the AI only. */
export async function jobText(id: string) {
  const j = await prisma.job.findUnique({ where: { id }, select: { description: true, applyUrl: true, application: { select: { notes: true, interviewNotes: true, interviewQuestions: true, appliedAt: true } } } });
  if (!j) return null;
  return {
    posting: j.description.slice(0, 7000),
    appliedOn: j.application?.appliedAt?.toDateString() ?? null,
    theirNotes: [j.application?.notes, j.application?.interviewNotes, j.application?.interviewQuestions].filter(Boolean).join("\n\n").slice(0, 3000),
  };
}

export async function myApplications(): Promise<{ stage: string; items: AppRow[] }[]> {
  const [apps, flags] = await Promise.all([
    prisma.application.findMany({ where: { status: { not: "Discovered" } }, include: { job: { select: { title: true, companyName: true } } }, orderBy: { updatedAt: "desc" }, take: 200 }),
    loadFollowUpFlags(),
  ]);
  const flagged = new Map(flags.map((f) => [f.jobId, f]));
  const rows: AppRow[] = apps.map((a) => {
    const flag = flagged.get(a.jobId);
    const quiet = flag?.quietDays;
    return {
      jobId: a.jobId, title: a.job.title, company: a.job.companyName, status: a.status, due: Boolean(flag),
      note: flag ? (quiet ? `Quiet for ${quiet} day${quiet === 1 ? "" : "s"}, time to follow up` : "Flagged to follow up") : a.appliedAt ? `Applied ${ago(a.appliedAt)}` : "",
    };
  });
  return STAGES.map((stage) => ({ stage, items: rows.filter((r) => r.status === stage) })).filter((s) => s.items.length);
}
function ago(d: Date): string {
  const n = daysSince(d);
  return n === 0 ? "today" : n === 1 ? "yesterday" : `${n} days ago`;
}

const when = (d: Date) => d.toLocaleString("en-US", { weekday: "long", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** A short plan, most pressing first: calls this week, follow-ups, applications that are ready, then new matches.
    `skip` leaves out follow-ups on jobs that are being let go of. */
export async function todayPlan(now = new Date(), skip?: Set<string>): Promise<TodayItem[]> {
  const [calls, allFlags, ready, matches] = await Promise.all([
    prisma.jobEmail.findMany({ where: { meetingStart: { gte: now, lte: new Date(now.getTime() + 7 * DAY) }, kind: { not: "canceled" } }, include: { job: { select: { title: true, companyName: true } } }, orderBy: { meetingStart: "asc" } }),
    loadFollowUpFlags(),
    prisma.application.findMany({ where: { status: "Ready to Apply" }, include: { job: { select: { title: true, companyName: true } } }, take: 2 }),
    findJobs({ limit: 2 }),
  ]);
  const flags = allFlags.filter((f) => !skip?.has(f.jobId));
  const seen = new Set<string>();
  const items: TodayItem[] = [];
  for (const c of calls) {
    const key = `${c.jobId}|${c.meetingStart!.getTime()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({ kind: "call", title: `Get ready for your ${c.job?.companyName ?? c.fromName} call`, note: when(c.meetingStart!), jobId: c.jobId });
  }
  const names = new Map((await prisma.job.findMany({ where: { id: { in: flags.slice(0, 2).map((f) => f.jobId) } }, select: { id: true, title: true, companyName: true } })).map((j) => [j.id, j]));
  for (const f of flags.slice(0, 2)) {
    const j = names.get(f.jobId);
    if (j) items.push({ kind: "followup", title: `Follow up with ${j.companyName}`, note: `${j.title}${f.quietDays ? `. Quiet for ${f.quietDays} day${f.quietDays === 1 ? "" : "s"}` : ""}`, jobId: j.id, status: f.status });
  }
  for (const a of ready) items.push({ kind: "ready", title: `Apply to ${a.job.companyName}`, note: `${a.job.title}. Your application is ready`, jobId: a.jobId });
  for (const m of matches) items.push({ kind: "match", title: `Look at ${m.company}`, note: `${m.title}. Match score ${m.score}`, jobId: m.id });
  return items.slice(0, 5);
}

/** Work history and goals, without contact details or anything they'd put on a form. */
export async function myProfile() {
  const [p, about, settings] = await Promise.all([getProfile(), getAbout(), getSettings()]);
  const text = (f: { text: string }) => stripBold(f.text);
  return {
    lookingFor: searchSummary(settings),
    inTheirWords: { bio: about.bio.slice(0, 2000), wants: about.lookingFor.slice(0, 1500) },
    resume: p && {
      name: p.contact.name, headline: p.contact.headline, summary: text(p.summary),
      jobs: p.employers.map((e) => ({ employer: e.name, dates: e.dates, roles: e.roles.map((r) => ({ title: r.title, team: r.unit, did: r.bullets.map(text) })) })),
      earlier: p.earlier.map((e) => `${e.title}, ${e.company} (${e.dates})`),
      skills: p.skills.map((s) => `${s.label}: ${text(s.fact)}`),
      education: p.education.map(text),
    },
  };
}
