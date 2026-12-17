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
  /** Emails about this job (either direction) also count as activity. */
  emails?: { sentAt: Date }[];
}

export interface FollowUp {
  jobId: string;
  status: string;
  quietDays: number;
  dueAfter: number;
}

const DAY = 86_400_000;

/** Whole days between a date and now (never negative). */
export function daysSince(d: Date, now = new Date()): number {
  return Math.max(0, Math.floor((now.getTime() - d.getTime()) / DAY));
}

/** The last time anything happened: applied date, the latest status change/note (a follow-up counts), or a job email. */
export function lastTouch(a: FollowUpInput): Date | null {
  const times = [a.appliedAt, ...a.history.map((h) => h.at), ...(a.emails ?? []).map((e) => e.sentAt)].filter((d): d is Date => Boolean(d)).map((d) => d.getTime());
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

export type FlagKind = "due" | "manual";
export interface FollowUpFlag { jobId: string; kind: FlagKind; status: string; quietDays: number | null }

/** Every flagged application: flagged by hand, or quiet long enough to need a nudge. Hand flags come first. */
export function followUpFlags(apps: (FollowUpInput & { flagged: boolean })[], now = new Date()): FollowUpFlag[] {
  const due = new Map(dueFollowUps(apps, now).map((d) => [d.jobId, d]));
  const out: FollowUpFlag[] = [];
  for (const a of apps) {
    const d = due.get(a.jobId);
    const t = lastTouch(a);
    const quietDays = t ? Math.floor((now.getTime() - t.getTime()) / DAY) : null;
    if (a.flagged) out.push({ jobId: a.jobId, kind: "manual", status: a.status, quietDays });
    else if (d) out.push({ jobId: a.jobId, kind: "due", status: a.status, quietDays: d.quietDays });
  }
  return out.sort((x, y) => (x.kind === y.kind ? (y.quietDays ?? 0) - (x.quietDays ?? 0) : x.kind === "manual" ? -1 : 1));
}
