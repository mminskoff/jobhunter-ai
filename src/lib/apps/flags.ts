/* Loads follow-up flags for the whole app: hand-flagged applications plus ones quiet long enough to nudge. */
import { prisma } from "../db";
import { FOLLOW_UP_AFTER_DAYS, followUpFlags, type FollowUpFlag } from "./followups";

export async function loadFollowUpFlags(): Promise<FollowUpFlag[]> {
  const apps = await prisma.application.findMany({
    where: { OR: [{ flagged: true }, { status: { in: Object.keys(FOLLOW_UP_AFTER_DAYS) } }] },
    select: {
      jobId: true, status: true, appliedAt: true, flagged: true,
      history: { select: { at: true } },
      job: { select: { emails: { select: { sentAt: true }, orderBy: { sentAt: "desc" }, take: 1 } } },
    },
  });
  return followUpFlags(apps.map((a) => ({ ...a, emails: a.job.emails })));
}

export async function followUpFlagMap(): Promise<Map<string, FollowUpFlag>> {
  return new Map((await loadFollowUpFlags()).map((f) => [f.jobId, f]));
}
