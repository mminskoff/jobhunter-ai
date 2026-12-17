/* Application Tracker + Application Assistant. */
import { prisma } from "../db";
import { APPLICATION_STATUSES, type ApplicationStatus } from "../types";
import { parseLocalDate } from "../text";

export const DEFAULT_CHECKLIST = {
  reviewedPosting: false,
  resumeApproved: false,
  resumeExported: false,
  portfolioLinkReady: false,
  coverLetterIfRequired: false,
  workAuthorizationAnswered: false,
  salaryExpectationDecided: false,
  submittedOnCompanySite: false,
};
export const CHECKLIST_LABELS: Record<keyof typeof DEFAULT_CHECKLIST, string> = {
  reviewedPosting: "Read the full posting and match gaps",
  resumeApproved: "Tailored resume approved",
  resumeExported: "PDF/DOCX exported",
  portfolioLinkReady: "Portfolio link ready (mikeyminskoff.com) and relevant case study chosen",
  coverLetterIfRequired: "Cover letter / short answers drafted (if asked)",
  workAuthorizationAnswered: "Work authorization & location questions answered",
  salaryExpectationDecided: "Salary expectation decided",
  submittedOnCompanySite: "Submitted on the company's site (you submit — never automated)",
};

export async function ensureApplication(jobId: string) {
  const existing = await prisma.application.findUnique({ where: { jobId } });
  if (existing) return existing;
  return prisma.application.create({
    data: { jobId, status: "Discovered", checklist: JSON.stringify(DEFAULT_CHECKLIST), history: { create: { toStatus: "Discovered", note: "Tracking started" } } },
  });
}

const BEFORE_APPLIED = new Set<string>(["Discovered", "Interested", "Resume Drafted", "Ready to Apply"]);

export async function setStatus(jobId: string, status: ApplicationStatus, note?: string) {
  if (!APPLICATION_STATUSES.includes(status)) throw new Error(`Unknown status "${status}"`);
  const app = await ensureApplication(jobId);
  if (app.status === status && !note) return app;
  return prisma.application.update({
    where: { id: app.id },
    data: {
      status,
      // Moving back before "Applied" (e.g. it was marked by mistake) clears the date; Rejected/Withdrawn keep it.
      appliedAt: status === "Applied" && !app.appliedAt ? new Date() : BEFORE_APPLIED.has(status) ? null : app.appliedAt,
      history: { create: { fromStatus: app.status, toStatus: status, note: note ?? null } },
    },
  });
}

/** Moves forward only (never downgrades a later status). */
export async function advanceTo(jobId: string, status: ApplicationStatus, note?: string) {
  const app = await ensureApplication(jobId);
  const order = (s: string) => APPLICATION_STATUSES.indexOf(s as ApplicationStatus);
  if (["Rejected", "Withdrawn"].includes(app.status) || order(app.status) >= order(status)) return app;
  return setStatus(jobId, status, note);
}

export async function updateApplication(jobId: string, data: { flagged?: boolean; notes?: string; interviewQuestions?: string; interviewNotes?: string; appliedAt?: string | null; checklist?: Record<string, boolean>; resumeVersionId?: string | null }) {
  const app = await ensureApplication(jobId);
  return prisma.application.update({
    where: { id: app.id },
    data: {
      ...(data.flagged !== undefined ? { flagged: data.flagged } : {}),
      ...(data.notes !== undefined ? { notes: data.notes } : {}),
      ...(data.interviewQuestions !== undefined ? { interviewQuestions: data.interviewQuestions } : {}),
      ...(data.interviewNotes !== undefined ? { interviewNotes: data.interviewNotes } : {}),
      ...(data.appliedAt !== undefined ? { appliedAt: data.appliedAt ? parseLocalDate(data.appliedAt) : null } : {}),
      ...(data.checklist ? { checklist: JSON.stringify({ ...JSON.parse(app.checklist || "{}"), ...data.checklist }) } : {}),
      ...(data.resumeVersionId !== undefined ? { resumeVersionId: data.resumeVersionId } : {}),
    },
  });
}

/**
 * Future browser-assisted applying: providers implement this, and MUST stop for user approval before final submission.
 * Version 1 ships no implementation — applications are prepared, never submitted automatically.
 */
export interface ApplicationAutomationProvider {
  id: "greenhouse" | "lever" | "ashby";
  canAssist(applyUrl: string): boolean;
  /** Fill fields in a visible browser; must never solve CAPTCHAs or bypass sign-in. */
  prefill(input: { applyUrl: string; resumePath: string; profile: unknown }): Promise<{ filled: string[]; needsUser: string[] }>;
  /** Called only after explicit user approval in the UI. */
  submitAfterApproval(approvalToken: string): Promise<never>;
}
