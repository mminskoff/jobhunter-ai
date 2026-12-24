/* The Friday review: what happened in the last 7 days, what to let go of, and what comes next. Plain code, no AI.
   A rolling 7 days instead of a calendar week, so it reads the same in every time zone and on any day. */
import { prisma } from "../db";
import { FOLLOWED_UP_NOTE, lastTouch } from "../apps/followups";
import { todayPlan } from "../bounce/lookups";
import type { TodayItem } from "../bounce/types";

const DAY = 86_400_000;
/** After this long with no word, an application is worth letting go of. */
export const LET_GO_AFTER_DAYS = 30;
export const LET_GO_NOTE = "Let go after no reply";
const ANSWERS = ["Offer", "Interviewing", "Recruiter Screen", "Rejected"];
const EMAIL_ANSWERS = { interview: "Interviewing", next_steps: "Recruiter Screen", rejection: "Rejected" } as const;

export interface ReviewJob { jobId: string; title: string; company: string }
export interface WeekReview {
  from: Date;
  sent: ReviewJob[];
  heard: (ReviewJob & { answer: string })[];
  followedUp: number;
  letGo: (ReviewJob & { quietDays: number })[];
  next: TodayItem[];
}

export async function weekReview(now = new Date()): Promise<WeekReview> {
  const from = new Date(now.getTime() - 7 * DAY);
  const during = { gte: from, lte: now };
  const [apps, emails] = await Promise.all([
    prisma.application.findMany({
      where: { status: { not: "Discovered" } },
      include: { history: { orderBy: { at: "desc" } }, job: { select: { title: true, companyName: true, emails: { select: { sentAt: true }, orderBy: { sentAt: "desc" }, take: 1 } } } },
      orderBy: { appliedAt: "desc" },
    }),
    prisma.jobEmail.findMany({ where: { sentAt: during, jobId: { not: null }, kind: { in: Object.keys(EMAIL_ANSWERS) } }, include: { job: { select: { title: true, companyName: true } } } }),
  ]);
  const job = (a: (typeof apps)[number]): ReviewJob => ({ jobId: a.jobId, title: a.job.title, company: a.job.companyName });

  // A stage counts only if the job is still there, so one set by mistake and changed back isn't a reply.
  const heard = new Map<string, WeekReview["heard"][number]>();
  for (const a of apps) {
    if (!ANSWERS.includes(a.status)) continue;
    const reached = a.history.find((h) => h.toStatus === a.status && h.fromStatus !== a.status);
    if (reached && reached.at >= from && reached.at <= now) heard.set(a.jobId, { ...job(a), answer: a.status });
  }
  for (const e of emails) {
    if (e.jobId && e.job && !heard.has(e.jobId)) heard.set(e.jobId, { jobId: e.jobId, title: e.job.title, company: e.job.companyName, answer: EMAIL_ANSWERS[e.kind as keyof typeof EMAIL_ANSWERS] });
  }

  const letGo = apps
    .filter((a) => a.status === "Applied" && !a.flagged)
    .map((a) => ({ ...job(a), touched: lastTouch({ jobId: a.jobId, status: a.status, appliedAt: a.appliedAt, history: a.history, emails: a.job.emails }) }))
    .filter((a) => a.touched && now.getTime() - a.touched.getTime() >= LET_GO_AFTER_DAYS * DAY)
    .map(({ touched, ...a }) => ({ ...a, quietDays: Math.floor((now.getTime() - touched!.getTime()) / DAY) }))
    .sort((x, y) => y.quietDays - x.quietDays);

  return {
    from,
    sent: apps.filter((a) => a.appliedAt && a.appliedAt >= from && a.appliedAt <= now).map(job),
    heard: [...heard.values()].sort((x, y) => ANSWERS.indexOf(x.answer) - ANSWERS.indexOf(y.answer)),
    followedUp: apps.reduce((n, a) => n + a.history.filter((h) => h.note === FOLLOWED_UP_NOTE && h.at >= from && h.at <= now).length, 0),
    letGo,
    next: (await todayPlan(now, new Set(letGo.map((a) => a.jobId)))).slice(0, 3),
  };
}

/** One kind, true line about the week. Good news first, and a quiet week is never a failure. */
export function weekLine(r: Pick<WeekReview, "sent" | "heard" | "followedUp">): string {
  const got = (s: string) => r.heard.some((h) => h.answer === s);
  if (got("Offer")) return "You got an offer. Take a moment to enjoy that.";
  if (got("Interviewing") || got("Recruiter Screen")) return "Someone wants to talk to you. Your work got you there.";
  if (got("Rejected")) return "You got a no this week. That stings, and it's one answer, not a verdict on you.";
  if (r.sent.length) return r.sent.length === 1 ? "You put yourself out there. That takes effort." : `You put yourself out there ${r.sent.length} times. That takes effort.`;
  if (r.followedUp) return "You kept in touch this week. That counts.";
  return "A quiet week is okay. You can start again whenever you're ready.";
}
