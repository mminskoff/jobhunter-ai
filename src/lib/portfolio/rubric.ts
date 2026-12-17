/* The case-study rubric and ranking math. Pure (no database), so the job page can show the breakdown. */

export const RUBRIC = [
  { key: "problem", weight: 30, label: "Same problem", question: "Does the job's main problem look like the problem this case study solved?" },
  { key: "mustHaves", weight: 25, label: "Their must-haves", question: "Does it show the skills and experience the posting requires?" },
  { key: "level", weight: 20, label: "Right level", question: "Does the scope (reach, leadership, ambiguity) match the job's level?" },
  { key: "industry", weight: 15, label: "Same industry", question: "Is it in the same industry or kind of product?" },
  { key: "recentImpact", weight: 10, label: "Recent, with numbers", question: "Is it recent, with measured results?" },
] as const;
export type RubricKey = (typeof RUBRIC)[number]["key"];

/** Sends needed before a case study's own results move its score. */
export const MIN_SENDS_FOR_RESULTS = 5;

export interface Rating { slug: string; problem: number; mustHaves: number; level: number; industry: number; recentImpact: number; why: string }

export interface ScoredCase {
  slug: string; title: string; url: string; tags: string;
  scores: Record<RubricKey, number>; rubricTotal: number; resultsAdjust: number; total: number; why: string;
}
export interface PicksResult { picks: ScoredCase[]; others: ScoredCase[]; gap: string }
export function rubricTotal(s: Record<RubricKey, number>): number {
  return Math.round(RUBRIC.reduce((sum, r) => sum + (Math.max(0, Math.min(10, s[r.key])) / 10) * r.weight, 0));
}

export interface CaseResult { slug: string; sent: number; positive: number }

/** Up to ±10 points once a case study has enough sends: better-than-average screen rate adds, worse subtracts. */
export function resultsAdjust(r: CaseResult | undefined, overallRate: number): number {
  if (!r || r.sent < MIN_SENDS_FOR_RESULTS) return 0;
  return Math.max(-10, Math.min(10, Math.round((r.positive / r.sent - overallRate) * 20)));
}

type CaseRow = { slug: string; title: string; url: string; tags: string };

/** Turns model ratings into the ranked result. Unknown slugs are dropped; case studies the model skipped score 0. */
export function rankCases(cases: CaseRow[], ratings: Rating[], gap: string, results?: { bySlug: Map<string, CaseResult>; overallRate: number }): PicksResult {
  const bySlug = new Map(ratings.map((r) => [r.slug, r]));
  const scored: ScoredCase[] = cases.map((c) => {
    const r = bySlug.get(c.slug);
    const scores = Object.fromEntries(RUBRIC.map((k) => [k.key, r ? r[k.key] : 0])) as Record<RubricKey, number>;
    const base = rubricTotal(scores);
    const adj = results ? resultsAdjust(results.bySlug.get(c.slug), results.overallRate) : 0;
    return { ...c, scores, rubricTotal: base, resultsAdjust: adj, total: Math.max(0, Math.min(100, base + adj)), why: r?.why.trim() || "Not rated." };
  });
  scored.sort((a, b) => b.total - a.total || b.scores.problem - a.scores.problem);
  return { picks: scored.slice(0, 2), others: scored.slice(2), gap: gap.trim() };
}

