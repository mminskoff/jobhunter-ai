/* Case-study picks: which portfolio pieces to lead with for a job.
   Claude rates each case study 0–10 on five rubric questions using only the case-study text and the posting;
   the weighted total, the ranking and the "your results" adjustment are computed here, not by the model. */
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { prisma } from "../db";
import { llmConfigured } from "../settings";
import { LlmUnavailable } from "../tailor/llm";
import { assertBudget, recordUsage } from "../spend";
import { ensureApplication } from "../apps/tracker";
import { RUBRIC, rankCases, type CaseResult, type PicksResult } from "./rubric";

export * from "./rubric";

export const PICKS_MODEL = "claude-sonnet-5-5";

const Rating = z.object({
  slug: z.string(),
  problem: z.number().int().min(0).max(10),
  mustHaves: z.number().int().min(0).max(10),
  level: z.number().int().min(0).max(10),
  industry: z.number().int().min(0).max(10),
  recentImpact: z.number().int().min(0).max(10),
  why: z.string(),
});
const PicksSchema = z.object({ ratings: z.array(Rating), gap: z.string() });

const POSITIVE = new Set(["Recruiter Screen", "Interviewing", "Offer"]);

export interface StoredPicks extends PicksResult { model: string; costUsd: number; updatedAt: Date; stale: boolean }

/** For each case study: how many applications it was sent with, and how many of those reached a recruiter screen or later. */
export async function caseResults(): Promise<{ bySlug: Map<string, CaseResult>; sentApps: number; positiveApps: number }> {
  const apps = await prisma.application.findMany({ where: { caseStudiesSent: { not: "[]" } }, select: { status: true, caseStudiesSent: true, history: { select: { toStatus: true } } } });
  const bySlug = new Map<string, CaseResult>();
  let positiveApps = 0;
  for (const a of apps) {
    const good = POSITIVE.has(a.status) || a.history.some((h) => POSITIVE.has(h.toStatus));
    if (good) positiveApps++;
    for (const slug of JSON.parse(a.caseStudiesSent) as string[]) {
      const r = bySlug.get(slug) ?? { slug, sent: 0, positive: 0 };
      r.sent++;
      if (good) r.positive++;
      bySlug.set(slug, r);
    }
  }
  return { bySlug, sentApps: apps.length, positiveApps };
}

const SYSTEM = `You help a product designer choose which portfolio case studies to lead with for one job.
Rate EVERY case study 0–10 on each question:
${RUBRIC.map((r) => `- ${r.key}: ${r.question}`).join("\n")}
Scoring: 9–10 direct, strong match; 6–8 clear overlap; 3–5 partial or transferable; 0–2 little or none.
Rules:
- Use only facts stated in the case-study text and the job posting. Never add projects, metrics, skills or outcomes.
- why: one sentence a hiring manager would find convincing, naming the specific fact from the case study that matches a specific need in the posting.
- gap: one sentence naming the most important need in the posting that none of the case studies shows, or "" if they cover it. Do not suggest inventing work.
- Copy each slug exactly.`;

export async function getCasePicks(jobId: string): Promise<StoredPicks | null> {
  const row = await prisma.casePick.findUnique({ where: { jobId } });
  if (!row) return null;
  const latest = await prisma.caseStudy.findFirst({ where: { active: true }, orderBy: { fetchedAt: "desc" }, select: { fetchedAt: true } });
  return { ...(JSON.parse(row.data) as PicksResult), model: row.model, costUsd: row.costUsd, updatedAt: row.updatedAt, stale: Boolean(latest && latest.fetchedAt > row.updatedAt) };
}

export async function pickCaseStudies(jobId: string): Promise<StoredPicks> {
  if (!llmConfigured()) throw new LlmUnavailable("ANTHROPIC_API_KEY is not set. Case-study picks need the API.");
  const job = await prisma.job.findUnique({ where: { id: jobId }, select: { title: true, companyName: true, seniority: true, description: true } });
  if (!job) throw new Error("Job not found.");
  if (job.description.length < 80) throw new Error("This job has no description yet. Paste it first.");
  const cases = await prisma.caseStudy.findMany({ where: { active: true }, orderBy: { slug: "asc" } });
  if (!cases.length) throw new Error("No case studies yet. Import your portfolio in Settings first.");
  await assertBudget("casePicks");

  const c = new Anthropic();
  const res = await c.messages.parse({
    model: PICKS_MODEL,
    max_tokens: 4000,
    system: SYSTEM,
    output_config: { effort: "low", format: zodOutputFormat(PicksSchema) },
    messages: [{
      role: "user",
      content: `JOB: ${job.title} at ${job.companyName}${job.seniority ? ` (level: ${job.seniority})` : ""}\n\nPOSTING:\n${job.description.slice(0, 12_000)}\n\nCASE STUDIES:\n${cases
        .map((x) => `<case slug="${x.slug}">\nTitle: ${x.title}\nTags: ${x.tags} ${x.years}\nSummary: ${x.summary}\n${x.body}\n</case>`)
        .join("\n\n")}`,
    }],
  });
  const costUsd = await recordUsage("casePicks", PICKS_MODEL, res.usage, jobId);
  if (res.stop_reason === "refusal" || !res.parsed_output) throw new Error("Could not rate the case studies. Try again.");

  const { bySlug, sentApps, positiveApps } = await caseResults();
  const result = rankCases(cases, res.parsed_output.ratings, res.parsed_output.gap, { bySlug, overallRate: sentApps ? positiveApps / sentApps : 0 });
  const row = await prisma.casePick.upsert({
    where: { jobId },
    create: { jobId, data: JSON.stringify(result), model: PICKS_MODEL, costUsd },
    update: { data: JSON.stringify(result), model: PICKS_MODEL, costUsd },
  });
  return { ...result, model: PICKS_MODEL, costUsd, updatedAt: row.updatedAt, stale: false };
}

/** Records which case studies went out with this job's application. */
export async function setCasesSent(jobId: string, slugs: string[]): Promise<string[]> {
  const known = new Set((await prisma.caseStudy.findMany({ select: { slug: true } })).map((c) => c.slug));
  const clean = [...new Set(slugs.filter((s) => known.has(s)))];
  const app = await ensureApplication(jobId);
  await prisma.application.update({ where: { id: app.id }, data: { caseStudiesSent: JSON.stringify(clean) } });
  return clean;
}
