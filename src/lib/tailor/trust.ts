/* Turns judge verdicts into a trust level per change. Pure: safe to import in client components. */
import type { JudgeReview, ResumeChange } from "../types";

export const CRITERIA = [
  { key: "supported", label: "Backed by your resume" },
  { key: "rightRole", label: "Credited to the right job" },
  { key: "metricsExact", label: "Numbers exact" },
  { key: "noInflation", label: "No inflated ownership or scope" },
  { key: "meaningKept", label: "Same meaning" },
] as const;

type RawVerdict = {
  verdict: "safe" | "check" | "unsafe";
  jobFit: number;
  summary: string;
} & Record<(typeof CRITERIA)[number]["key"], { ok: boolean; note: string }>;

export function toReview(v: RawVerdict, model: string): JudgeReview {
  const checks = CRITERIA.map((c) => ({ key: c.key, label: c.label, ok: Boolean(v[c.key]?.ok), note: v[c.key]?.note ?? "" }));
  // A failed criterion always means unsafe, whatever verdict the judge picked.
  const verdict = checks.some((c) => !c.ok) ? "unsafe" : v.verdict;
  const jobFit = Math.min(5, Math.max(1, Math.round(Number(v.jobFit) || 1)));
  return { verdict, checks, jobFit, summary: v.summary, model };
}

const nonJudge = (c: ResumeChange) => c.issues.filter((i) => !i.message.startsWith("Judge"));

/** Issues a review implies: blocks for unsafe, one warning for "check", one warning when there is no verdict. */
export function reviewIssues(review: JudgeReview | undefined): ResumeChange["issues"] {
  if (!review) return [{ severity: "warn", message: "Judge gave no verdict for this change. Read it yourself." }];
  if (review.verdict === "unsafe")
    return review.checks.filter((x) => !x.ok).map((ch) => ({ severity: "block" as const, message: `Judge: ${ch.label.toLowerCase()} failed. ${ch.note}`.trim() }));
  if (review.verdict === "check") {
    const notes = review.checks.map((x) => x.note).filter(Boolean).join(" ");
    return [{ severity: "warn", message: `Judge unsure: ${notes || review.summary}` }];
  }
  return [];
}

/** The review that applies to the wording currently shown, if any. */
export function activeReview(c: ResumeChange): JudgeReview | undefined {
  if (c.editedText === undefined) return c.review;
  return c.editReview && c.editReview.forText === c.editedText ? c.editReview : undefined;
}

/** Attach a review of the wording currently shown (proposed, or the user's edit) and the issues it implies. */
export function applyReview(c: ResumeChange, review: JudgeReview | undefined): ResumeChange {
  const issues = [...nonJudge(c), ...reviewIssues(review)];
  if (c.editedText === undefined) return { ...c, review, issues };
  return { ...c, editReview: review ? { ...review, forText: c.editedText } : undefined, issues };
}

/** Re-derive judge issues after deterministic re-checks (edit, restore). */
export function reapplyReview(c: ResumeChange): ResumeChange {
  const r = activeReview(c);
  if (!r && c.editedText !== undefined) return { ...c, issues: nonJudge(c) }; // edited, not judged yet
  if (!r && !c.review) return c; // never judged (deterministic or user-created)
  return { ...c, issues: [...nonJudge(c), ...reviewIssues(r)] };
}

export type TrustLevel = "blocked" | "read" | "edited" | "skim" | "order";

/**
 * skim    judge says safe and no other check raised anything
 * read    judge unsure, missing, or a deterministic warning
 * edited  you changed the wording after the judge looked; it judged the AI's version, not yours
 * blocked something failed and you haven't confirmed it
 * order   reorder only; text unchanged
 */
export function trustLevel(c: ResumeChange): TrustLevel {
  if (c.kind === "reordered" || c.kind === "skills") return "order";
  const blocked = c.issues.some((i) => i.severity === "block") && !c.userConfirmed;
  if (blocked) return "blocked";
  const r = activeReview(c);
  if (c.editedText !== undefined && !r) return "edited";
  if (r?.verdict === "safe" && c.issues.length === 0) return "skim";
  return "read";
}

export const TRUST_ORDER: Record<TrustLevel, number> = { blocked: 0, read: 1, edited: 2, skim: 3, order: 4 };
