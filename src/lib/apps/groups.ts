/* How the Applications page sorts jobs into groups: whoever is talking to you first, then the ones you're waiting on. */
import { APPLICATION_STATUSES } from "../types";

export const CLOSED_STATUSES = ["Rejected", "Withdrawn"];
export const OPEN_STATUSES = APPLICATION_STATUSES.filter((s) => s !== "Discovered" && !CLOSED_STATUSES.includes(s));

export const APP_GROUPS = [
  { title: "Talking with you", statuses: ["Offer", "Interviewing", "Recruiter Screen"] },
  { title: "Waiting to hear back", statuses: ["Applied"] },
  { title: "Getting ready to apply", statuses: ["Ready to Apply", "Resume Drafted", "Interested"] },
  { title: "Closed", statuses: CLOSED_STATUSES },
  { title: "Not started", statuses: ["Discovered"] },
];

/** Keeps the order inside each group and leaves out empty ones. */
export function groupApplications<T extends { status: string }>(apps: T[]): { title: string; apps: T[] }[] {
  return APP_GROUPS.map((g) => ({ title: g.title, apps: apps.filter((a) => g.statuses.includes(a.status)) })).filter((g) => g.apps.length > 0);
}

/** People see "Not started" for a job they haven't touched, the same as on the Jobs page. */
export const stageLabel = (s: string) => (s === "Discovered" ? "Not started" : s);
