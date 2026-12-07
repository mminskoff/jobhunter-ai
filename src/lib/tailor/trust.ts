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

/** Attach a review and the issues it implies (blocks for unsafe, a warning for "check"). */
export function applyReview(c: ResumeChange, review: JudgeReview | undefined): ResumeChange {
  const issues = c.issues.filter((i) => !i.message.startsWith("Judge"));
  if (!review) {
    issues.push({ severity: "warn", message: "Judge gave no verdict for this change. Read it yourself." });
    return { ...c, review: undefined, issues };
  }
  if (review.verdict === "unsafe") {
    for (const ch of review.checks.filter((x) => !x.ok)) issues.push({ severity: "block", message: `Judge: ${ch.label.toLowerCase()} failed. ${ch.note}`.trim() });
  } else if (review.verdict === "check") {
    const notes = review.checks.map((x) => x.note).filter(Boolean).join(" ");
    issues.push({ severity: "warn", message: `Judge unsure: ${notes || review.summary}` });
  }
  return { ...c, review, issues };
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
  if (c.editedText !== undefined) return "edited";
  if (c.review?.verdict === "safe" && c.issues.length === 0) return "skim";
  return "read";
}

export const TRUST_ORDER: Record<TrustLevel, number> = { blocked: 0, read: 1, edited: 2, skim: 3, order: 4 };
