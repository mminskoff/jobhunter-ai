/* Follow-up reminders: which applications have gone quiet long enough that a short check-in makes sense. */

/** Days of silence before a nudge, per stage. Offers and closed applications never need one. */
export const FOLLOW_UP_AFTER_DAYS: Record<string, number> = {
  Applied: 7,
  "Recruiter Screen": 5,
  Interviewing: 5,
};

export const FOLLOWED_UP_NOTE = "Followed up";

export interface FollowUpInput {
  jobId: string;
  status: string;
  appliedAt: Date | null;
  history: { at: Date }[];
}

export interface FollowUp {
  jobId: string;
  status: string;
  quietDays: number;
  dueAfter: number;
}

const DAY = 86_400_000;

/** The last time anything happened: applied date or the latest status change/note (a follow-up counts). */
export function lastTouch(a: FollowUpInput): Date | null {
  const times = [a.appliedAt, ...a.history.map((h) => h.at)].filter((d): d is Date => Boolean(d)).map((d) => d.getTime());
  return times.length ? new Date(Math.max(...times)) : null;
}

export function dueFollowUps(apps: FollowUpInput[], now = new Date()): FollowUp[] {
  const out: FollowUp[] = [];
  for (const a of apps) {
    const after = FOLLOW_UP_AFTER_DAYS[a.status];
    const t = lastTouch(a);
    if (!after || !t) continue;
    const quietDays = Math.floor((now.getTime() - t.getTime()) / DAY);
    if (quietDays >= after) out.push({ jobId: a.jobId, status: a.status, quietDays, dueAfter: after });
  }
  return out.sort((x, y) => y.quietDays - x.quietDays);
}
